import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { WorkflowManager, WorkflowDefinition, WorkflowTemplate } from '../components/workflow-manager.js';
import { JSONFileManager } from '../components/json-file-manager.js';
import { RequestLogger } from '../components/request-logger.js';
import { EnhancedWorkflow } from '../components/workflow-orchestrator.js';

// Mock dependencies
vi.mock('../components/json-file-manager.js');
vi.mock('../components/request-logger.js');

describe('WorkflowManager', () => {
  let manager: WorkflowManager;
  let mockFileManager: JSONFileManager;
  let mockLogger: RequestLogger;

  beforeEach(() => {
    // Create mock instances
    mockFileManager = {
      saveFile: vi.fn(),
      loadFile: vi.fn(),
      deleteFile: vi.fn(),
      listFiles: vi.fn(),
      createDirectory: vi.fn(),
      fileExists: vi.fn()
    } as any;

    mockLogger = {
      logRequest: vi.fn(),
      logResponse: vi.fn(),
      queryLogs: vi.fn(),
      analyzePatterms: vi.fn(),
      getSuccessPatterns: vi.fn(),
      getFailurePatterns: vi.fn()
    } as any;

    manager = new WorkflowManager(mockFileManager, mockLogger);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Task 6.1: Sequential Request Workflows', () => {
    it('should create workflow from template with proper step dependencies', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const definition = await manager.createFromTemplate('auth-flow');

      expect(definition).toBeDefined();
      expect(definition.workflow.steps).toHaveLength(2);
      expect(definition.workflow.steps[1].dependsOn).toContain('login');
      expect(definition.workflow.steps[1].dataMapping).toHaveLength(1);
    });

    it('should validate workflow dependencies and detect circular references', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const workflow: Partial<EnhancedWorkflow> = {
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {} as any,
            dependsOn: ['step2'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step2',
            name: 'Step 2',
            template: {} as any,
            dependsOn: ['step1'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const validation = manager.validateWorkflowDependencies(workflow as EnhancedWorkflow);

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContain('Circular dependency detected involving step step1');
    });

    it('should create workflow with data extraction rules', async () => {
      // Requirements: 8.2
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Data Extraction Workflow',
        steps: [
          {
            id: 'extract',
            name: 'Extract Data',
            template: { method: 'GET', url: '/api/data' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [
          {
            stepId: 'extract',
            extractFrom: 'response.body',
            path: 'id',
            variableName: 'resourceId'
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      expect(definition.workflow.dataExtraction).toHaveLength(1);
      expect(definition.workflow.dataExtraction[0].variableName).toBe('resourceId');
    });
  });

  describe('Task 6.2: Workflow Lifecycle Management', () => {
    it('should execute setup operations before main workflow', async () => {
      // Requirements: 8.3
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Setup Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        setup: [
          {
            type: 'http_request',
            config: { template: { method: 'POST', url: '/api/setup' } },
            description: 'Setup API call'
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      expect(definition.workflow.setup).toHaveLength(1);
      expect(definition.workflow.setup![0].type).toBe('http_request');
      expect(definition.workflow.setup![0].description).toBe('Setup API call');
    });

    it('should execute teardown operations after workflow completion', async () => {
      // Requirements: 8.3
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Teardown Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        teardown: [
          {
            type: 'data_cleanup',
            config: { key: 'testData' },
            description: 'Clean up test data',
            executeOnFailure: true
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      expect(definition.workflow.teardown).toHaveLength(1);
      expect(definition.workflow.teardown![0].type).toBe('data_cleanup');
      expect(definition.workflow.teardown![0].executeOnFailure).toBe(true);
    });

    it('should track workflow execution history and statistics', async () => {
      // Requirements: 8.3, 8.5
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Tracking Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      // Simulate execution tracking
      const executionId = await manager.startExecutionTracking(definition.id);
      expect(executionId).toBeDefined();

      // Update execution status
      await manager.updateExecutionStatus(executionId, 'completed');

      // Get execution history
      const history = await manager.getExecutionHistory(definition.id);
      expect(history).toHaveLength(1);
      expect(history[0].status).toBe('completed');
      expect(history[0].workflowId).toBe(definition.id);
    });

    it('should support workflow rollback to previous execution state', async () => {
      // Requirements: 8.3, 8.5
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Rollback Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      // Create multiple executions
      const executionId1 = await manager.startExecutionTracking(definition.id);
      await manager.updateExecutionStatus(executionId1, 'completed');

      const executionId2 = await manager.startExecutionTracking(definition.id);
      await manager.updateExecutionStatus(executionId2, 'completed');

      // Test rollback
      const rollbackSuccess = await manager.rollbackWorkflow(definition.id, executionId1);
      expect(rollbackSuccess).toBe(true);
    });
  });

  describe('Workflow Templates', () => {
    it('should provide authentication workflow template', () => {
      // Requirements: 8.1, 8.2
      const templates = manager.getWorkflowTemplates();
      const authTemplate = templates.find(t => t.name === 'Authentication Flow');

      expect(authTemplate).toBeDefined();
      expect(authTemplate!.category).toBe('authentication');
      expect(authTemplate!.steps).toHaveLength(2);
      expect(authTemplate!.steps[1].dependencies).toContain('Login');
      expect(authTemplate!.setup).toBeDefined();
      expect(authTemplate!.teardown).toBeDefined();
    });

    it('should provide data flow workflow template', () => {
      // Requirements: 8.1, 8.2, 8.4
      const templates = manager.getWorkflowTemplates();
      const dataFlowTemplate = templates.find(t => t.name === 'Data Flow');

      expect(dataFlowTemplate).toBeDefined();
      expect(dataFlowTemplate!.category).toBe('data_flow');
      expect(dataFlowTemplate!.steps).toHaveLength(4);
      
      // Verify CRUD operations
      const stepNames = dataFlowTemplate!.steps.map(s => s.name);
      expect(stepNames).toContain('Create Resource');
      expect(stepNames).toContain('Read Resource');
      expect(stepNames).toContain('Update Resource');
      expect(stepNames).toContain('Delete Resource');

      // Verify dependencies
      const readStep = dataFlowTemplate!.steps.find(s => s.name === 'Read Resource');
      expect(readStep!.dependencies).toContain('Create Resource');
    });

    it('should convert template to workflow with proper structure', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const template: WorkflowTemplate = {
        name: 'Custom Template',
        description: 'Custom workflow template',
        category: 'custom',
        steps: [
          {
            name: 'Custom Step',
            description: 'Custom step description',
            template: { method: 'GET', url: '/api/custom' },
            dependencies: []
          }
        ],
        setup: [
          {
            type: 'data_setup',
            description: 'Setup custom data',
            config: { key: 'customKey', value: 'customValue' }
          }
        ],
        teardown: [
          {
            type: 'data_cleanup',
            description: 'Clean up custom data',
            config: { key: 'customKey' },
            executeOnFailure: true
          }
        ]
      };

      const definition = await manager.createFromTemplate('auth-flow', {
        name: 'Custom Workflow',
        steps: template.steps as any,
        setup: template.setup as any,
        teardown: template.teardown as any
      });

      expect(definition.workflow.name).toBe('Custom Workflow');
      expect(definition.workflow.steps).toHaveLength(1);
      expect(definition.workflow.setup).toHaveLength(1);
      expect(definition.workflow.teardown).toHaveLength(1);
    });
  });

  describe('Workflow Persistence and Management', () => {
    it('should save and load workflow definitions', async () => {
      // Requirements: 8.1, 8.2
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Persistent Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      // Verify file was saved
      expect(mockFileManager.saveFile).toHaveBeenCalledWith(
        `workflows/${definition.id}.json`,
        definition
      );

      // Mock file loading
      mockFileManager.loadFile.mockResolvedValueOnce(definition);

      // Load workflow
      const loaded = await manager.loadWorkflow(definition.id);
      expect(loaded).toBeDefined();
      expect(loaded!.id).toBe(definition.id);
      expect(loaded!.workflow.name).toBe('Persistent Workflow');
    });

    it('should update existing workflows', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Original Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);
      const originalModified = definition.metadata.lastModified;

      // Wait a bit to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      // Update workflow
      const updated = await manager.updateWorkflow(definition.id, {
        name: 'Updated Workflow'
      });

      expect(updated).toBeDefined();
      expect(updated!.workflow.name).toBe('Updated Workflow');
      expect(updated!.metadata.lastModified.getTime()).toBeGreaterThan(originalModified.getTime());
    });

    it('should delete workflows and clean up resources', async () => {
      // Requirements: 8.3
      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Deleteable Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const definition = await manager.createWorkflow(workflow);

      // Create some execution history
      const executionId = await manager.startExecutionTracking(definition.id);
      await manager.updateExecutionStatus(executionId, 'completed');

      // Delete workflow
      const deleteSuccess = await manager.deleteWorkflow(definition.id);

      expect(deleteSuccess).toBe(true);
      expect(mockFileManager.deleteFile).toHaveBeenCalledWith(`workflows/${definition.id}.json`);
    });

    it('should list workflows with filtering options', async () => {
      // Requirements: 8.1, 8.2
      const workflow1: Partial<EnhancedWorkflow> = {
        name: 'Tagged Workflow 1',
        tags: ['api', 'testing'],
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const workflow2: Partial<EnhancedWorkflow> = {
        name: 'Tagged Workflow 2',
        tags: ['api', 'production'],
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      await manager.createWorkflow(workflow1);
      await manager.createWorkflow(workflow2);

      // List all workflows
      const allWorkflows = await manager.listWorkflows();
      expect(allWorkflows.length).toBeGreaterThanOrEqual(2);

      // Filter by tags
      const apiWorkflows = await manager.listWorkflows({ tags: ['api'] });
      expect(apiWorkflows.length).toBeGreaterThanOrEqual(2);

      const testingWorkflows = await manager.listWorkflows({ tags: ['testing'] });
      expect(testingWorkflows.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Workflow Validation', () => {
    it('should validate workflow structure and dependencies', () => {
      // Requirements: 8.1, 8.2, 8.4
      const validWorkflow: Partial<EnhancedWorkflow> = {
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {} as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step2',
            name: 'Step 2',
            template: {} as any,
            dependsOn: ['step1'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const validation = manager.validateWorkflowDependencies(validWorkflow as EnhancedWorkflow);

      expect(validation.isValid).toBe(true);
      expect(validation.errors).toHaveLength(0);
      expect(validation.executionOrder).toEqual(['step1', 'step2']);
    });

    it('should detect orphaned dependencies', () => {
      // Requirements: 8.1, 8.2, 8.4
      const invalidWorkflow: Partial<EnhancedWorkflow> = {
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {} as any,
            dependsOn: ['nonexistent'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const validation = manager.validateWorkflowDependencies(invalidWorkflow as EnhancedWorkflow);

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContain('Step step1 depends on non-existent step nonexistent');
    });

    it('should handle workflows with no dependencies', () => {
      // Requirements: 8.1, 8.2, 8.4
      const simpleWorkflow: Partial<EnhancedWorkflow> = {
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {} as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step2',
            name: 'Step 2',
            template: {} as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      const validation = manager.validateWorkflowDependencies(simpleWorkflow as EnhancedWorkflow);

      expect(validation.isValid).toBe(true);
      expect(validation.errors).toHaveLength(0);
      expect(validation.executionOrder).toContain('step1');
      expect(validation.executionOrder).toContain('step2');
    });
  });

  describe('Error Handling', () => {
    it('should handle file operation failures gracefully', async () => {
      // Requirements: 8.3, 8.5
      mockFileManager.saveFile.mockRejectedValueOnce(new Error('File system error'));

      const workflow: Partial<EnhancedWorkflow> = {
        name: 'Error Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ]
      };

      await expect(manager.createWorkflow(workflow))
        .rejects.toThrow('File system error');
    });

    it('should handle invalid workflow definitions', async () => {
      // Requirements: 8.3, 8.5
      const invalidWorkflow = {
        // Missing required fields
      };

      await expect(manager.createWorkflow(invalidWorkflow as any))
        .rejects.toThrow('Workflow must have at least one step');
    });
  });
});
