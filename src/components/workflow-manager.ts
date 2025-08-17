import { 
  EnhancedWorkflow, 
  WorkflowExecutionContext, 
  WorkflowResult
} from '../types/execution.js';
import { JSONFileManager } from '../interfaces/file-manager.js';
import { RequestLogger } from '../interfaces/request-logger.js';
import { v4 as uuidv4 } from 'uuid';

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  version: string;
  tags: string[];
  workflow: EnhancedWorkflow;
  metadata: WorkflowMetadata;
}

export interface WorkflowMetadata {
  createdAt: Date;
  lastModified: Date;
  createdBy: string;
  lastExecuted?: Date;
  executionCount: number;
  successCount: number;
  averageExecutionTime: number;
  lastExecutionResult?: WorkflowResult;
}

export interface WorkflowExecutionHistory {
  id: string;
  workflowId: string;
  startTime: Date;
  endTime?: Date;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  result?: WorkflowResult;
  error?: string;
  context: Partial<WorkflowExecutionContext>;
}

export interface WorkflowTemplate {
  name: string;
  description?: string;
  category: 'authentication' | 'data_flow' | 'testing' | 'cleanup' | 'custom';
  steps: Array<{
    name: string;
    description: string;
    template: Record<string, unknown>;
    dependencies?: string[];
    dataMapping?: Array<{
      from: string;
      to: string;
      transform?: "string" | "number" | "boolean" | "json";
    }>;
  }>;
  setup?: Array<{
    type: string;
    description: string;
    config: Record<string, unknown>;
  }>;
  teardown?: Array<{
    type: string;
    description: string;
    config: Record<string, unknown>;
    executeOnFailure: boolean;
  }>;
}

export class WorkflowManager {
  private fileManager: JSONFileManager;
  private logger: RequestLogger;
  private workflows: Map<string, WorkflowDefinition> = new Map();
  private executionHistory: Map<string, WorkflowExecutionHistory> = new Map();
  private workflowTemplates: Map<string, WorkflowTemplate> = new Map();

  constructor(fileManager: JSONFileManager, logger: RequestLogger) {
    this.fileManager = fileManager;
    this.logger = logger;
    this.initializeDefaultTemplates();
  }

  /**
   * Create a new workflow from template or custom definition
   * Requirements: 8.1, 8.2, 8.4
   */
  async createWorkflow(
    template: WorkflowTemplate | Partial<EnhancedWorkflow>,
    metadata: Partial<WorkflowMetadata> = {}
  ): Promise<WorkflowDefinition> {
    let workflow: EnhancedWorkflow;

    if (this.isWorkflowTemplate(template)) {
      workflow = this.convertTemplateToWorkflow(template);
    } else {
      workflow = this.validateAndEnhanceWorkflow(template as Partial<EnhancedWorkflow>);
    }

    const definition: WorkflowDefinition = {
      id: uuidv4(),
      name: workflow.name || 'Unnamed Workflow',
      description: workflow.description,
      version: '1.0.0',
      tags: workflow.tags || [],
      workflow,
      metadata: {
        createdAt: new Date(),
        lastModified: new Date(),
        createdBy: metadata.createdBy || 'system',
        executionCount: 0,
        successCount: 0,
        averageExecutionTime: 0,
        ...metadata
      }
    };

    this.workflows.set(definition.id, definition);
    await this.persistWorkflow(definition);

    return definition;
  }

  /**
   * Load workflow from file system
   * Requirements: 8.1, 8.2
   */
  async loadWorkflow(workflowId: string): Promise<WorkflowDefinition | null> {
    if (this.workflows.has(workflowId)) {
      return this.workflows.get(workflowId)!;
    }

    try {
      const workflowData = await this.fileManager.loadFile(`workflows/${workflowId}.json`);
      if (workflowData) {
        const definition = this.parseWorkflowDefinition(workflowData);
        this.workflows.set(definition.id, definition);
        return definition;
      }
    } catch (error) {
      console.error(`Failed to load workflow ${workflowId}:`, error);
    }

    return null;
  }

  /**
   * Save workflow to file system
   * Requirements: 8.1, 8.2
   */
  async persistWorkflow(definition: WorkflowDefinition): Promise<void> {
    try {
      const filePath = `workflows/${definition.id}.json`;
      await this.fileManager.saveFile(filePath, definition);
    } catch (error) {
      console.error(`Failed to persist workflow ${definition.id}:`, error);
      throw error;
    }
  }

  /**
   * Update existing workflow
   * Requirements: 8.1, 8.2, 8.4
   */
  async updateWorkflow(
    workflowId: string,
    updates: Partial<EnhancedWorkflow>
  ): Promise<WorkflowDefinition | null> {
    const existing = await this.loadWorkflow(workflowId);
    if (!existing) {
      return null;
    }

    const updatedWorkflow = this.validateAndEnhanceWorkflow({
      ...existing.workflow,
      ...updates
    });

    const updatedDefinition: WorkflowDefinition = {
      ...existing,
      workflow: updatedWorkflow,
      metadata: {
        ...existing.metadata,
        lastModified: new Date()
      }
    };

    this.workflows.set(workflowId, updatedDefinition);
    await this.persistWorkflow(updatedDefinition);

    return updatedDefinition;
  }

  /**
   * Delete workflow and its history
   * Requirements: 8.3
   */
  async deleteWorkflow(workflowId: string): Promise<boolean> {
    try {
      // Remove from memory
      this.workflows.delete(workflowId);
      
      // Remove execution history
      for (const [executionId, history] of this.executionHistory) {
        if (history.workflowId === workflowId) {
          this.executionHistory.delete(executionId);
        }
      }

      // Remove from file system
      const filePath = `workflows/${workflowId}.json`;
      await this.fileManager.deleteFile(filePath);

      return true;
    } catch (error) {
      console.error(`Failed to delete workflow ${workflowId}:`, error);
      return false;
    }
  }

  /**
   * List all available workflows
   * Requirements: 8.1, 8.2
   */
  async listWorkflows(filters?: {
    tags?: string[];
    category?: string;
    status?: 'active' | 'archived';
  }): Promise<WorkflowDefinition[]> {
    const workflows = Array.from(this.workflows.values());

    if (!filters) {
      return workflows;
    }

    return workflows.filter(workflow => {
      if (filters.tags && filters.tags.length > 0) {
        if (!filters.tags.some(tag => workflow.tags.includes(tag))) {
          return false;
        }
      }

      if (filters.category) {
        // This would require additional metadata in workflow definition
        // For now, return all workflows
      }

      return true;
    });
  }

  /**
   * Get workflow execution history
   * Requirements: 8.3, 8.5
   */
  async getExecutionHistory(workflowId: string): Promise<WorkflowExecutionHistory[]> {
    return Array.from(this.executionHistory.values())
      .filter(history => history.workflowId === workflowId)
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
  }

  /**
   * Start workflow execution tracking
   * Requirements: 8.3, 8.5
   */
  async startExecutionTracking(workflowId: string): Promise<string> {
    const executionId = uuidv4();
    const history: WorkflowExecutionHistory = {
      id: executionId,
      workflowId,
      startTime: new Date(),
      status: 'running',
      context: {}
    };

    this.executionHistory.set(executionId, history);
    return executionId;
  }

  /**
   * Update execution status and result
   * Requirements: 8.3, 8.5
   */
  async updateExecutionStatus(
    executionId: string,
    status: WorkflowExecutionHistory['status'],
    result?: WorkflowResult,
    error?: string
  ): Promise<void> {
    const history = this.executionHistory.get(executionId);
    if (!history) {
      return;
    }

    history.status = status;
    history.endTime = new Date();
    
    if (result) {
      history.result = result;
    }
    
    if (error) {
      history.error = error;
    }

    // Update workflow metadata
    if (result && history.workflowId) {
      await this.updateWorkflowExecutionStats(history.workflowId, result);
    }
  }

  /**
   * Get available workflow templates
   * Requirements: 8.1, 8.2
   */
  getWorkflowTemplates(): WorkflowTemplate[] {
    return Array.from(this.workflowTemplates.values());
  }

  /**
   * Create workflow from template
   * Requirements: 8.1, 8.2, 8.4
   */
  async createFromTemplate(
    templateName: string,
    customizations: Partial<EnhancedWorkflow> = {}
  ): Promise<WorkflowDefinition> {
    const template = this.workflowTemplates.get(templateName);
    if (!template) {
      throw new Error(`Template ${templateName} not found`);
    }

    const workflow = this.convertTemplateToWorkflow(template);
    const enhancedWorkflow = this.validateAndEnhanceWorkflow({
      ...workflow,
      ...customizations
    });

    return this.createWorkflow(enhancedWorkflow);
  }

  /**
   * Validate workflow dependencies and create execution plan
   * Requirements: 8.1, 8.2, 8.4
   */
  validateWorkflowDependencies(workflow: EnhancedWorkflow): {
    isValid: boolean;
    errors: string[];
    warnings: string[];
    executionOrder: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];
    const stepMap = new Map(workflow.steps.map(step => [step.id, step]));
    const executionOrder: string[] = [];
    const visited = new Set<string>();
    const processing = new Set<string>();

    // Check for circular dependencies
    for (const step of workflow.steps) {
      if (!visited.has(step.id)) {
        if (!this.validateStepDependencies(step, stepMap, visited, processing, executionOrder, errors)) {
          return { isValid: false, errors, warnings, executionOrder: [] };
        }
      }
    }

    // Check for orphaned dependencies
    for (const step of workflow.steps) {
      if (step.dependsOn) {
        for (const dependency of step.dependsOn) {
          if (!stepMap.has(dependency)) {
            errors.push(`Step ${step.id} depends on non-existent step ${dependency}`);
          }
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      executionOrder
    };
  }

  /**
   * Rollback workflow execution to previous state
   * Requirements: 8.3, 8.5
   */
  async rollbackWorkflow(
    workflowId: string,
    targetExecutionId: string
  ): Promise<boolean> {
    try {
      const history = this.executionHistory.get(targetExecutionId);
      if (!history || history.workflowId !== workflowId) {
        return false;
      }

      // This would implement actual rollback logic
      // For now, just mark the rollback
      console.log(`Rolling back workflow ${workflowId} to execution ${targetExecutionId}`);
      
      return true;
    } catch (error) {
      console.error(`Failed to rollback workflow ${workflowId}:`, error);
      return false;
    }
  }

  // Private helper methods

  private isWorkflowTemplate(template: any): template is WorkflowTemplate {
    return template && 'category' in template && 'steps' in template;
  }

  private convertTemplateToWorkflow(template: WorkflowTemplate): EnhancedWorkflow {
    // Create a map of step names to step IDs for dependency conversion
    const stepNameToId = new Map<string, string>();
    
    const steps = template.steps.map((step) => {
      const stepId = step.name.toLowerCase().replace(/\s+/g, '-');
      stepNameToId.set(step.name, stepId);
      
      return {
        id: stepId,
        name: step.name,
        template: step.template as any,
        dependsOn: step.dependencies?.map(depName => stepNameToId.get(depName) || depName) || [],
        dataMapping: step.dataMapping,
        continueOnError: false,
        retries: 0,
        timeout: 30000
      };
    });

    const setup = template.setup?.map(op => ({
      type: op.type as any,
      config: op.config,
      description: op.description
    }));

    const teardown = template.teardown?.map(op => ({
      type: op.type as any,
      config: op.config,
      description: op.description,
      executeOnFailure: op.executeOnFailure || false
    }));

    return {
      id: uuidv4(),
      name: template.name,
      description: template.description,
      steps,
      setup,
      teardown,
      dataExtraction: [],
      errorHandling: [],
      maxRetries: 3,
      timeout: 300000
    };
  }

  private validateAndEnhanceWorkflow(workflow: Partial<EnhancedWorkflow>): EnhancedWorkflow {
    if (!workflow.steps || workflow.steps.length === 0) {
      throw new Error('Workflow must have at least one step');
    }

    // Ensure all steps have required properties
    const enhancedSteps = workflow.steps.map(step => ({
      id: step.id || uuidv4(),
      name: step.name || `Step ${step.id || 'unnamed'}`,
      template: step.template,
      dependsOn: step.dependsOn || [],
      dataMapping: step.dataMapping || [],
      continueOnError: step.continueOnError || false,
      retries: step.retries || 0,
      timeout: step.timeout || 30000
    }));

    return {
      id: workflow.id || uuidv4(),
      name: workflow.name || 'Unnamed Workflow',
      description: workflow.description,
      steps: enhancedSteps,
      setup: workflow.setup || [],
      teardown: workflow.teardown || [],
      dataExtraction: workflow.dataExtraction || [],
      errorHandling: workflow.errorHandling || [],
      maxRetries: workflow.maxRetries || 3,
      timeout: workflow.timeout || 300000,
      parallelSteps: workflow.parallelSteps || [],
      tags: workflow.tags || []
    };
  }

  private parseWorkflowDefinition(data: unknown): WorkflowDefinition {
    // Basic validation and parsing
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid workflow definition data');
    }

    const parsed = data as any;
    
    // Validate required fields
    if (!parsed.id || !parsed.workflow || !parsed.metadata) {
      throw new Error('Workflow definition missing required fields');
    }

    return {
      ...parsed,
      metadata: {
        ...parsed.metadata,
        createdAt: new Date(parsed.metadata.createdAt),
        lastModified: new Date(parsed.metadata.lastModified),
        lastExecuted: parsed.metadata.lastExecuted ? new Date(parsed.metadata.lastExecuted) : undefined
      }
    };
  }

  private async updateWorkflowExecutionStats(workflowId: string, result: WorkflowResult): Promise<void> {
    const definition = this.workflows.get(workflowId);
    if (!definition) {
      return;
    }

    const { metadata } = definition;
    metadata.executionCount++;
    metadata.lastExecuted = new Date();
    metadata.lastExecutionResult = result;

    if (result.success) {
      metadata.successCount++;
    }

    // Update average execution time
    const totalTime = metadata.averageExecutionTime * (metadata.executionCount - 1) + result.durationMs;
    metadata.averageExecutionTime = totalTime / metadata.executionCount;

    definition.metadata = metadata;
    this.workflows.set(workflowId, definition);
    await this.persistWorkflow(definition);
  }

  private validateStepDependencies(
    step: any,
    stepMap: Map<string, any>,
    visited: Set<string>,
    processing: Set<string>,
    executionOrder: string[],
    errors: string[]
  ): boolean {
    if (processing.has(step.id)) {
      errors.push(`Circular dependency detected involving step ${step.id}`);
      return false;
    }

    if (visited.has(step.id)) {
      return true;
    }

    processing.add(step.id);

    if (step.dependsOn) {
      for (const dependency of step.dependsOn) {
        const dependentStep = stepMap.get(dependency);
        if (!dependentStep) {
          errors.push(`Step ${step.id} depends on non-existent step ${dependency}`);
          return false;
        }

        if (!this.validateStepDependencies(
          dependentStep, 
          stepMap, 
          visited, 
          processing, 
          executionOrder, 
          errors
        )) {
          return false;
        }
      }
    }

    processing.delete(step.id);
    visited.add(step.id);
    executionOrder.push(step.id);

    return true;
  }

  private initializeDefaultTemplates(): void {
    // Authentication workflow template
    this.workflowTemplates.set('auth-flow', {
      name: 'Authentication Flow',
      description: 'Standard authentication workflow with login and token refresh',
      category: 'authentication',
      steps: [
        {
          name: 'Login',
          description: 'Authenticate user and obtain access token',
          template: {
            method: 'POST',
            url: '/auth/login',
            body: { username: '{{username}}', password: '{{password}}' }
          }
        },
        {
          name: 'Use Token',
          description: 'Make authenticated request using obtained token',
          template: {
            method: 'GET',
            url: '/api/protected',
            headers: { Authorization: 'Bearer {{accessToken}}' }
          },
          dependencies: ['Login'],
                     dataMapping: [
             { from: 'accessToken', to: 'headers.Authorization', transform: 'string' }
           ]
        }
      ],
      setup: [
        {
          type: 'data_setup',
          description: 'Set up test credentials',
          config: { key: 'username', value: 'testuser' }
        }
      ],
      teardown: [
        {
          type: 'data_cleanup',
          description: 'Clean up test data',
          config: { key: 'username' },
          executeOnFailure: true
        }
      ]
    });

    // Data flow workflow template
    this.workflowTemplates.set('data-flow', {
      name: 'Data Flow',
      description: 'Create, read, update, and delete data workflow',
      category: 'data_flow',
      steps: [
        {
          name: 'Create Resource',
          description: 'Create a new resource',
          template: {
            method: 'POST',
            url: '/api/resources',
            body: { name: 'Test Resource', type: 'test' }
          }
        },
        {
          name: 'Read Resource',
          description: 'Read the created resource',
          template: {
            method: 'GET',
            url: '/api/resources/{{resourceId}}'
          },
          dependencies: ['Create Resource'],
          dataMapping: [
            { from: 'resourceId', to: 'url', transform: 'string' as const }
          ]
        },
        {
          name: 'Update Resource',
          description: 'Update the resource',
          template: {
            method: 'PUT',
            url: '/api/resources/{{resourceId}}',
            body: { name: 'Updated Resource', type: 'updated' }
          },
          dependencies: ['Read Resource'],
          dataMapping: [
            { from: 'resourceId', to: 'url', transform: 'string' as const }
          ]
        },
        {
          name: 'Delete Resource',
          description: 'Clean up the resource',
          template: {
            method: 'DELETE',
            url: '/api/resources/{{resourceId}}'
          },
          dependencies: ['Update Resource'],
          dataMapping: [
            { from: 'resourceId', to: 'url', transform: 'string' as const }
          ]
        }
      ],
      setup: [
        {
          type: 'data_setup',
          description: 'Set up test environment',
          config: { key: 'testEnvironment', value: 'workflow-test' }
        }
      ],
      teardown: [
        {
          type: 'data_cleanup',
          description: 'Ensure resource cleanup',
          config: { key: 'testEnvironment' },
          executeOnFailure: true
        }
      ]
    });
  }
}
