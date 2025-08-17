import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { WorkflowExecutorService, WorkflowExecutionRequest, WorkflowExecutionResponse } from '../components/workflow-executor-service.js';
import { WorkflowOrchestrator } from '../components/workflow-orchestrator.js';
import { WorkflowManager } from '../components/workflow-manager.js';
import { RequestLogger } from '../components/request-logger.js';
import { RateLimiter } from '../components/rate-limiter.js';
import { WorkflowDefinition, WorkflowExecutionHistory } from '../components/workflow-manager.js';
import { EnhancedWorkflow, WorkflowResult } from '../components/workflow-orchestrator.js';

// Mock dependencies
vi.mock('../components/workflow-orchestrator.js');
vi.mock('../components/workflow-manager.js');
vi.mock('../components/request-logger.js');
vi.mock('../components/rate-limiter.js');

describe('WorkflowExecutorService', () => {
  let service: WorkflowExecutorService;
  let mockOrchestrator: WorkflowOrchestrator;
  let mockManager: WorkflowManager;
  let mockLogger: RequestLogger;
  let mockRateLimiter: RateLimiter;

  beforeEach(() => {
    // Create mock instances
    mockOrchestrator = {
      executeWorkflow: vi.fn()
    } as any;

    mockManager = {
      loadWorkflow: vi.fn(),
      startExecutionTracking: vi.fn(),
      updateExecutionStatus: vi.fn(),
      getExecutionHistory: vi.fn()
    } as any;

    mockLogger = {
      logRequest: vi.fn(),
      logResponse: vi.fn(),
      queryLogs: vi.fn(),
      analyzePatterms: vi.fn(),
      getSuccessPatterns: vi.fn(),
      getFailurePatterns: vi.fn()
    } as any;

    mockRateLimiter = {
      checkLimit: vi.fn(),
      waitForAvailability: vi.fn(),
      updateLimits: vi.fn(),
      getRetryDelay: vi.fn()
    } as any;

    service = new WorkflowExecutorService(mockOrchestrator, mockManager, mockLogger, mockRateLimiter);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Task 6.1: Sequential Request Workflows', () => {
    it('should execute workflow with proper lifecycle management', async () => {
      // Requirements: 8.1, 8.2, 8.4, 8.3, 8.5
      const mockWorkflow: EnhancedWorkflow = {
        id: 'test-workflow',
        name: 'Test Workflow',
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
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockDefinition: WorkflowDefinition = {
        id: 'test-workflow',
        name: 'Test Workflow',
        version: '1.0.0',
        tags: [],
        workflow: mockWorkflow,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      const mockExecutionId = 'exec-123';
      const mockResult: WorkflowResult = {
        success: true,
        completedSteps: ['step1'],
        results: new Map([['step1', { success: true, status: 200, headers: {}, body: {}, durationMs: 100, requestId: 'req1' }]]),
        extractedData: new Map(),
        durationMs: 100
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue(mockExecutionId);
      mockOrchestrator.executeWorkflow.mockResolvedValue(mockResult);

      const request: WorkflowExecutionRequest = {
        workflowId: 'test-workflow',
        variables: { testVar: 'value' }
      };

      const response = await service.executeWorkflow(request);

      expect(response.executionId).toBe(mockExecutionId);
      expect(response.status).toBe('started');
      expect(response.workflowId).toBe('test-workflow');

      // Verify execution tracking was started
      expect(mockManager.startExecutionTracking).toHaveBeenCalledWith('test-workflow');
      expect(mockManager.updateExecutionStatus).toHaveBeenCalledWith(mockExecutionId, 'running');

      // Verify workflow execution was started asynchronously
      expect(mockOrchestrator.executeWorkflow).toHaveBeenCalled();
    });

    it('should handle workflow execution with variables substitution', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const mockWorkflow: EnhancedWorkflow = {
        id: 'variable-workflow',
        name: 'Variable Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { 
              method: 'POST', 
              url: '/api/users/{{userId}}',
              body: { name: '{{userName}}' }
            } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockDefinition: WorkflowDefinition = {
        id: 'variable-workflow',
        name: 'Variable Workflow',
        version: '1.0.0',
        tags: [],
        workflow: mockWorkflow,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue('exec-123');

      const request: WorkflowExecutionRequest = {
        workflowId: 'variable-workflow',
        variables: {
          userId: '123',
          userName: 'John Doe'
        }
      };

      await service.executeWorkflow(request);

      // Verify that variables were substituted in the workflow
      const callArgs = mockOrchestrator.executeWorkflow.mock.calls[0];
      const preparedWorkflow = callArgs[0];
      
      expect(preparedWorkflow.steps[0].template.url).toBe('/api/users/123');
      expect(preparedWorkflow.steps[0].template.body.name).toBe('John Doe');
    });

    it('should support parallel execution with concurrency limits', async () => {
      // Requirements: 8.1, 8.2
      const mockWorkflow: EnhancedWorkflow = {
        id: 'parallel-workflow',
        name: 'Parallel Workflow',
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
          },
          {
            id: 'step2',
            name: 'Step 2',
            template: { method: 'GET', url: '/api/step2' } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        parallelSteps: [['step1', 'step2']],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockDefinition: WorkflowDefinition = {
        id: 'parallel-workflow',
        name: 'Parallel Workflow',
        version: '1.0.0',
        tags: [],
        workflow: mockWorkflow,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue('exec-123');

      const request: WorkflowExecutionRequest = {
        workflowId: 'parallel-workflow',
        options: { maxParallelSteps: 2 }
      };

      await service.executeWorkflow(request);

      // Verify parallel execution options were passed
      const callArgs = mockOrchestrator.executeWorkflow.mock.calls[0];
      const options = callArgs[1];
      expect(options.maxParallelSteps).toBe(2);
    });
  });

  describe('Task 6.2: Workflow Lifecycle Management', () => {
    it('should track execution status and progress', async () => {
      // Requirements: 8.3, 8.5
      const mockExecutionId = 'exec-123';
      const mockHistory: WorkflowExecutionHistory[] = [
        {
          id: mockExecutionId,
          workflowId: 'test-workflow',
          startTime: new Date(),
          endTime: new Date(),
          status: 'completed',
          result: {
            success: true,
            completedSteps: ['step1', 'step2'],
            results: new Map([
              ['step1', { success: true, status: 200, headers: {}, body: {}, durationMs: 100, requestId: 'req1' }],
              ['step2', { success: true, status: 200, headers: {}, body: {}, durationMs: 150, requestId: 'req2' }]
            ]),
            extractedData: new Map(),
            durationMs: 250
          },
          context: {}
        }
      ];

      mockManager.getExecutionHistory.mockResolvedValue(mockHistory);

      const status = await service.getExecutionStatus(mockExecutionId);

      expect(status).toBeDefined();
      expect(status!.executionId).toBe(mockExecutionId);
      expect(status!.status).toBe('completed');
      expect(status!.progress).toBeDefined();
      expect(status!.progress!.totalSteps).toBe(2);
      expect(status!.progress!.completedSteps).toEqual(['step1', 'step2']);
      expect(status!.progress!.percentage).toBe(100);
    });

    it('should support execution cancellation', async () => {
      // Requirements: 8.3, 8.5
      const mockExecutionId = 'exec-123';
      
      // Mock active execution
      const mockActiveExecution = {
        executionId: mockExecutionId,
        workflowId: 'test-workflow',
        startTime: new Date(),
        status: 'running' as const,
        abortController: {
          abort: vi.fn()
        }
      };

      // Access private property for testing
      (service as any).activeExecutions.set(mockExecutionId, mockActiveExecution);

      const cancelResult = await service.cancelExecution(mockExecutionId);

      expect(cancelResult).toBe(true);
      expect(mockActiveExecution.abortController.abort).toHaveBeenCalled();
      expect(mockManager.updateExecutionStatus).toHaveBeenCalledWith(mockExecutionId, 'cancelled');
    });

    it('should provide workflow execution summary', async () => {
      // Requirements: 8.3, 8.5
      const mockDefinition: WorkflowDefinition = {
        id: 'summary-workflow',
        name: 'Summary Workflow',
        version: '1.0.0',
        tags: [],
        workflow: {} as any,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 5,
          successCount: 4,
          averageExecutionTime: 1500
        }
      };

      const mockHistory: WorkflowExecutionHistory[] = [
        {
          id: 'exec-1',
          workflowId: 'summary-workflow',
          startTime: new Date(Date.now() - 1000),
          endTime: new Date(),
          status: 'completed',
          result: {
            success: true,
            completedSteps: ['step1'],
            results: new Map([['step1', { success: true, status: 200, headers: {}, body: {}, durationMs: 1500, requestId: 'req1' }]]),
            extractedData: new Map(),
            durationMs: 1500
          },
          context: {}
        }
      ];

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.getExecutionHistory.mockResolvedValue(mockHistory);

      const summary = await service.getWorkflowSummary('summary-workflow');

      expect(summary).toBeDefined();
      expect(summary!.workflowId).toBe('summary-workflow');
      expect(summary!.workflowName).toBe('Summary Workflow');
      expect(summary!.executionCount).toBe(5);
      expect(summary!.successRate).toBe(80); // 4/5 * 100
      expect(summary!.averageExecutionTime).toBe(1500);
      expect(summary!.lastExecution).toBeDefined();
      expect(summary!.lastExecution!.status).toBe('success');
      expect(summary!.recentExecutions).toHaveLength(1);
    });

    it('should manage active executions lifecycle', () => {
      // Requirements: 8.3, 8.5
      const mockActiveExecutions = [
        {
          executionId: 'exec-1',
          workflowId: 'workflow-1',
          startTime: new Date(Date.now() - 5000), // 5 seconds ago
          status: 'running' as const,
          abortController: { abort: vi.fn() }
        },
        {
          executionId: 'exec-2',
          workflowId: 'workflow-2',
          startTime: new Date(Date.now() - 1000), // 1 second ago
          status: 'running' as const,
          abortController: { abort: vi.fn() }
        }
      ];

      // Set up active executions
      mockActiveExecutions.forEach(exec => {
        (service as any).activeExecutions.set(exec.executionId, exec);
      });

      const activeExecutions = service.getActiveExecutions();

      expect(activeExecutions).toHaveLength(2);
      expect(activeExecutions[0].executionId).toBe('exec-1');
      expect(activeExecutions[1].executionId).toBe('exec-2');
      expect(activeExecutions[0].duration).toBeGreaterThan(4000); // Should be > 4 seconds
    });

    it('should clean up old executions automatically', async () => {
      // Requirements: 8.3, 8.5
      const oldExecution = {
        executionId: 'old-exec',
        workflowId: 'old-workflow',
        startTime: new Date(Date.now() - 25 * 60 * 60 * 1000), // 25 hours ago
        status: 'running' as const,
        abortController: { abort: vi.fn() }
      };

      const recentExecution = {
        executionId: 'recent-exec',
        workflowId: 'recent-workflow',
        startTime: new Date(Date.now() - 12 * 60 * 60 * 1000), // 12 hours ago
        status: 'running' as const,
        abortController: { abort: vi.fn() }
      };

      // Set up executions
      (service as any).activeExecutions.set('old-exec', oldExecution);
      (service as any).activeExecutions.set('recent-exec', recentExecution);

      const cleanedCount = await service.cleanupCompletedExecutions(24); // Clean up older than 24 hours

      expect(cleanedCount).toBe(1); // Only old execution should be cleaned up
      expect((service as any).activeExecutions.has('old-exec')).toBe(false);
      expect((service as any).activeExecutions.has('recent-exec')).toBe(true);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle workflow loading failures gracefully', async () => {
      // Requirements: 8.3, 8.5
      mockManager.loadWorkflow.mockResolvedValue(null); // Workflow not found

      const request: WorkflowExecutionRequest = {
        workflowId: 'nonexistent-workflow'
      };

      await expect(service.executeWorkflow(request))
        .rejects.toThrow('Workflow nonexistent-workflow not found');
    });

    it('should handle orchestrator execution failures', async () => {
      // Requirements: 8.3, 8.5
      const mockDefinition: WorkflowDefinition = {
        id: 'failing-workflow',
        name: 'Failing Workflow',
        version: '1.0.0',
        tags: [],
        workflow: {} as any,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue('exec-123');
      mockOrchestrator.executeWorkflow.mockRejectedValue(new Error('Execution failed'));

      const request: WorkflowExecutionRequest = {
        workflowId: 'failing-workflow'
      };

      await service.executeWorkflow(request);

      // Wait for async execution to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify error was logged and execution status updated
      expect(mockManager.updateExecutionStatus).toHaveBeenCalledWith('exec-123', 'failed', undefined, 'Error: Execution failed');
    });

    it('should handle cancellation of non-existent execution', async () => {
      // Requirements: 8.3, 8.5
      const cancelResult = await service.cancelExecution('nonexistent-exec');

      expect(cancelResult).toBe(false);
    });
  });

  describe('Variable Substitution and Template Processing', () => {
    it('should handle complex nested variable substitution', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const mockWorkflow: EnhancedWorkflow = {
        id: 'nested-variable-workflow',
        name: 'Nested Variable Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {
              method: 'POST',
              url: '/api/{{resourceType}}/{{resourceId}}',
              headers: {
                'Authorization': 'Bearer {{authToken}}',
                'Content-Type': 'application/json'
              },
              body: {
                data: {
                  id: '{{resourceId}}',
                  type: '{{resourceType}}',
                  metadata: {
                    createdBy: '{{userId}}',
                    timestamp: '{{timestamp}}'
                  }
                }
              }
            } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockDefinition: WorkflowDefinition = {
        id: 'nested-variable-workflow',
        name: 'Nested Variable Workflow',
        version: '1.0.0',
        tags: [],
        workflow: mockWorkflow,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue('exec-123');

      const request: WorkflowExecutionRequest = {
        workflowId: 'nested-variable-workflow',
        variables: {
          resourceType: 'users',
          resourceId: '12345',
          authToken: 'token-abc',
          userId: 'admin',
          timestamp: '2024-01-01T00:00:00Z'
        }
      };

      await service.executeWorkflow(request);

      // Verify nested variable substitution
      const callArgs = mockOrchestrator.executeWorkflow.mock.calls[0];
      const preparedWorkflow = callArgs[0];
      const template = preparedWorkflow.steps[0].template;

      expect(template.url).toBe('/api/users/12345');
      expect(template.headers.Authorization).toBe('Bearer token-abc');
      expect(template.body.data.id).toBe('12345');
      expect(template.body.data.type).toBe('users');
      expect(template.body.data.metadata.createdBy).toBe('admin');
      expect(template.body.data.metadata.timestamp).toBe('2024-01-01T00:00:00Z');
    });

    it('should preserve non-variable content during substitution', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const mockWorkflow: EnhancedWorkflow = {
        id: 'mixed-content-workflow',
        name: 'Mixed Content Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: {
              method: 'POST',
              url: '/api/users/{{userId}}/orders',
              body: {
                items: [
                  { productId: '{{productId}}', quantity: '{{quantity}}' },
                  { productId: 'fixed-product', quantity: 1 }
                ],
                metadata: {
                  orderType: 'standard',
                  customerId: '{{customerId}}'
                }
              }
            } as any,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockDefinition: WorkflowDefinition = {
        id: 'mixed-content-workflow',
        name: 'Mixed Content Workflow',
        version: '1.0.0',
        tags: [],
        workflow: mockWorkflow,
        metadata: {
          createdAt: new Date(),
          lastModified: new Date(),
          createdBy: 'test',
          executionCount: 0,
          successCount: 0,
          averageExecutionTime: 0
        }
      };

      mockManager.loadWorkflow.mockResolvedValue(mockDefinition);
      mockManager.startExecutionTracking.mockResolvedValue('exec-123');

      const request: WorkflowExecutionRequest = {
        workflowId: 'mixed-content-workflow',
        variables: {
          userId: '123',
          productId: 'prod-456',
          quantity: 2,
          customerId: 'cust-789'
        }
      };

      await service.executeWorkflow(request);

      // Verify mixed content preservation
      const callArgs = mockOrchestrator.executeWorkflow.mock.calls[0];
      const preparedWorkflow = callArgs[0];
      const template = preparedWorkflow.steps[0].template;

      expect(template.url).toBe('/api/users/123/orders');
      expect(template.body.items[0].productId).toBe('prod-456');
      expect(template.body.items[0].quantity).toBe(2);
      expect(template.body.items[1].productId).toBe('fixed-product'); // Should remain unchanged
      expect(template.body.items[1].quantity).toBe(1); // Should remain unchanged
      expect(template.body.metadata.orderType).toBe('standard'); // Should remain unchanged
      expect(template.body.metadata.customerId).toBe('cust-789');
    });
  });

  describe('Progress Tracking and Monitoring', () => {
    it('should calculate progress correctly for running workflows', async () => {
      // Requirements: 8.3, 8.5
      const mockExecutionId = 'exec-123';
      const mockHistory: WorkflowExecutionHistory[] = [
        {
          id: mockExecutionId,
          workflowId: 'test-workflow',
          startTime: new Date(),
          status: 'running',
          result: {
            success: false, // Still running
            completedSteps: ['step1'],
            results: new Map([
              ['step1', { success: true, status: 200, headers: {}, body: {}, durationMs: 100, requestId: 'req1' }]
            ]),
            extractedData: new Map(),
            durationMs: 100
          },
          context: {}
        }
      ];

      mockManager.getExecutionHistory.mockResolvedValue(mockHistory);

      // Mock active execution
      (service as any).activeExecutions.set(mockExecutionId, {
        executionId: mockExecutionId,
        workflowId: 'test-workflow',
        startTime: new Date(),
        status: 'running',
        abortController: { abort: vi.fn() }
      });

      const status = await service.getExecutionStatus(mockExecutionId);

      expect(status!.status).toBe('running');
      expect(status!.progress).toBeDefined();
      expect(status!.progress!.currentStep).toBe('step1');
      expect(status!.progress!.completedSteps).toEqual(['step1']);
      expect(status!.progress!.totalSteps).toBe(1);
      expect(status!.progress!.percentage).toBe(100);
    });

    it('should handle workflows with no progress information', async () => {
      // Requirements: 8.3, 8.5
      const mockExecutionId = 'exec-123';
      const mockHistory: WorkflowExecutionHistory[] = [
        {
          id: mockExecutionId,
          workflowId: 'test-workflow',
          startTime: new Date(),
          status: 'running',
          context: {}
        }
      ];

      mockManager.getExecutionHistory.mockResolvedValue(mockHistory);

      // Mock active execution
      (service as any).activeExecutions.set(mockExecutionId, {
        executionId: mockExecutionId,
        workflowId: 'test-workflow',
        startTime: new Date(),
        status: 'running',
        abortController: { abort: vi.fn() }
      });

      const status = await service.getExecutionStatus(mockExecutionId);

      expect(status!.status).toBe('running');
      expect(status!.progress).toBeUndefined(); // No progress info available
    });
  });
});
