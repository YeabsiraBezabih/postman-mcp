// Tests for Test File Executor

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestFileExecutorImpl, TestFileExecutor } from '../components/test-file-executor.js';
import { JSONFileManager } from '../interfaces/file-manager.js';
import { EnhancedRequestExecutor } from '../interfaces/request-executor.js';
import { RequestTemplate, RouteInfo } from '../types/index.js';
import { TestConfiguration, TestScenario, TestMetadata } from '../types/testing.js';
import { ExecutionResult, ExecutionOptions } from '../types/execution.js';

describe('TestFileExecutor', () => {
  let executor: TestFileExecutor;
  let mockFileManager: JSONFileManager;
  let mockRequestExecutor: EnhancedRequestExecutor;

  const createMockTestConfiguration = (): TestConfiguration => {
    const route: RouteInfo = {
      path: '/api/users',
      method: 'POST'
    };

    const template: RequestTemplate = {
      id: 'template-1',
      name: 'Create User',
      route,
      url: 'https://api.example.com/api/users',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { name: 'Default User' }
    };

    const scenarios: TestScenario[] = [
      {
        id: 'scenario-1',
        name: 'Valid user creation',
        description: 'Test creating a valid user',
        data: { name: 'John Doe', email: 'john@example.com' },
        expectedStatus: 201,
        expectedResponse: { id: 1, name: 'John Doe', email: 'john@example.com' },
        tags: ['valid', 'creation'],
        enabled: true
      },
      {
        id: 'scenario-2',
        name: 'Invalid user creation',
        description: 'Test creating user with invalid data',
        data: { name: '' },
        expectedStatus: 400,
        tags: ['invalid', 'validation'],
        enabled: true
      },
      {
        id: 'scenario-3',
        name: 'Disabled scenario',
        description: 'This scenario is disabled',
        data: { name: 'Disabled User' },
        expectedStatus: 201,
        tags: ['disabled'],
        enabled: false
      }
    ];

    const metadata: TestMetadata = {
      createdAt: new Date('2025-01-01'),
      lastUsed: new Date('2025-01-01'),
      useCount: 0,
      successRate: 0,
      averageResponseTime: 0
    };

    return {
      id: 'test-config-1',
      name: 'User Creation Tests',
      route: '/api/users',
      method: 'POST',
      template,
      scenarios,
      metadata
    };
  };

  const createMockExecutionResult = (success: boolean, status: number, body?: unknown): ExecutionResult => ({
    success,
    status,
    headers: { 'Content-Type': 'application/json' },
    body: body || { message: success ? 'Success' : 'Error' },
    durationMs: 100,
    requestId: `req-${Date.now()}`,
    error: success ? undefined : 'Request failed'
  });

  beforeEach(() => {
    // Create mock file manager
    mockFileManager = {
      createTestFile: vi.fn(),
      updateTestFile: vi.fn(),
      loadTestFile: vi.fn(),
      listTestFiles: vi.fn(),
      organizeByEndpoint: vi.fn(),
      deleteTestFile: vi.fn(),
      createDirectoryStructure: vi.fn(),
      backupTestFiles: vi.fn(),
      restoreTestFiles: vi.fn()
    };

    // Create mock request executor
    mockRequestExecutor = {
      executeRequest: vi.fn(),
      executeParallel: vi.fn(),
      executeWorkflow: vi.fn(),
      retryWithBackoff: vi.fn(),
      executeCustomMethod: vi.fn(),
      validateResponse: vi.fn(),
      getStatistics: vi.fn(),
      cancelRequests: vi.fn(),
      getRequestStatus: vi.fn()
    };

    executor = new TestFileExecutorImpl(mockFileManager, mockRequestExecutor);
  });

  describe('loadTestConfiguration', () => {
    it('should load and validate test configuration', async () => {
      const mockConfig = createMockTestConfiguration();
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(mockConfig);

      const result = await executor.loadTestConfiguration('/path/to/test.json');

      expect(result).toEqual(mockConfig);
      expect(mockFileManager.loadTestFile).toHaveBeenCalledWith('/path/to/test.json');
    });

    it('should throw error for invalid configuration', async () => {
      const invalidConfig = {
        ...createMockTestConfiguration(),
        scenarios: [] // No scenarios
      };
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(invalidConfig);

      await expect(executor.loadTestConfiguration('/path/to/test.json'))
        .rejects.toThrow('Test configuration has no scenarios');
    });

    it('should throw error when no enabled scenarios', async () => {
      const configWithDisabledScenarios = {
        ...createMockTestConfiguration(),
        scenarios: [
          {
            id: 'disabled-1',
            name: 'Disabled',
            description: 'Disabled scenario',
            data: {},
            expectedStatus: 200,
            tags: [],
            enabled: false
          }
        ]
      };
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(configWithDisabledScenarios);

      await expect(executor.loadTestConfiguration('/path/to/test.json'))
        .rejects.toThrow('Test configuration has no enabled scenarios');
    });
  });

  describe('convertToRequestTemplates', () => {
    it('should convert enabled scenarios to request templates', () => {
      const config = createMockTestConfiguration();
      const templates = executor.convertToRequestTemplates(config);

      expect(templates).toHaveLength(2); // Only enabled scenarios
      expect(templates[0].id).toBe('test-config-1-scenario-1');
      expect(templates[0].name).toBe('User Creation Tests - Valid user creation');
      expect(templates[0].body).toEqual({ name: 'John Doe', email: 'john@example.com' });
      
      expect(templates[1].id).toBe('test-config-1-scenario-2');
      expect(templates[1].body).toEqual({ name: '' });
    });

    it('should merge scenario data with template body', () => {
      const config = createMockTestConfiguration();
      const templates = executor.convertToRequestTemplates(config);

      // First scenario should merge data
      expect(templates[0].body).toEqual({ name: 'John Doe', email: 'john@example.com' });
      
      // Second scenario should override template data
      expect(templates[1].body).toEqual({ name: '' });
    });

    it('should return empty array when no enabled scenarios', () => {
      const config = {
        ...createMockTestConfiguration(),
        scenarios: createMockTestConfiguration().scenarios.map(s => ({ ...s, enabled: false }))
      };

      const templates = executor.convertToRequestTemplates(config);
      expect(templates).toHaveLength(0);
    });
  });

  describe('executeTestScenario', () => {
    it('should execute scenario successfully', async () => {
      const config = createMockTestConfiguration();
      const mockResult = createMockExecutionResult(true, 201, { id: 1, name: 'John Doe', email: 'john@example.com' });
      vi.mocked(mockRequestExecutor.executeRequest).mockResolvedValue(mockResult);

      const result = await executor.executeTestScenario(config, 'scenario-1');

      expect(result.success).toBe(true);
      expect(result.scenarioId).toBe('scenario-1');
      expect(result.scenarioName).toBe('Valid user creation');
      expect(result.expectedStatus).toBe(201);
      expect(result.actualStatus).toBe(201);
      expect(result.responseMatches).toBe(true);
      expect(result.validationErrors).toHaveLength(0);
    });

    it('should handle scenario with wrong status code', async () => {
      const config = createMockTestConfiguration();
      const mockResult = createMockExecutionResult(true, 200); // Expected 201, got 200
      vi.mocked(mockRequestExecutor.executeRequest).mockResolvedValue(mockResult);

      const result = await executor.executeTestScenario(config, 'scenario-1');

      expect(result.success).toBe(false);
      expect(result.expectedStatus).toBe(201);
      expect(result.actualStatus).toBe(200);
    });

    it('should handle scenario with mismatched response', async () => {
      const config = createMockTestConfiguration();
      const mockResult = createMockExecutionResult(true, 201, { id: 2, name: 'Different User' }); // Different response
      vi.mocked(mockRequestExecutor.executeRequest).mockResolvedValue(mockResult);

      const result = await executor.executeTestScenario(config, 'scenario-1');

      expect(result.success).toBe(false);
      expect(result.responseMatches).toBe(false);
    });

    it('should throw error for non-existent scenario', async () => {
      const config = createMockTestConfiguration();

      await expect(executor.executeTestScenario(config, 'non-existent'))
        .rejects.toThrow('Scenario with ID non-existent not found');
    });

    it('should throw error for disabled scenario', async () => {
      const config = createMockTestConfiguration();

      await expect(executor.executeTestScenario(config, 'scenario-3'))
        .rejects.toThrow('Scenario scenario-3 is disabled');
    });

    it('should handle execution errors gracefully', async () => {
      const config = createMockTestConfiguration();
      vi.mocked(mockRequestExecutor.executeRequest).mockRejectedValue(new Error('Network error'));

      const result = await executor.executeTestScenario(config, 'scenario-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Network error');
    });
  });

  describe('executeAllScenarios', () => {
    it('should execute all enabled scenarios', async () => {
      const config = createMockTestConfiguration();
      const mockResults = [
        createMockExecutionResult(true, 201, { id: 1, name: 'John Doe', email: 'john@example.com' }),
        createMockExecutionResult(false, 400)
      ];
      
      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValueOnce(mockResults[0])
        .mockResolvedValueOnce(mockResults[1]);

      const result = await executor.executeAllScenarios(config);

      expect(result.totalScenarios).toBe(3);
      expect(result.executedScenarios).toBe(2);
      expect(result.successfulScenarios).toBe(1);
      expect(result.failedScenarios).toBe(1);
      expect(result.skippedScenarios).toBe(1);
      expect(result.scenarioResults).toHaveLength(2);
      expect(result.overallSuccess).toBe(false); // One failed
    });

    it('should handle all scenarios succeeding', async () => {
      const config = {
        ...createMockTestConfiguration(),
        scenarios: [
          {
            ...createMockTestConfiguration().scenarios[0],
            expectedStatus: 201
          },
          {
            ...createMockTestConfiguration().scenarios[1],
            expectedStatus: 400
          }
        ]
      };

      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValueOnce(createMockExecutionResult(true, 201, { id: 1, name: 'John Doe', email: 'john@example.com' }))
        .mockResolvedValueOnce(createMockExecutionResult(true, 400));

      const result = await executor.executeAllScenarios(config);

      expect(result.overallSuccess).toBe(true);
      expect(result.successfulScenarios).toBe(2);
      expect(result.failedScenarios).toBe(0);
    });
  });

  describe('executeTestFile', () => {
    it('should execute test file successfully', async () => {
      const config = createMockTestConfiguration();
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(config);
      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValueOnce(createMockExecutionResult(true, 201, { id: 1, name: 'John Doe', email: 'john@example.com' }))
        .mockResolvedValueOnce(createMockExecutionResult(true, 400));

      const result = await executor.executeTestFile('/path/to/test.json');

      expect(result.filePath).toBe('/path/to/test.json');
      expect(result.configId).toBe('test-config-1');
      expect(result.executedScenarios).toBe(2);
      expect(mockFileManager.updateTestFile).toHaveBeenCalled();
    });

    it('should filter scenarios by IDs when provided', async () => {
      const config = createMockTestConfiguration();
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(config);
      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValue(createMockExecutionResult(true, 201));

      const result = await executor.executeTestFile('/path/to/test.json', ['scenario-1']);

      expect(result.executedScenarios).toBe(1);
      expect(result.scenarioResults[0].scenarioId).toBe('scenario-1');
    });

    it('should handle file loading errors', async () => {
      vi.mocked(mockFileManager.loadTestFile).mockRejectedValue(new Error('File not found'));

      const result = await executor.executeTestFile('/path/to/test.json');

      expect(result.overallSuccess).toBe(false);
      expect(result.error).toContain('File not found');
    });
  });

  describe('executeMultipleTestFiles', () => {
    it('should execute multiple test files with concurrency control', async () => {
      const config1 = { ...createMockTestConfiguration(), id: 'config-1' };
      const config2 = { ...createMockTestConfiguration(), id: 'config-2' };
      
      vi.mocked(mockFileManager.loadTestFile)
        .mockResolvedValueOnce(config1)
        .mockResolvedValueOnce(config2);
      
      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValue(createMockExecutionResult(true, 201));

      const result = await executor.executeMultipleTestFiles(['/path/1.json', '/path/2.json'], 2);

      expect(result.totalFiles).toBe(2);
      expect(result.executedFiles).toBe(2);
      expect(result.fileResults).toHaveLength(2);
    });

    it('should handle mixed success and failure', async () => {
      const successConfig = createMockTestConfiguration();
      // Modify the config to have scenarios without expected responses for easier testing
      successConfig.scenarios = [
        {
          id: 'scenario-1',
          name: 'Simple success scenario',
          description: 'Test scenario without expected response',
          data: { name: 'John Doe' },
          expectedStatus: 201,
          tags: ['success'],
          enabled: true
        }
      ];
      
      vi.mocked(mockFileManager.loadTestFile)
        .mockResolvedValueOnce(successConfig)
        .mockRejectedValueOnce(new Error('File error'));
      
      vi.mocked(mockRequestExecutor.executeRequest)
        .mockResolvedValue(createMockExecutionResult(true, 201));

      const result = await executor.executeMultipleTestFiles(['/path/1.json', '/path/2.json']);

      expect(result.totalFiles).toBe(2);
      expect(result.executedFiles).toBe(2);
      expect(result.successfulFiles).toBe(1);
      expect(result.failedFiles).toBe(1);
      expect(result.overallSuccess).toBe(false);
    });
  });

  describe('validateScenarioData', () => {
    it('should validate scenario data successfully', () => {
      const scenario: TestScenario = {
        id: 'test-scenario',
        name: 'Test',
        description: 'Test scenario',
        data: { name: 'John' },
        expectedStatus: 200,
        tags: [],
        enabled: true
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Test Template',
        route: { path: '/test', method: 'POST' },
        url: 'https://api.example.com/test',
        method: 'POST',
        headers: {},
        body: { name: 'Default' }
      };

      const result = executor.validateScenarioData(scenario, template);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect invalid status codes', () => {
      const scenario: TestScenario = {
        id: 'test-scenario',
        name: 'Test',
        description: 'Test scenario',
        data: {},
        expectedStatus: 999, // Invalid status code
        tags: [],
        enabled: true
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Test Template',
        route: { path: '/test', method: 'GET' },
        url: 'https://api.example.com/test',
        method: 'GET',
        headers: {}
      };

      const result = executor.validateScenarioData(scenario, template);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid expected status code: 999');
    });

    it('should warn about missing data when template expects body', () => {
      const scenario: TestScenario = {
        id: 'test-scenario',
        name: 'Test',
        description: 'Test scenario',
        data: null,
        expectedStatus: 200,
        tags: [],
        enabled: true
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Test Template',
        route: { path: '/test', method: 'POST' },
        url: 'https://api.example.com/test',
        method: 'POST',
        headers: {},
        body: { name: 'Default' }
      };

      const result = executor.validateScenarioData(scenario, template);

      expect(result.valid).toBe(true);
      expect(result.warnings).toContain('Scenario has no data but template expects a request body');
    });
  });

  describe('updateTestMetadata', () => {
    it('should update metadata after successful execution', async () => {
      const config = createMockTestConfiguration();
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(config);
      
      const successResult = createMockExecutionResult(true, 200);
      await executor.updateTestMetadata('/path/to/test.json', 'scenario-1', successResult);

      expect(mockFileManager.updateTestFile).toHaveBeenCalledWith(
        '/path/to/test.json',
        expect.objectContaining({
          metadata: expect.objectContaining({
            useCount: 1,
            lastSuccessfulRun: expect.any(Date)
          })
        })
      );
    });

    it('should update metadata after failed execution', async () => {
      const config = createMockTestConfiguration();
      vi.mocked(mockFileManager.loadTestFile).mockResolvedValue(config);
      
      const failedResult = createMockExecutionResult(false, 500);
      await executor.updateTestMetadata('/path/to/test.json', 'scenario-1', failedResult);

      expect(mockFileManager.updateTestFile).toHaveBeenCalledWith(
        '/path/to/test.json',
        expect.objectContaining({
          metadata: expect.objectContaining({
            useCount: 1,
            lastFailedRun: expect.any(Date)
          })
        })
      );
    });

    it('should handle metadata update errors gracefully', async () => {
      vi.mocked(mockFileManager.loadTestFile).mockRejectedValue(new Error('File error'));
      
      const successResult = createMockExecutionResult(true, 200);
      
      // Should not throw error
      await expect(executor.updateTestMetadata('/path/to/test.json', 'scenario-1', successResult))
        .resolves.not.toThrow();
    });
  });
});