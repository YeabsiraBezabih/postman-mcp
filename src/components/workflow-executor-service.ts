import { 
  EnhancedWorkflow, 
  WorkflowExecutionOptions, 
  WorkflowResult
} from '../types/execution.js';
import { WorkflowOrchestrator } from './workflow-orchestrator.js';
import { WorkflowManager } from './workflow-manager.js';
import { RequestLogger } from '../interfaces/request-logger.js';
import { RateLimiter } from '../interfaces/rate-limiter.js';

export interface WorkflowExecutionRequest {
  workflowId: string;
  options?: WorkflowExecutionOptions;
  variables?: Record<string, unknown>;
  environment?: string;
  authProfile?: string;
}

export interface WorkflowExecutionResponse {
  executionId: string;
  workflowId: string;
  status: 'started' | 'running' | 'completed' | 'failed' | 'cancelled';
  result?: WorkflowResult;
  error?: string;
  startTime: Date;
  endTime?: Date;
  progress?: WorkflowProgress;
}

export interface WorkflowProgress {
  currentStep: string;
  completedSteps: string[];
  totalSteps: number;
  percentage: number;
  estimatedTimeRemaining?: number;
}

export interface WorkflowExecutionSummary {
  workflowId: string;
  workflowName: string;
  executionCount: number;
  successRate: number;
  averageExecutionTime: number;
  lastExecution?: {
    status: 'success' | 'failure';
    duration: number;
    timestamp: Date;
  };
  recentExecutions: Array<{
    id: string;
    status: string;
    duration: number;
    timestamp: Date;
  }>;
}

export class WorkflowExecutorService {
  private orchestrator: WorkflowOrchestrator;
  private manager: WorkflowManager;
  private logger: RequestLogger;
  private rateLimiter: RateLimiter;
  private activeExecutions: Map<string, {
    executionId: string;
    workflowId: string;
    startTime: Date;
    status: 'running' | 'cancelled';
    abortController: AbortController;
  }> = new Map();

  constructor(
    orchestrator: WorkflowOrchestrator,
    manager: WorkflowManager,
    logger: RequestLogger,
    rateLimiter: RateLimiter
  ) {
    this.orchestrator = orchestrator;
    this.manager = manager;
    this.logger = logger;
    this.rateLimiter = rateLimiter;
  }

  /**
   * Execute a workflow with full lifecycle management
   * Requirements: 8.1, 8.2, 8.4, 8.3, 8.5
   */
  async executeWorkflow(request: WorkflowExecutionRequest): Promise<WorkflowExecutionResponse> {
    try {
      // Load workflow definition
      const definition = await this.manager.loadWorkflow(request.workflowId);
      if (!definition) {
        throw new Error(`Workflow ${request.workflowId} not found`);
      }

      // Start execution tracking
      const executionId = await this.manager.startExecutionTracking(request.workflowId);
      
      // Update execution status to running
      await this.manager.updateExecutionStatus(executionId, 'running');

      // Create abort controller for cancellation
      const abortController = new AbortController();

      // Store active execution
      this.activeExecutions.set(executionId, {
        executionId,
        workflowId: request.workflowId,
        startTime: new Date(),
        status: 'running',
        abortController
      });

      // Prepare workflow with variables substitution
      const preparedWorkflow = this.prepareWorkflowWithVariables(
        definition.workflow,
        request.variables || {}
      );

      // Execute workflow asynchronously
      this.executeWorkflowAsync(executionId, preparedWorkflow, request.options, abortController.signal);

      return {
        executionId,
        workflowId: request.workflowId,
        status: 'started',
        startTime: new Date()
      };
    } catch (error) {
      throw new Error(`Failed to start workflow execution: ${error}`);
    }
  }

  /**
   * Get execution status and progress
   * Requirements: 8.3, 8.5
   */
  async getExecutionStatus(executionId: string): Promise<WorkflowExecutionResponse | null> {
    const history = await this.manager.getExecutionHistory(executionId);
    if (history.length === 0) {
      return null;
    }

    const execution = history[0];
    const activeExecution = this.activeExecutions.get(executionId);

    let status: WorkflowExecutionResponse['status'] = 'completed';
    if (activeExecution && activeExecution.status === 'running') {
      status = 'running';
    } else if (execution.status === 'failed') {
      status = 'failed';
    } else if (execution.status === 'cancelled') {
      status = 'cancelled';
    }

    let progress: WorkflowProgress | undefined;
    if (execution.result) {
      progress = this.calculateProgress(execution.result);
    }

    return {
      executionId,
      workflowId: execution.workflowId,
      status,
      result: execution.result,
      error: execution.error,
      startTime: execution.startTime,
      endTime: execution.endTime,
      progress
    };
  }

  /**
   * Cancel running workflow execution
   * Requirements: 8.3, 8.5
   */
  async cancelExecution(executionId: string): Promise<boolean> {
    const activeExecution = this.activeExecutions.get(executionId);
    if (!activeExecution || activeExecution.status !== 'running') {
      return false;
    }

    try {
      // Abort the execution
      activeExecution.abortController.abort();
      
      // Update status
      activeExecution.status = 'cancelled';
      await this.manager.updateExecutionStatus(executionId, 'cancelled');
      
      // Remove from active executions
      this.activeExecutions.delete(executionId);
      
      return true;
    } catch (error) {
      console.error(`Failed to cancel execution ${executionId}:`, error);
      return false;
    }
  }

  /**
   * Get workflow execution summary
   * Requirements: 8.3, 8.5
   */
  async getWorkflowSummary(workflowId: string): Promise<WorkflowExecutionSummary | null> {
    const definition = await this.manager.loadWorkflow(workflowId);
    if (!definition) {
      return null;
    }

    const history = await this.manager.getExecutionHistory(workflowId);
    const recentExecutions = history.slice(0, 10).map(exec => ({
      id: exec.id,
      status: exec.status,
      duration: exec.result?.durationMs || 0,
      timestamp: exec.startTime
    }));

    const lastExecution = history.length > 0 ? {
      status: (history[0].result?.success ? 'success' : 'failure') as 'success' | 'failure',
      duration: history[0].result?.durationMs || 0,
      timestamp: history[0].startTime
    } : undefined;

    return {
      workflowId,
      workflowName: definition.name,
      executionCount: definition.metadata.executionCount,
      successRate: definition.metadata.executionCount > 0 
        ? (definition.metadata.successCount / definition.metadata.executionCount) * 100 
        : 0,
      averageExecutionTime: definition.metadata.averageExecutionTime,
      lastExecution,
      recentExecutions
    };
  }

  /**
   * List all active executions
   * Requirements: 8.3, 8.5
   */
  getActiveExecutions(): Array<{
    executionId: string;
    workflowId: string;
    startTime: Date;
    duration: number;
  }> {
    const now = new Date();
    return Array.from(this.activeExecutions.values())
      .filter(exec => exec.status === 'running')
      .map(exec => ({
        executionId: exec.executionId,
        workflowId: exec.workflowId,
        startTime: exec.startTime,
        duration: now.getTime() - exec.startTime.getTime()
      }));
  }

  /**
   * Clean up completed executions
   * Requirements: 8.3, 8.5
   */
  async cleanupCompletedExecutions(maxAgeHours: number = 24): Promise<number> {
    const cutoffTime = new Date(Date.now() - maxAgeHours * 60 * 60 * 1000);
    let cleanedCount = 0;

    for (const [executionId, execution] of this.activeExecutions) {
      if (execution.startTime < cutoffTime) {
        this.activeExecutions.delete(executionId);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  // Private methods

  private async executeWorkflowAsync(
    executionId: string,
    workflow: EnhancedWorkflow,
    options: WorkflowExecutionOptions | undefined,
    signal: AbortSignal
  ): Promise<void> {
    try {
      // Check if execution was cancelled
      if (signal.aborted) {
        await this.manager.updateExecutionStatus(executionId, 'cancelled');
        return;
      }

      // Execute the workflow
      const result = await this.orchestrator.executeWorkflow(workflow, options);

      // Update execution status
      const status = result.success ? 'completed' : 'failed';
      await this.manager.updateExecutionStatus(executionId, status, result);

      // Remove from active executions
      this.activeExecutions.delete(executionId);

    } catch (error) {
      console.error(`Workflow execution failed for ${executionId}:`, error);
      
      // Update execution status with error
      await this.manager.updateExecutionStatus(executionId, 'failed', undefined, String(error));
      
      // Remove from active executions
      this.activeExecutions.delete(executionId);
    }
  }

  private prepareWorkflowWithVariables(
    workflow: EnhancedWorkflow,
    variables: Record<string, unknown>
  ): EnhancedWorkflow {
    // Deep clone the workflow to avoid modifying the original
    const prepared = JSON.parse(JSON.stringify(workflow));

    // Replace variables in workflow steps
    if (prepared.steps && Array.isArray(prepared.steps)) {
      prepared.steps = prepared.steps.map((step: any) => ({
        ...step,
        template: this.replaceVariablesInTemplate(step.template, variables)
      }));
    }

    // Replace variables in setup operations
    if (prepared.setup && Array.isArray(prepared.setup)) {
      prepared.setup = prepared.setup.map((operation: any) => ({
        ...operation,
        config: this.replaceVariablesInConfig(operation.config, variables)
      }));
    }

    // Replace variables in teardown operations
    if (prepared.teardown && Array.isArray(prepared.teardown)) {
      prepared.teardown = prepared.teardown.map((operation: any) => ({
        ...operation,
        config: this.replaceVariablesInConfig(operation.config, variables)
      }));
    }

    return prepared;
  }

  private replaceVariablesInTemplate(template: any, variables: Record<string, unknown>): any {
    if (typeof template === 'string') {
      return this.replaceVariablesInString(template, variables);
    } else if (Array.isArray(template)) {
      return template.map(item => this.replaceVariablesInTemplate(item, variables));
    } else if (template && typeof template === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(template)) {
        result[key] = this.replaceVariablesInTemplate(value, variables);
      }
      return result;
    }
    return template;
  }

  private replaceVariablesInConfig(config: Record<string, unknown>, variables: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(config)) {
      if (typeof value === 'string') {
        result[key] = this.replaceVariablesInString(value, variables);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  private replaceVariablesInString(str: string, variables: Record<string, unknown>): any {
    // Check if the entire string is a variable reference
    const fullMatch = str.match(/^\{\{(\w+)\}\}$/);
    if (fullMatch) {
      const varName = fullMatch[1];
      const value = variables[varName];
      return value !== undefined ? value : str; // Return original value, not stringified
    }
    
    // Handle partial variable substitution in strings
    return str.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
      const value = variables[varName];
      return value !== undefined ? String(value) : match;
    });
  }

  private calculateProgress(result: WorkflowResult): WorkflowProgress {
    const completedSteps = result.completedSteps.length;
    const totalSteps = result.results.size;
    const percentage = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;

    return {
      currentStep: result.failedStep || result.completedSteps[result.completedSteps.length - 1] || 'unknown',
      completedSteps: result.completedSteps,
      totalSteps,
      percentage: Math.round(percentage * 100) / 100
    };
  }
}
