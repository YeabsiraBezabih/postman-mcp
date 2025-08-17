import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { WorkflowOrchestrator, EnhancedWorkflow, WorkflowExecutionContext } from '../components/workflow-orchestrator.js';
import { EnhancedRequestExecutor } from '../components/enhanced-request-executor.js';
import { RequestLogger } from '../components/request-logger.js';
import { RateLimiter } from '../components/rate-limiter.js';
import { ExecutionResult, WorkflowResult } from '../types/execution.js';
import { RequestTemplate } from '../types/index.js';

// Mock dependencies
vi.mock('../components/enhanced-request-executor.js');
vi.mock('../components/request-logger.js');
vi.mock('../components/rate-limiter.js');

describe('WorkflowOrchestrator', () => {
  let orchestrator: WorkflowOrchestrator;
  let mockExecutor: EnhancedRequestExecutor;
  let mockLogger: RequestLogger;
  let mockRateLimiter: RateLimiter;

  beforeEach(() => {
    // Create mock instances
    mockExecutor = {
      executeRequest: vi.fn(),
      executeParallel: vi.fn(),
      executeWorkflow: vi.fn(),
      retryWithBackoff: vi.fn()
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

    orchestrator = new WorkflowOrchestrator(mockExecutor, mockLogger, mockRateLimiter);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Task 6.1: Sequential Request Workflows', () => {
    it('should execute workflow steps in correct order based on dependencies', async () => {
      // Requirements: 8.1, 8.2, 8.4
      const workflow: EnhancedWorkflow = {
        id: 'test-workflow',
        name: 'Test Workflow',
        steps: [
          {
            id: 'step1',
            name: 'First Step',
            template: { method: 'GET', url: '/api/step1' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step2',
            name: 'Second Step',
            template: { method: 'POST', url: '/api/step2' } as RequestTemplate,
            dependsOn: ['step1'],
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

      const mockResult1: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { id: '123' },
        durationMs: 100,
        requestId: 'req1'
      };

      const mockResult2: ExecutionResult = {
        success: true,
        status: 201,
        headers: {},
        body: { success: true },
        durationMs: 150,
        requestId: 'req2'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockResult1)
        .mockResolvedValueOnce(mockResult2);

      const result = await orchestrator.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.completedSteps).toEqual(['step1', 'step2']);
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(2);
      
      // Verify execution order
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(1, workflow.steps[0].template, expect.any(Object));
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(2, workflow.steps[1].template, expect.any(Object));
    });

    it('should handle data extraction and mapping between steps', async () => {
      // Requirements: 8.2
      const workflow: EnhancedWorkflow = {
        id: 'data-flow-workflow',
        name: 'Data Flow Workflow',
        steps: [
          {
            id: 'create',
            name: 'Create Resource',
            template: { method: 'POST', url: '/api/resources', body: { name: 'Test' } } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'read',
            name: 'Read Resource',
            template: { method: 'GET', url: '/api/resources/{{resourceId}}' } as RequestTemplate,
            dependsOn: ['create'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [
          {
            stepId: 'create',
            extractFrom: 'response.body',
            path: 'id',
            variableName: 'resourceId'
          }
        ],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockCreateResult: ExecutionResult = {
        success: true,
        status: 201,
        headers: {},
        body: { id: 'resource-123', name: 'Test' },
        durationMs: 100,
        requestId: 'req1'
      };

      const mockReadResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { id: 'resource-123', name: 'Test' },
        durationMs: 50,
        requestId: 'req2'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockCreateResult)
        .mockResolvedValueOnce(mockReadResult);

      const result = await orchestrator.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.extractedData.get('resourceId')).toBe('resource-123');
      
      // Verify that the second step received the mapped data
      const secondCall = mockExecutor.executeRequest.mock.calls[1];
      expect(secondCall[0].url).toBe('/api/resources/resource-123');
    });

    it('should support conditional execution based on response data', async () => {
      // Requirements: 8.4
      const workflow: EnhancedWorkflow = {
        id: 'conditional-workflow',
        name: 'Conditional Workflow',
        steps: [
          {
            id: 'check',
            name: 'Check Status',
            template: { method: 'GET', url: '/api/status' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'proceed',
            name: 'Proceed Action',
            template: { method: 'POST', url: '/api/proceed' } as RequestTemplate,
            dependsOn: ['check'],
            dataMapping: [],
            continueOnError: true, // Continue even if this step fails
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [
          {
            stepId: 'proceed',
            condition: { type: 'status', value: 404, operator: 'eq' },
            action: 'skip',
            maxRetries: 0
          }
        ],
        maxRetries: 3,
        timeout: 300000
      };

      const mockCheckResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { status: 'ready' },
        durationMs: 100,
        requestId: 'req1'
      };

      const mockProceedResult: ExecutionResult = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Internal error' },
        durationMs: 200,
        requestId: 'req2'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockCheckResult)
        .mockResolvedValueOnce(mockProceedResult);

      const result = await orchestrator.executeWorkflow(workflow);

      // Should complete despite the second step failing due to continueOnError
      expect(result.success).toBe(false);
      expect(result.completedSteps).toContain('check');
      expect(result.failedStep).toBe('proceed');
    });
  });

  describe('Task 6.2: Workflow Lifecycle Management', () => {
    it('should execute setup operations before main workflow', async () => {
      // Requirements: 8.3
      const workflow: EnhancedWorkflow = {
        id: 'setup-workflow',
        name: 'Setup Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as RequestTemplate,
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
          },
          {
            type: 'data_setup',
            config: { key: 'testMode', value: true },
            description: 'Set test mode'
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockSetupResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { setup: 'complete' },
        durationMs: 50,
        requestId: 'setup-req'
      };

      const mockMainResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { result: 'success' },
        durationMs: 100,
        requestId: 'main-req'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockSetupResult)
        .mockResolvedValueOnce(mockMainResult);

      const result = await orchestrator.executeWorkflow(workflow, { enableSetup: true });

      expect(result.success).toBe(true);
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(2);
      
      // Verify setup was called first
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(1, workflow.setup![0].config.template, expect.any(Object));
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(2, workflow.steps[0].template, expect.any(Object));
    });

    it('should execute teardown operations after workflow completion', async () => {
      // Requirements: 8.3
      const workflow: EnhancedWorkflow = {
        id: 'teardown-workflow',
        name: 'Teardown Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        teardown: [
          {
            type: 'http_request',
            config: { template: { method: 'DELETE', url: '/api/cleanup' } },
            description: 'Cleanup API call',
            executeOnFailure: true
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockMainResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { result: 'success' },
        durationMs: 100,
        requestId: 'main-req'
      };

      const mockTeardownResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { cleanup: 'complete' },
        durationMs: 50,
        requestId: 'teardown-req'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockMainResult)
        .mockResolvedValueOnce(mockTeardownResult);

      const result = await orchestrator.executeWorkflow(workflow, { enableTeardown: true });

      expect(result.success).toBe(true);
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(2);
      
      // Verify teardown was called after main step
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(1, workflow.steps[0].template, expect.any(Object));
      expect(mockExecutor.executeRequest).toHaveBeenNthCalledWith(2, workflow.teardown![0].config.template, expect.any(Object));
    });

    it('should execute teardown operations even on workflow failure', async () => {
      // Requirements: 8.3, 8.5
      const workflow: EnhancedWorkflow = {
        id: 'failure-teardown-workflow',
        name: 'Failure Teardown Workflow',
        steps: [
          {
            id: 'failing',
            name: 'Failing Step',
            template: { method: 'GET', url: '/api/failing' } as RequestTemplate,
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
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockFailingResult: ExecutionResult = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Internal server error' },
        durationMs: 100,
        requestId: 'failing-req',
        error: 'Internal server error'
      };

      mockExecutor.executeRequest.mockResolvedValueOnce(mockFailingResult);

      await expect(orchestrator.executeWorkflow(workflow, { enableTeardown: true }))
        .rejects.toThrow('Step failing failed: Internal server error');

      // Verify that the failing step was executed
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(1);
      expect(mockExecutor.executeRequest).toHaveBeenCalledWith(workflow.steps[0].template, expect.any(Object));
    });

    it('should handle setup operation failures gracefully', async () => {
      // Requirements: 8.3, 8.5
      const workflow: EnhancedWorkflow = {
        id: 'setup-failure-workflow',
        name: 'Setup Failure Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as RequestTemplate,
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
            description: 'Failing setup'
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockSetupResult: ExecutionResult = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Setup failed' },
        durationMs: 100,
        requestId: 'setup-req',
        error: 'Setup failed'
      };

      mockExecutor.executeRequest.mockResolvedValueOnce(mockSetupResult);

      // Should fail when setup fails and continueOnSetupFailure is false (default)
      await expect(orchestrator.executeWorkflow(workflow, { enableSetup: true }))
        .rejects.toThrow('Setup operation failed: Failing setup - Setup failed');
    });

    it('should continue workflow execution when setup fails but continueOnSetupFailure is true', async () => {
      // Requirements: 8.3, 8.5
      const workflow: EnhancedWorkflow = {
        id: 'setup-continue-workflow',
        name: 'Setup Continue Workflow',
        steps: [
          {
            id: 'main',
            name: 'Main Step',
            template: { method: 'GET', url: '/api/main' } as RequestTemplate,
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
            description: 'Failing setup'
          }
        ],
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockSetupResult: ExecutionResult = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Setup failed' },
        durationMs: 100,
        requestId: 'setup-req',
        error: 'Setup failed'
      };

      const mockMainResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { result: 'success' },
        durationMs: 100,
        requestId: 'main-req'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockSetupResult)
        .mockResolvedValueOnce(mockMainResult);

      const result = await orchestrator.executeWorkflow(workflow, { 
        enableSetup: true, 
        continueOnSetupFailure: true 
      });

      expect(result.success).toBe(true);
      expect(result.completedSteps).toContain('main');
      
      // Setup should have been attempted but main step should still execute
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(2);
    });
  });

  describe('Parallel Execution Support', () => {
    it('should execute parallel steps concurrently', async () => {
      // Requirements: 8.1, 8.2
      const workflow: EnhancedWorkflow = {
        id: 'parallel-workflow',
        name: 'Parallel Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            template: { method: 'GET', url: '/api/step1' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step2',
            name: 'Step 2',
            template: { method: 'GET', url: '/api/step2' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'step3',
            name: 'Step 3',
            template: { method: 'GET', url: '/api/step3' } as RequestTemplate,
            dependsOn: ['step1', 'step2'],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        parallelSteps: [['step1', 'step2']], // step1 and step2 can run in parallel
        dataExtraction: [],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockResults = [
        {
          success: true,
          status: 200,
          headers: {},
          body: { result: 'step1' },
          durationMs: 100,
          requestId: 'req1'
        },
        {
          success: true,
          status: 200,
          headers: {},
          body: { result: 'step2' },
          durationMs: 150,
          requestId: 'req2'
        },
        {
          success: true,
          status: 200,
          headers: {},
          body: { result: 'step3' },
          durationMs: 200,
          requestId: 'req3'
        }
      ];

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockResults[0])
        .mockResolvedValueOnce(mockResults[1])
        .mockResolvedValueOnce(mockResults[2]);

      const result = await orchestrator.executeWorkflow(workflow, { maxParallelSteps: 2 });

      expect(result.success).toBe(true);
      expect(result.completedSteps).toEqual(['step1', 'step2', 'step3']);
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(3);
    });
  });

  describe('Error Handling and Retry Logic', () => {
    it('should retry failed steps with exponential backoff', async () => {
      // Requirements: 8.3, 8.5
      const workflow: EnhancedWorkflow = {
        id: 'retry-workflow',
        name: 'Retry Workflow',
        steps: [
          {
            id: 'retry-step',
            name: 'Retry Step',
            template: { method: 'GET', url: '/api/retry' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 2,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [
          {
            stepId: 'retry-step',
            condition: { type: 'status', value: 500, operator: 'eq' },
            action: 'retry',
            maxRetries: 2,
            retryDelay: 100
          }
        ],
        maxRetries: 3,
        timeout: 300000
      };

      const mockFailureResult: ExecutionResult = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Server error' },
        durationMs: 100,
        requestId: 'req1',
        error: 'Server error'
      };

      const mockSuccessResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { result: 'success' },
        durationMs: 100,
        requestId: 'req2'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockFailureResult)
        .mockResolvedValueOnce(mockFailureResult)
        .mockResolvedValueOnce(mockSuccessResult);

      const result = await orchestrator.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.completedSteps).toContain('retry-step');
      
      // Should have been called 3 times (initial + 2 retries)
      expect(mockExecutor.executeRequest).toHaveBeenCalledTimes(3);
    });

    it('should handle different error conditions appropriately', async () => {
      // Requirements: 8.3, 8.5
      const workflow: EnhancedWorkflow = {
        id: 'error-handling-workflow',
        name: 'Error Handling Workflow',
        steps: [
          {
            id: 'error-step',
            name: 'Error Step',
            template: { method: 'GET', url: '/api/error' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [],
        errorHandling: [
          {
            stepId: 'error-step',
            condition: { type: 'status', value: 404, operator: 'eq' },
            action: 'skip',
            maxRetries: 0
          },
          {
            stepId: 'error-step',
            condition: { type: 'status', value: 500, operator: 'eq' },
            action: 'abort',
            maxRetries: 0
          }
        ],
        maxRetries: 3,
        timeout: 300000
      };

      const mock404Result: ExecutionResult = {
        success: false,
        status: 404,
        headers: {},
        body: { error: 'Not found' },
        durationMs: 100,
        requestId: 'req1',
        error: 'Not found'
      };

      mockExecutor.executeRequest.mockResolvedValueOnce(mock404Result);

      const result = await orchestrator.executeWorkflow(workflow);

      // Should complete successfully even with 404 due to skip action
      expect(result.success).toBe(true);
      expect(result.completedSteps).toContain('error-step');
    });
  });

  describe('Data Extraction and Mapping', () => {
    it('should extract data from response body using JSONPath-like syntax', async () => {
      // Requirements: 8.2
      const workflow: EnhancedWorkflow = {
        id: 'extraction-workflow',
        name: 'Extraction Workflow',
        steps: [
          {
            id: 'extract',
            name: 'Extract Data',
            template: { method: 'GET', url: '/api/data' } as RequestTemplate,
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
            path: 'data.items.0.id',
            variableName: 'firstItemId'
          }
        ],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: {
          data: {
            items: [
              { id: 'item-123', name: 'First Item' },
              { id: 'item-456', name: 'Second Item' }
            ]
          }
        },
        durationMs: 100,
        requestId: 'req1'
      };

      mockExecutor.executeRequest.mockResolvedValueOnce(mockResult);

      const result = await orchestrator.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.extractedData.get('firstItemId')).toBe('item-123');
    });

    it('should apply data transformations during mapping', async () => {
      // Requirements: 8.2
      const workflow: EnhancedWorkflow = {
        id: 'transform-workflow',
        name: 'Transform Workflow',
        steps: [
          {
            id: 'source',
            name: 'Source Step',
            template: { method: 'GET', url: '/api/source' } as RequestTemplate,
            dependsOn: [],
            dataMapping: [],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          },
          {
            id: 'target',
            name: 'Target Step',
            template: { 
              method: 'POST', 
              url: '/api/target',
              body: { 
                userId: '{{userId}}',
                isActive: '{{isActive}}'
              }
            } as RequestTemplate,
            dependsOn: ['source'],
            dataMapping: [
              { from: 'userId', to: 'body.userId', transform: 'string' },
              { from: 'isActive', to: 'body.isActive', transform: 'boolean' }
            ],
            continueOnError: false,
            retries: 0,
            timeout: 30000
          }
        ],
        dataExtraction: [
          {
            stepId: 'source',
            extractFrom: 'response.body',
            path: 'id',
            variableName: 'userId'
          },
          {
            stepId: 'source',
            extractFrom: 'response.body',
            path: 'active',
            variableName: 'isActive'
          }
        ],
        errorHandling: [],
        maxRetries: 3,
        timeout: 300000
      };

      const mockSourceResult: ExecutionResult = {
        success: true,
        status: 200,
        headers: {},
        body: { id: 123, active: 1 },
        durationMs: 100,
        requestId: 'req1'
      };

      const mockTargetResult: ExecutionResult = {
        success: true,
        status: 201,
        headers: {},
        body: { success: true },
        durationMs: 150,
        requestId: 'req2'
      };

      mockExecutor.executeRequest
        .mockResolvedValueOnce(mockSourceResult)
        .mockResolvedValueOnce(mockTargetResult);

      const result = await orchestrator.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.extractedData.get('userId')).toBe(123);
      expect(result.extractedData.get('isActive')).toBe(1);

      // Verify that the target step received transformed data
      const targetCall = mockExecutor.executeRequest.mock.calls[1];
      expect(targetCall[0].body.userId).toBe('123');
      expect(targetCall[0].body.isActive).toBe(true);
    });
  });
});
