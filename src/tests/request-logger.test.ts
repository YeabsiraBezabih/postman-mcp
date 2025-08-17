import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { DetailedRequestLogger } from '../components/request-logger.js';
import { 
  LoggedRequest, 
  LoggedResponse, 
  LogFilter 
} from '../types/logging.js';

describe('DetailedRequestLogger', () => {
  let logger: DetailedRequestLogger;
  let testLogDir: string;

  beforeEach(async () => {
    // Create a unique test directory for each test
    testLogDir = path.join('test-temp', `logs-${Date.now()}`);
    logger = new DetailedRequestLogger(testLogDir);
    await logger.initialize();
  });

  afterEach(async () => {
    // Clean up test log directory
    try {
      await fs.rm(testLogDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('Basic Logging Functionality', () => {
    it('should log requests and return log ID', async () => {
      const request: LoggedRequest = {
        id: 'req-123',
        timestamp: Date.now(),
        route: '/api/users',
        method: 'POST',
        url: 'http://localhost:3000/api/users',
        headers: { 'content-type': 'application/json' },
        body: { name: 'John Doe', email: 'john@example.com' },
        environment: 'development'
      };

      const logId = await logger.logRequest(request);
      expect(logId).toBe('req-123');
    });

    it('should log responses and associate with request ID', async () => {
      const request: LoggedRequest = {
        id: 'req-456',
        timestamp: Date.now(),
        route: '/api/users',
        method: 'GET',
        url: 'http://localhost:3000/api/users',
        headers: { 'accept': 'application/json' },
        environment: 'development'
      };

      const response: LoggedResponse = {
        requestId: 'req-456',
        timestamp: Date.now() + 100,
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: [{ id: 1, name: 'John Doe' }],
        durationMs: 150
      };

      await logger.logRequest(request);
      await logger.logResponse(response, 'req-456');
    });

    it('should sanitize sensitive headers in logs', async () => {
      const request: LoggedRequest = {
        id: 'req-789',
        timestamp: Date.now(),
        route: '/api/auth',
        method: 'POST',
        url: 'http://localhost:3000/api/auth',
        headers: { 
          'authorization': 'Bearer secret-token',
          'x-api-key': 'secret-api-key',
          'content-type': 'application/json'
        },
        body: { username: 'user', password: 'pass' },
        environment: 'development'
      };

      await logger.logRequest(request);
      
      // Check that sensitive headers are redacted in the log files
      const logFiles = await logger['getLogFiles']();
      expect(logFiles.length).toBeGreaterThan(0);
      
      const logContent = await fs.readFile(logFiles[0], 'utf8');
      expect(logContent).toContain('[REDACTED]');
      expect(logContent).not.toContain('secret-token');
      expect(logContent).not.toContain('secret-api-key');
    });
  });

  describe('Daily Log Rotation and Organization', () => {
    it('should create daily log directories', async () => {
      const request: LoggedRequest = {
        id: 'req-rotation-test',
        timestamp: Date.now(),
        route: '/api/test',
        method: 'GET',
        url: 'http://localhost:3000/api/test',
        headers: {},
        environment: 'test'
      };

      await logger.logRequest(request);

      const today = new Date().toISOString().split('T')[0];
      const todayLogDir = path.join(testLogDir, today);
      
      const exists = await fs.access(todayLogDir).then(() => true).catch(() => false);
      expect(exists).toBe(true);
    });

    it('should organize logs by date with separate request/response files', async () => {
      const request: LoggedRequest = {
        id: 'req-org-test',
        timestamp: Date.now(),
        route: '/api/organization',
        method: 'POST',
        url: 'http://localhost:3000/api/organization',
        headers: { 'content-type': 'application/json' },
        body: { name: 'Test Org' },
        environment: 'test'
      };

      const response: LoggedResponse = {
        requestId: 'req-org-test',
        timestamp: Date.now() + 50,
        status: 201,
        headers: { 'content-type': 'application/json' },
        body: { id: 1, name: 'Test Org' },
        durationMs: 75
      };

      await logger.logRequest(request);
      await logger.logResponse(response, 'req-org-test');

      const today = new Date().toISOString().split('T')[0];
      const todayLogDir = path.join(testLogDir, today);
      
      const files = await fs.readdir(todayLogDir);
      expect(files).toContain('requests.jsonl');
      expect(files).toContain('responses.jsonl');
    });
  });

  describe('Structured Logging with Searchable Metadata', () => {
    it('should create structured log entries with all required fields', async () => {
      const request: LoggedRequest = {
        id: 'req-structured-1',
        timestamp: new Date('2024-01-15T10:00:00Z').getTime(),
        route: '/api/structured',
        method: 'POST',
        url: 'http://localhost:3000/api/structured',
        headers: { 'content-type': 'application/json' },
        body: { test: 'data' },
        environment: 'test'
      };

      const response: LoggedResponse = {
        requestId: 'req-structured-1',
        timestamp: new Date('2024-01-15T10:00:01Z').getTime(),
        status: 201,
        headers: { 'content-type': 'application/json' },
        body: { id: 1, created: true },
        durationMs: 100
      };

      await logger.logRequest(request);
      await logger.logResponse(response, 'req-structured-1');

      const logs = await logger.queryLogs({ route: '/api/structured' });
      expect(logs).toHaveLength(1);
      
      const log = logs[0];
      expect(log.request.id).toBe('req-structured-1');
      expect(log.request.route).toBe('/api/structured');
      expect(log.request.method).toBe('POST');
      expect(log.response?.status).toBe(201);
      expect(log.success).toBe(true);
    });

    it('should support filtering logs by various criteria', async () => {
      // Create test requests with consistent timestamps
      const baseTime = new Date('2024-01-15T10:00:00Z').getTime();
      const requests = [
        { id: 'req-users-1', route: '/api/users', method: 'GET', status: 200 },
        { id: 'req-users-2', route: '/api/users', method: 'POST', status: 201 },
        { id: 'req-users-3', route: '/api/users', method: 'PUT', status: 400 }
      ];

      for (let i = 0; i < requests.length; i++) {
        const req = requests[i];
        const request: LoggedRequest = {
          id: req.id,
          timestamp: baseTime + i * 1000,
          route: req.route,
          method: req.method,
          url: `http://localhost:3000${req.route}`,
          headers: {},
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: req.id,
          timestamp: baseTime + i * 1000 + 100,
          status: req.status,
          headers: {},
          body: {},
          durationMs: 100
        };

        await logger.logRequest(request);
        await logger.logResponse(response, req.id);
      }

      // Test various filters
      const userLogs = await logger.queryLogs({ route: '/api/users' });
      expect(userLogs).toHaveLength(3);

      const getLogs = await logger.queryLogs({ method: 'GET' });
      expect(getLogs).toHaveLength(1);

      const successLogs = await logger.queryLogs({ success: true });
      expect(successLogs).toHaveLength(2);

      const errorLogs = await logger.queryLogs({ success: false });
      expect(errorLogs).toHaveLength(1);

      const status200Logs = await logger.queryLogs({ status: 200 });
      expect(status200Logs).toHaveLength(1);
    });
  });

  describe('Success/Failure Pattern Analysis', () => {
    it('should analyze success patterns for routes', async () => {
      // Create successful requests with consistent timestamps
      const baseTime = new Date('2024-01-15T10:00:00Z').getTime();
      for (let i = 0; i < 5; i++) {
        const request: LoggedRequest = {
          id: `req-success-${i}`,
          timestamp: baseTime + i * 1000,
          route: '/api/success-pattern',
          method: 'POST',
          url: 'http://localhost:3000/api/success-pattern',
          headers: { 'content-type': 'application/json' },
          body: { data: `test-${i}` },
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: `req-success-${i}`,
          timestamp: baseTime + i * 1000 + 100,
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: { id: i, success: true },
          durationMs: 100 + i * 10
        };

        await logger.logRequest(request);
        await logger.logResponse(response, `req-success-${i}`);
      }

      const successPatterns = await logger.getSuccessPatterns('/api/success-pattern');
      expect(successPatterns).toHaveLength(1);
      expect(successPatterns[0].frequency).toBe(5);
      expect(successPatterns[0].route).toBe('/api/success-pattern');
      expect(successPatterns[0].method).toBe('POST');
    });

    it('should analyze failure patterns for routes', async () => {
      // Create failed requests
      const failureScenarios = [
        { status: 400, error: 'Bad Request' },
        { status: 400, error: 'Bad Request' },
        { status: 401, error: 'Unauthorized' },
        { status: 500, error: 'Internal Server Error' }
      ];

      for (let i = 0; i < failureScenarios.length; i++) {
        const scenario = failureScenarios[i];
        const request: LoggedRequest = {
          id: `req-failure-${i}`,
          timestamp: Date.now() + i,
          route: '/api/failure-pattern',
          method: 'POST',
          url: 'http://localhost:3000/api/failure-pattern',
          headers: { 'content-type': 'application/json' },
          body: { invalid: 'data' },
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: `req-failure-${i}`,
          timestamp: Date.now() + i + 100,
          status: scenario.status,
          headers: {},
          body: { error: scenario.error },
          durationMs: 50,
          error: scenario.error
        };

        await logger.logRequest(request);
        await logger.logResponse(response, `req-failure-${i}`);
      }

      const failurePatterns = await logger.getFailurePatterns('/api/failure-pattern');
      expect(failurePatterns).toHaveLength(3);
      
      const badRequestPattern = failurePatterns.find(p => p.failureReason === 'Bad Request');
      expect(badRequestPattern?.frequency).toBe(2);
      
      const unauthorizedPattern = failurePatterns.find(p => p.failureReason === 'Unauthorized');
      expect(unauthorizedPattern?.frequency).toBe(1);
    });
  });

  describe('Performance Trend Tracking', () => {
    it('should track performance trends over time', async () => {
      // Create requests over multiple "days" (using different timestamps)
      const baseTime = new Date('2024-01-15T00:00:00Z').getTime();
      
      for (let day = 0; day < 3; day++) {
        for (let req = 0; req < 3; req++) {
          const request: LoggedRequest = {
            id: `req-perf-${day}-${req}`,
            timestamp: baseTime + (day * 24 * 60 * 60 * 1000) + (req * 1000),
            route: '/api/performance',
            method: 'GET',
            url: 'http://localhost:3000/api/performance',
            headers: {},
            environment: 'test'
          };

          const response: LoggedResponse = {
            requestId: `req-perf-${day}-${req}`,
            timestamp: baseTime + (day * 24 * 60 * 60 * 1000) + (req * 1000) + 100,
            status: 200,
            headers: {},
            body: { data: `day-${day}-req-${req}` },
            durationMs: 100 + (day * 50) + (req * 10) // Increasing response times
          };

          await logger.logRequest(request);
          await logger.logResponse(response, `req-perf-${day}-${req}`);
        }
      }

      const patternAnalysis = await logger.analyzePatterns('/api/performance');
      expect(patternAnalysis.performanceTrends).toHaveLength(3);
      
      // Check that response times are increasing over days
      const trends = patternAnalysis.performanceTrends;
      expect(trends[1].averageResponseTime).toBeGreaterThan(trends[0].averageResponseTime);
      expect(trends[2].averageResponseTime).toBeGreaterThan(trends[1].averageResponseTime);
    });
  });

  describe('Correlation Analysis', () => {
    it('should correlate request patterns with response behaviors', async () => {
      // Create test data with consistent timestamps
      const baseTime = new Date('2024-01-15T10:00:00Z').getTime();
      
      // Create successful requests with different body sizes
      for (let i = 0; i < 3; i++) {
        const request: LoggedRequest = {
          id: `req-correlation-${i}`,
          timestamp: baseTime + i * 1000,
          route: '/api/correlation',
          method: 'POST',
          url: 'http://localhost:3000/api/correlation',
          headers: { 'content-type': 'application/json' },
          body: { data: 'x'.repeat((i + 1) * 100) }, // Different body sizes
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: `req-correlation-${i}`,
          timestamp: baseTime + i * 1000 + 100,
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: { success: true, size: (i + 1) * 100 },
          durationMs: 100 + (i * 50) // Longer response time for larger bodies
        };

        await logger.logRequest(request);
        await logger.logResponse(response, `req-correlation-${i}`);
      }

      const correlation = await logger.correlateRequestResponsePatterns('/api/correlation');
      
      expect(correlation.successfulPatterns.length).toBeGreaterThan(0);
      expect(correlation.performanceCorrelations.length).toBeGreaterThan(0);

      // Check that larger requests correlate with longer response times
      const correlations = correlation.performanceCorrelations;
      expect(correlations.length).toBeGreaterThan(0);
      
      // Verify that larger request sizes generally have longer response times
      for (let i = 1; i < correlations.length; i++) {
        if (correlations[i].requestSize > correlations[i-1].requestSize) {
          expect(correlations[i].avgResponseTime).toBeGreaterThanOrEqual(correlations[i-1].avgResponseTime);
        }
      }
    });
  });

  describe('Performance Bottleneck Detection', () => {
    it('should identify slow endpoints', async () => {
      // Create requests with varying response times to different endpoints
      const requests = [
        { id: 'req-slow-1', route: '/api/users', method: 'GET', duration: 1500 }, // Above 1000ms threshold
        { id: 'req-slow-2', route: '/api/products', method: 'POST', duration: 2000 }, // Above 1000ms threshold
        { id: 'req-fast-1', route: '/api/health', method: 'GET', duration: 500 },  // Below threshold
        { id: 'req-fast-2', route: '/api/status', method: 'GET', duration: 300 }   // Below threshold
      ];

      for (const req of requests) {
        const request: LoggedRequest = {
          id: req.id,
          timestamp: Date.now(),
          route: req.route,
          method: req.method,
          url: `http://localhost:3000${req.route}`,
          headers: {},
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: req.id,
          timestamp: Date.now() + 100,
          status: 200,
          headers: {},
          body: { data: 'test' },
          durationMs: req.duration
        };

        await logger.logRequest(request);
        await logger.logResponse(response, req.id);
      }

      const bottlenecks = await logger.identifyPerformanceBottlenecks();
      
      expect(bottlenecks.slowEndpoints.length).toBe(2);
      expect(bottlenecks.slowEndpoints[0].avgResponseTime).toBeGreaterThan(1000);
      expect(bottlenecks.suggestions).toContain('Consider implementing caching for slow endpoints');
    });

    it('should identify high error rate endpoints', async () => {
      // Create requests with high error rate
      for (let i = 0; i < 10; i++) {
        const request: LoggedRequest = {
          id: `req-error-${i}`,
          timestamp: Date.now() + i,
          route: '/api/error-prone',
          method: 'POST',
          url: 'http://localhost:3000/api/error-prone',
          headers: { 'content-type': 'application/json' },
          body: { test: i },
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: `req-error-${i}`,
          timestamp: Date.now() + i + 100,
          status: i < 3 ? 200 : 500, // 30% success rate
          headers: {},
          body: i < 3 ? { success: true } : { error: 'Internal error' },
          durationMs: 100,
          error: i < 3 ? undefined : 'Internal error'
        };

        await logger.logRequest(request);
        await logger.logResponse(response, `req-error-${i}`);
      }

      const bottlenecks = await logger.identifyPerformanceBottlenecks('/api/error-prone');
      
      expect(bottlenecks.highErrorRates.length).toBeGreaterThan(0);
      expect(bottlenecks.highErrorRates[0].errorRate).toBeGreaterThan(0.1); // Above 10% threshold
      expect(bottlenecks.suggestions).toContain('Review error handling and add retry logic');
    });
  });

  describe('Log Export and Statistics', () => {
    it('should export logs in various formats', async () => {
      // Create some test logs
      const request: LoggedRequest = {
        id: 'req-export-test',
        timestamp: Date.now(),
        route: '/api/export',
        method: 'GET',
        url: 'http://localhost:3000/api/export',
        headers: {},
        environment: 'test'
      };

      const response: LoggedResponse = {
        requestId: 'req-export-test',
        timestamp: Date.now() + 100,
        status: 200,
        headers: {},
        body: { exported: true },
        durationMs: 100
      };

      await logger.logRequest(request);
      await logger.logResponse(response, 'req-export-test');

      // Test JSON export
      const jsonExport = await logger.exportLogs('json');
      expect(jsonExport).toContain('req-export-test');
      expect(jsonExport).toContain('/api/export');

      // Test JSONL export
      const jsonlExport = await logger.exportLogs('jsonl');
      expect(jsonlExport).toContain('req-export-test');
      expect(jsonlExport.split('\n').length).toBeGreaterThan(0);

      // Test CSV export
      const csvExport = await logger.exportLogs('csv');
      expect(csvExport).toContain('req-export-test');
      expect(csvExport).toContain('GET');
      expect(csvExport).toContain('/api/export');
    });

    it('should provide comprehensive log statistics', async () => {
      // Create mixed success/failure logs
      for (let i = 0; i < 5; i++) {
        const request: LoggedRequest = {
          id: `req-stats-${i}`,
          timestamp: Date.now() + i,
          route: '/api/stats',
          method: 'GET',
          url: 'http://localhost:3000/api/stats',
          headers: {},
          environment: 'test'
        };

        const response: LoggedResponse = {
          requestId: `req-stats-${i}`,
          timestamp: Date.now() + i + 100,
          status: i < 3 ? 200 : 500,
          headers: {},
          body: i < 3 ? { success: true } : { error: 'Failed' },
          durationMs: 100 + i * 10,
          error: i < 3 ? undefined : 'Failed'
        };

        await logger.logRequest(request);
        await logger.logResponse(response, `req-stats-${i}`);
      }

      const stats = await logger.getLogStatistics();
      
      expect(stats.totalRequests).toBe(5);
      expect(stats.successfulRequests).toBe(3);
      expect(stats.failedRequests).toBe(2);
      expect(stats.averageResponseTime).toBeGreaterThan(0);
      expect(stats.topRoutes.length).toBeGreaterThan(0);
      expect(stats.topErrors.length).toBeGreaterThan(0);
    });
  });

  describe('Log Cleanup and Retention', () => {
    it('should clean up old log files based on retention policy', async () => {
      // Create logs with old timestamps
      const oldTime = new Date('2024-01-01T00:00:00Z').getTime();
      
      const request: LoggedRequest = {
        id: 'req-old-test',
        timestamp: oldTime,
        route: '/api/old',
        method: 'GET',
        url: 'http://localhost:3000/api/old',
        headers: {},
        environment: 'test'
      };

      await logger.logRequest(request);

      // Force cleanup with short retention
      await logger.cleanupOldLogs(1); // 1 day retention

      // Check that old logs are cleaned up
      const logFiles = await logger['getLogFiles']();
      const oldLogExists = logFiles.some(file => file.includes('2024-01-01'));
      expect(oldLogExists).toBe(false);
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle malformed log entries gracefully', async () => {
      // Create a log file with malformed entries
      const today = new Date().toISOString().split('T')[0];
      const logDir = path.join(testLogDir, today);
      await fs.mkdir(logDir, { recursive: true });

      const malformedLogFile = path.join(logDir, 'requests.jsonl');
      const malformedContent = '{"invalid": "json"}\n{"also": "invalid"\n{"valid": "json"}\n';
      await fs.writeFile(malformedLogFile, malformedContent);

      // Should not throw error when reading malformed logs
      const logs = await logger.queryLogs({});
      expect(Array.isArray(logs)).toBe(true);
    });

    it('should handle missing log directories gracefully', async () => {
      const nonExistentLogger = new DetailedRequestLogger('/non/existent/path');
      
      // Should not throw error when trying to query non-existent logs
      const logs = await nonExistentLogger.queryLogs({});
      expect(logs).toEqual([]);
    });
  });
});
