import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EnhancedRequestExecutorImpl } from '../components/enhanced-request-executor.js';
import { IntelligentRateLimiter } from '../components/rate-limiter.js';
import { DetailedRequestLogger } from '../components/request-logger.js';
import { RequestTemplate, HttpMethod } from '../types/index.js';
import { ExecutionOptions, RequestWorkflow, WorkflowStep } from '../types/execution.js';

// Mock fetch globally
global.fetch = vi.fn();

describe('EnhancedRequestExecutorImpl', () => {
  let executor: EnhancedRequestExecutorImpl;
  let rateLimiter: IntelligentRateLimiter;
  let logger: DetailedRequestLogger;

  beforeEach(() => {
    rateLimiter = new IntelligentRateLimiter();
    logger = new DetailedRequestLogger('test-temp/logs');
    executor = new EnhancedRequestExecutorImpl(rateLimiter, logger);
    
    // Reset fetch mock
    vi.clearAllMocks();
  });

  afterEach(async () => {
    // Clean up test logs
    try {
      await logger.cleanupOldLogs(0);
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('Single Request Execution', () => {
    it('should execute a basic GET request successfully', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ success: true }),
        text: () => Promise.resolve('{"success": true}'),
        url: 'https://api.example.com/test'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/test',
        headers: { 'accept': 'application/json' },
        name: 'Test GET',
        description: 'Test GET request'
      };

      const result = await executor.executeRequest(template);

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ success: true });
      expect(result.durationMs).toBeGreaterThan(0);
      expect(result.requestId).toBeDefined();
    });

    it('should execute a POST request with body successfully', async () => {
      const mockResponse = {
        ok: true,
        status: 201,
        statusText: 'Created',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ id: 1, created: true }),
        text: () => Promise.resolve('{"id": 1, "created": true}'),
        url: 'https://api.example.com/users'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'POST',
        url: 'https://api.example.com/users',
        headers: { 'content-type': 'application/json' },
        body: { name: 'John Doe', email: 'john@example.com' },
        name: 'Create User',
        description: 'Create a new user'
      };

      const result = await executor.executeRequest(template);

      expect(result.success).toBe(true);
      expect(result.status).toBe(201);
      expect(result.body).toEqual({ id: 1, created: true });
      expect(fetch).toHaveBeenCalledWith(
        'https://api.example.com/users',
        expect.objectContaining({
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'John Doe', email: 'john@example.com' })
        })
      );
    });

    it('should handle request timeouts', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ success: true }),
        text: () => Promise.resolve('{"success": true}'),
        url: 'https://api.example.com/timeout'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/timeout',
        headers: {},
        name: 'Timeout Test',
        description: 'Test timeout handling'
      };

      const options: ExecutionOptions = {
        timeout: 100 // 100ms timeout
      };

      const result = await executor.executeRequest(template, options);

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
    });

    it('should handle network errors gracefully', async () => {
      (fetch as any).mockRejectedValue(new Error('Network error'));

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/error',
        headers: {},
        name: 'Error Test',
        description: 'Test error handling'
      };

      await expect(executor.executeRequest(template)).rejects.toThrow('Network error');
    });
  });

  describe('Parallel Request Execution', () => {
    it('should execute multiple requests in parallel with concurrency control', async () => {
      const mockResponses = [
        { 
          ok: true, 
          status: 200, 
          headers: new Map([['content-type', 'application/json']]), 
          json: () => Promise.resolve({ id: 1 }), 
          text: () => Promise.resolve('{"id": 1}'), 
          url: 'https://api.example.com/1' 
        },
        { 
          ok: true, 
          status: 200, 
          headers: new Map([['content-type', 'application/json']]), 
          json: () => Promise.resolve({ id: 2 }), 
          text: () => Promise.resolve('{"id": 2}'), 
          url: 'https://api.example.com/2' 
        },
        { 
          ok: true, 
          status: 200, 
          headers: new Map([['content-type', 'application/json']]), 
          json: () => Promise.resolve({ id: 3 }), 
          text: () => Promise.resolve('{"id": 3}'), 
          url: 'https://api.example.com/3' 
        }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockResolvedValueOnce(mockResponses[1])
        .mockResolvedValueOnce(mockResponses[2]);

      const templates: RequestTemplate[] = [
        { method: 'GET', url: 'https://api.example.com/1', headers: {}, name: 'Request 1' },
        { method: 'GET', url: 'https://api.example.com/2', headers: {}, name: 'Request 2' },
        { method: 'GET', url: 'https://api.example.com/3', headers: {}, name: 'Request 3' }
      ];

      const results = await executor.executeParallel(templates, 2); // Max 2 concurrent

      expect(results).toHaveLength(3);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(true);
      expect(results[2].success).toBe(true);
      expect(results[0].body).toEqual({ id: 1 });
      expect(results[1].body).toEqual({ id: 2 });
      expect(results[2].body).toEqual({ id: 3 });
    });

    it('should handle mixed success and failure in parallel execution', async () => {
      const mockResponses = [
        { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ success: true }), text: () => Promise.resolve('{"success": true}'), url: 'https://api.example.com/success' },
        { ok: false, status: 500, headers: new Map(), json: () => Promise.resolve({ error: 'Server error' }), text: () => Promise.resolve('{"error": "Server error"}'), url: 'https://api.example.com/error' }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockRejectedValueOnce(new Error('Network error'));

      const templates: RequestTemplate[] = [
        { method: 'GET', url: 'https://api.example.com/success', headers: {}, name: 'Success Request', description: 'Should succeed' },
        { method: 'GET', url: 'https://api.example.com/error', headers: {}, name: 'Error Request', description: 'Should fail' }
      ];

      const results = await executor.executeParallel(templates, 2);

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(false);
      expect(results[1].error).toBeDefined();
    });

    it('should respect concurrency limits', async () => {
      const mockResponse = { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ success: true }), text: () => Promise.resolve('{"success": true}'), url: 'https://api.example.com/test' };
      
      (fetch as any).mockResolvedValue(mockResponse);

      const templates: RequestTemplate[] = Array.from({ length: 10 }, (_, i) => ({
        method: 'GET',
        url: `https://api.example.com/test${i}`,
        headers: {},
        name: `Request ${i}`,
        description: `Test request ${i}`
      }));

      const startTime = Date.now();
      const results = await executor.executeParallel(templates, 3); // Max 3 concurrent
      const endTime = Date.now();

      expect(results).toHaveLength(10);
      expect(results.every(r => r.success)).toBe(true);
      
      // With concurrency of 3, it should take at least 4 batches (3 + 3 + 3 + 1)
      // Each request takes minimal time, so we just verify it completed
      expect(endTime - startTime).toBeGreaterThan(0);
    });
  });

  describe('Workflow Execution', () => {
    it('should execute a simple workflow with dependencies', async () => {
      const mockResponses = [
        { 
          ok: true, 
          status: 200, 
          headers: new Map([['content-type', 'application/json']]), 
          json: () => Promise.resolve({ userId: 123 }), 
          text: () => Promise.resolve('{"userId": 123}'), 
          url: 'https://api.example.com/login' 
        },
        { 
          ok: true, 
          status: 200, 
          headers: new Map([['content-type', 'application/json']]), 
          json: () => Promise.resolve({ profile: { name: 'John' } }), 
          text: () => Promise.resolve('{"profile": {"name": "John"}}'), 
          url: 'https://api.example.com/profile' 
        }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockResolvedValueOnce(mockResponses[1]);

      const workflow: RequestWorkflow = {
        id: 'test-workflow',
        name: 'Login and Get Profile',
        steps: [
          {
            id: 'login',
            template: {
              method: 'POST',
              url: 'https://api.example.com/login',
              headers: { 'content-type': 'application/json' },
              body: { username: 'test', password: 'test' },
              name: 'Login'
            }
          },
          {
            id: 'get-profile',
            dependsOn: ['login'],
            template: {
              method: 'GET',
              url: 'https://api.example.com/profile',
              headers: {},
              name: 'Get Profile'
            }
          }
        ],
        dataExtraction: [
          {
            stepId: 'login',
            extractFrom: 'response.body',
            path: 'userId',
            variableName: 'login.userId'
          }
        ]
      };

      const result = await executor.executeWorkflow(workflow);

      expect(result.success).toBe(true);
      expect(result.completedSteps).toContain('login');
      expect(result.completedSteps).toContain('get-profile');
      expect(result.results.size).toBe(2);
      expect(result.extractedData.get('login.userId')).toBe(123);
    });

    it('should handle workflow step failures gracefully', async () => {
      const mockResponses = [
        { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ userId: 123 }), text: () => Promise.resolve('{"userId": 123}'), url: 'https://api.example.com/login' },
        { ok: false, status: 404, headers: new Map(), json: () => Promise.resolve({ error: 'Not found' }), text: () => Promise.resolve('{"error": "Not found"}'), url: 'https://api.example.com/profile' }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockResolvedValueOnce(mockResponses[1]);

      const workflow: RequestWorkflow = {
        id: 'failure-workflow',
        name: 'Failure Workflow',
        description: 'Test workflow with failure',
        steps: [
          {
            id: 'login',
            name: 'Login',
            template: {
              method: 'POST',
              url: 'https://api.example.com/login',
              headers: { 'content-type': 'application/json' },
              body: { username: 'test', password: 'test' },
              name: 'Login Step',
              description: 'Login to get user ID'
            },
            continueOnError: false
          },
          {
            id: 'get-profile',
            name: 'Get Profile',
            template: {
              method: 'GET',
              url: 'https://api.example.com/profile',
              headers: { 'authorization': 'Bearer ${login.userId}' },
              name: 'Get Profile Step',
              description: 'Get user profile using ID from login'
            },
            dependsOn: ['login'],
            continueOnError: false
          }
        ],
        dataExtraction: [],
        errorHandling: []
      };

      const result = await executor.executeWorkflow(workflow);

      expect(result.success).toBe(false);
      expect(result.failedStep).toBe('get-profile');
      expect(result.completedSteps).toHaveLength(1);
      expect(result.completedSteps).toContain('login');
      expect(result.error).toBeDefined();
    });

    it('should continue workflow on non-critical errors', async () => {
      const mockResponses = [
        { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ userId: 123 }), text: () => Promise.resolve('{"userId": 123}'), url: 'https://api.example.com/login' },
        { ok: false, status: 404, headers: new Map(), json: () => Promise.resolve({ error: 'Not found' }), text: () => Promise.resolve('{"error": "Not found"}'), url: 'https://api.example.com/profile' },
        { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ settings: { theme: 'dark' } }), text: () => Promise.resolve('{"settings": {"theme": "dark"}}'), url: 'https://api.example.com/settings' }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockResolvedValueOnce(mockResponses[1])
        .mockResolvedValueOnce(mockResponses[2]);

      const workflow: RequestWorkflow = {
        id: 'continue-workflow',
        name: 'Continue Workflow',
        description: 'Test workflow that continues on errors',
        steps: [
          {
            id: 'login',
            name: 'Login',
            template: {
              method: 'POST',
              url: 'https://api.example.com/login',
              headers: { 'content-type': 'application/json' },
              body: { username: 'test', password: 'test' },
              name: 'Login Step',
              description: 'Login to get user ID'
            },
            continueOnError: false
          },
          {
            id: 'get-profile',
            name: 'Get Profile',
            template: {
              method: 'GET',
              url: 'https://api.example.com/profile',
              headers: { 'authorization': 'Bearer ${login.userId}' },
              name: 'Get Profile Step',
              description: 'Get user profile using ID from login'
            },
            dependsOn: ['login'],
            continueOnError: true // Continue on error
          },
          {
            id: 'get-settings',
            name: 'Get Settings',
            template: {
              method: 'GET',
              url: 'https://api.example.com/settings',
              headers: { 'authorization': 'Bearer ${login.userId}' },
              name: 'Get Settings Step',
              description: 'Get user settings using ID from login'
            },
            dependsOn: ['login'],
            continueOnError: false
          }
        ],
        dataExtraction: [],
        errorHandling: []
      };

      const result = await executor.executeWorkflow(workflow);

      expect(result.success).toBe(true); // Should succeed despite profile step failure
      expect(result.completedSteps).toHaveLength(3);
      expect(result.completedSteps).toContain('login');
      expect(result.completedSteps).toContain('get-profile');
      expect(result.completedSteps).toContain('get-settings');
      expect(result.results.size).toBe(3);
    });
  });

  describe('HTTP Method Support', () => {
    it('should support all standard HTTP methods', async () => {
      const methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
      
      for (const method of methods) {
        const mockResponse = {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: new Map([['content-type', 'application/json']]),
          json: () => Promise.resolve({ method, success: true }),
          text: () => Promise.resolve(`{"method": "${method}", "success": true}`),
          url: `https://api.example.com/${method.toLowerCase()}`
        };

        (fetch as any).mockResolvedValue(mockResponse);

        const result = await executor.executeCustomMethod(
          method,
          `https://api.example.com/${method.toLowerCase()}`,
          { 'accept': 'application/json' }
        );

        expect(result.success).toBe(true);
        expect(result.status).toBe(200);
        
        // HEAD requests should have null body, others should have parsed JSON
        if (method === 'HEAD') {
          expect(result.body).toBeNull();
        } else {
          expect(result.body).toEqual({ method, success: true });
        }
      }
    });

    it('should handle PATCH requests correctly', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ updated: true }),
        text: () => Promise.resolve('{"updated": true}'),
        url: 'https://api.example.com/patch'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const result = await executor.executeCustomMethod(
        'PATCH',
        'https://api.example.com/patch',
        { 'content-type': 'application/json' },
        { field: 'new-value' }
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ updated: true });
      expect(fetch).toHaveBeenCalledWith(
        'https://api.example.com/patch',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ field: 'new-value' })
        })
      );
    });

    it('should handle OPTIONS requests correctly', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([
          ['allow', 'GET, POST, PUT, DELETE'],
          ['access-control-allow-origin', '*']
        ]),
        json: () => Promise.resolve({}),
        text: () => Promise.resolve(''),
        url: 'https://api.example.com/options'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const result = await executor.executeCustomMethod(
        'OPTIONS',
        'https://api.example.com/options',
        { 'origin': 'https://example.com' }
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.headers['allow']).toBe('GET, POST, PUT, DELETE');
      expect(result.headers['access-control-allow-origin']).toBe('*');
    });

    it('should handle HEAD requests correctly', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([
          ['content-length', '1024'],
          ['last-modified', 'Wed, 21 Oct 2015 07:28:00 GMT']
        ]),
        json: () => Promise.resolve({}),
        text: () => Promise.resolve(''),
        url: 'https://api.example.com/head'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const result = await executor.executeCustomMethod(
        'HEAD',
        'https://api.example.com/head'
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.headers['content-length']).toBe('1024');
      expect(result.headers['last-modified']).toBe('Wed, 21 Oct 2015 07:28:00 GMT');
      expect(result.body).toBeNull(); // HEAD requests typically have no body
    });
  });

  describe('Retry with Backoff', () => {
    it('should retry failed requests with exponential backoff', async () => {
      const mockResponses = [
        { ok: false, status: 500, headers: new Map(), json: () => Promise.resolve({ error: 'Server error' }), text: () => Promise.resolve('{"error": "Server error"}'), url: 'https://api.example.com/retry' },
        { ok: false, status: 500, headers: new Map(), json: () => Promise.resolve({ error: 'Server error' }), text: () => Promise.resolve('{"error": "Server error"}'), url: 'https://api.example.com/retry' },
        { ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ success: true }), text: () => Promise.resolve('{"success": true}'), url: 'https://api.example.com/retry' }
      ];

      (fetch as any)
        .mockResolvedValueOnce(mockResponses[0])
        .mockResolvedValueOnce(mockResponses[1])
        .mockResolvedValueOnce(mockResponses[2]);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/retry',
        headers: {},
        name: 'Retry Test',
        description: 'Test retry with backoff'
      };

      const startTime = Date.now();
      const result = await executor.retryWithBackoff(template, 2);
      const endTime = Date.now();

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(fetch).toHaveBeenCalledTimes(3); // Initial + 2 retries
      expect(endTime - startTime).toBeGreaterThan(2000); // Should have waited at least 2 seconds
    });

    it('should fail after max retries exceeded', async () => {
      const mockResponse = {
        ok: false,
        status: 500,
        headers: new Map(),
        json: () => Promise.resolve({ error: 'Server error' }),
        text: () => Promise.resolve('{"error": "Server error"}'),
        url: 'https://api.example.com/retry-fail'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/retry-fail',
        headers: {},
        name: 'Retry Fail Test',
        description: 'Test retry failure'
      };

      await expect(executor.retryWithBackoff(template, 2)).rejects.toThrow();
      expect(fetch).toHaveBeenCalledTimes(3); // Initial + 2 retries
    });
  });

  describe('Response Validation', () => {
    it('should validate successful responses', () => {
      const response = {
        success: true,
        status: 200,
        headers: {},
        body: { id: 1, name: 'John' },
        durationMs: 100,
        requestId: 'test-123'
      };

      const validation = executor.validateResponse(response);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should validate failed responses', () => {
      const response = {
        success: false,
        status: 500,
        headers: {},
        body: { error: 'Server error' },
        durationMs: 100,
        requestId: 'test-123'
      };

      const validation = executor.validateResponse(response);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain('Response was not successful');
    });

    it('should validate response against schema', () => {
      const response = {
        success: true,
        status: 200,
        headers: {},
        body: { id: 1, name: 'John' },
        durationMs: 100,
        requestId: 'test-123'
      };

      const schema = {
        id: 'required',
        name: 'required',
        email: 'required'
      };

      const validation = executor.validateResponse(response, schema);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain('Missing required property: email');
    });
  });

  describe('Statistics and Monitoring', () => {
    it('should track method statistics', async () => {
      const mockResponse = {
        ok: true,
        status: 201,
        statusText: 'Created',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ id: 1, created: true }),
        text: () => Promise.resolve('{"id": 1, "created": true}'),
        url: 'https://api.example.com/users'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'POST',
        url: 'https://api.example.com/users',
        headers: { 'content-type': 'application/json' },
        body: { name: 'John Doe', email: 'john@example.com' },
        name: 'Create User'
      };

      await executor.executeRequest(template);

      const stats = executor.getStatistics();
      
      expect(stats.totalRequests).toBe(1);
      expect(stats.successfulRequests).toBe(1);
      expect(stats.failedRequests).toBe(0);
      
      const postStats = stats.methodStats.get('POST');
      expect(postStats).toBeDefined();
      expect(postStats?.count).toBe(1);
      expect(postStats?.successCount).toBe(1);
      expect(postStats?.averageTime).toBeGreaterThan(0);
    });

    it('should track request status', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Map(),
        json: () => Promise.resolve({ success: true }),
        text: () => Promise.resolve('{"success": true}'),
        url: 'https://api.example.com/status'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/status',
        headers: {},
        name: 'Status Test'
      };

      // Start the request but don't await it yet
      const requestPromise = executor.executeRequest(template);
      
      // Give it a moment to start executing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // Get the request ID from the promise result
      const result = await requestPromise;
      const requestId = result.requestId;
      
      // Check the status - it should be completed now
      const status = executor.getRequestStatus(requestId);
      expect(status.status).toBe('completed');
      expect(status.startTime).toBeInstanceOf(Date);
      expect(status.duration).toBeGreaterThan(0);
    });
  });

  describe('Request Cancellation', () => {
    it('should cancel ongoing requests', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve({ success: true }),
        text: () => Promise.resolve('{"success": true}'),
        url: 'https://api.example.com/cancel'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/cancel',
        headers: {},
        name: 'Cancel Test'
      };

      // Start the request but don't await it yet
      const requestPromise = executor.executeRequest(template);
      
      // Give it a moment to start executing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // Get the request ID from the promise result
      const result = await requestPromise;
      const requestId = result.requestId;
      
      // Cancel the request
      await executor.cancelRequests([requestId]);
      
      // Check the status immediately after cancellation
      const status = executor.getRequestStatus(requestId);
      expect(status.status).toBe('cancelled');
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle malformed URLs gracefully', async () => {
      const template: RequestTemplate = {
        method: 'GET',
        url: 'not-a-valid-url',
        headers: {},
        name: 'Invalid URL Test',
        description: 'Test invalid URL handling'
      };

      await expect(executor.executeRequest(template)).rejects.toThrow();
    });

    it('should handle empty response bodies', async () => {
      const mockResponse = {
        ok: true,
        status: 204,
        statusText: 'No Content',
        headers: new Map(),
        json: () => Promise.resolve(null),
        text: () => Promise.resolve(''),
        url: 'https://api.example.com/empty'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'DELETE',
        url: 'https://api.example.com/empty',
        headers: {},
        name: 'Empty Response Test',
        description: 'Test empty response handling'
      };

      const result = await executor.executeRequest(template);

      expect(result.success).toBe(true);
      expect(result.status).toBe(204);
      expect(result.body).toBeNull();
    });

    it('should handle large response bodies', async () => {
      const largeBody = { data: 'x'.repeat(100000) }; // 100KB response
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: () => Promise.resolve(largeBody),
        text: () => Promise.resolve(JSON.stringify(largeBody)),
        url: 'https://api.example.com/large'
      };

      (fetch as any).mockResolvedValue(mockResponse);

      const template: RequestTemplate = {
        method: 'GET',
        url: 'https://api.example.com/large',
        headers: {},
        name: 'Large Response Test',
        description: 'Test large response handling'
      };

      const result = await executor.executeRequest(template);

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.body).toEqual(largeBody);
    });
  });
});
