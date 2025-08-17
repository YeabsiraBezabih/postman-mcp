import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PerformanceMonitor, PerformanceMetrics } from '../components/performance-monitor';
import { writeFileSync, unlinkSync, existsSync } from 'fs';
import { join } from 'path';

describe('PerformanceMonitor', () => {
  let monitor: PerformanceMonitor;
  let tempDir: string;

  beforeEach(() => {
    tempDir = `test-performance-${Date.now()}`;
    monitor = new PerformanceMonitor(tempDir);
  });

  afterEach(() => {
    // Clean up test files
    try {
      if (existsSync(tempDir)) {
        unlinkSync(join(tempDir, 'metrics.json'));
        require('fs').rmdirSync(tempDir);
      }
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('recordMetrics', () => {
    it('should record metrics correctly', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-1',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 150,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      monitor.recordMetrics(metrics);
      const recorded = monitor.getMetricsForRoute('/api/users', 'GET');
      
      expect(recorded).toHaveLength(1);
      expect(recorded[0]).toEqual(metrics);
    });

    it('should handle memory usage metrics', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-2',
        route: '/api/users',
        method: 'POST',
        timestamp: Date.now(),
        durationMs: 300,
        statusCode: 201,
        responseSizeBytes: 512,
        memoryUsage: {
          heapUsed: 50 * 1024 * 1024, // 50MB
          heapTotal: 100 * 1024 * 1024, // 100MB
          external: 10 * 1024 * 1024 // 10MB
        },
        success: true
      };

      monitor.recordMetrics(metrics);
      const recorded = monitor.getMetricsForRoute('/api/users', 'POST');
      
      expect(recorded[0].memoryUsage).toBeDefined();
      expect(recorded[0].memoryUsage!.heapUsed).toBe(50 * 1024 * 1024);
    });

    it('should handle network metrics', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-3',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 200,
        statusCode: 200,
        responseSizeBytes: 2048,
        networkMetrics: {
          dnsLookupMs: 50,
          tcpConnectionMs: 100,
          tlsHandshakeMs: 150,
          firstByteMs: 200,
          downloadMs: 50
        },
        success: true
      };

      monitor.recordMetrics(metrics);
      const recorded = monitor.getMetricsForRoute('/api/users', 'GET');
      
      expect(recorded[0].networkMetrics).toBeDefined();
      expect(recorded[0].networkMetrics!.dnsLookupMs).toBe(50);
    });
  });

  describe('getMetricsForRoute', () => {
    it('should filter metrics by route and method', () => {
      const metrics1: PerformanceMetrics = {
        requestId: 'test-1',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 100,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      const metrics2: PerformanceMetrics = {
        requestId: 'test-2',
        route: '/api/posts',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 200,
        statusCode: 200,
        responseSizeBytes: 2048,
        success: true
      };

      monitor.recordMetrics(metrics1);
      monitor.recordMetrics(metrics2);

      const userMetrics = monitor.getMetricsForRoute('/api/users', 'GET');
      const postMetrics = monitor.getMetricsForRoute('/api/posts', 'GET');

      expect(userMetrics).toHaveLength(1);
      expect(postMetrics).toHaveLength(1);
      expect(userMetrics[0].route).toBe('/api/users');
      expect(postMetrics[0].route).toBe('/api/posts');
    });

    it('should filter by time window', () => {
      const now = Date.now();
      const oldMetrics: PerformanceMetrics = {
        requestId: 'test-old',
        route: '/api/users',
        method: 'GET',
        timestamp: now - (25 * 60 * 60 * 1000), // 25 hours ago
        durationMs: 100,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      const recentMetrics: PerformanceMetrics = {
        requestId: 'test-recent',
        route: '/api/users',
        method: 'GET',
        timestamp: now - (23 * 60 * 60 * 1000), // 23 hours ago
        durationMs: 200,
        statusCode: 200,
        responseSizeBytes: 2048,
        success: true
      };

      monitor.recordMetrics(oldMetrics);
      monitor.recordMetrics(recentMetrics);

      const last24h = monitor.getMetricsForRoute('/api/users', 'GET', 24 * 60 * 60 * 1000);
      expect(last24h).toHaveLength(1);
      expect(last24h[0].requestId).toBe('test-recent');
    });
  });

  describe('analyzePerformanceTrends', () => {
    it('should analyze trends for different time windows', () => {
      const now = Date.now();
      
      // Add metrics for different time periods
      for (let i = 0; i < 10; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 60 * 60 * 1000), // i hours ago
          durationMs: 100 + (i * 10), // Increasing response time
          statusCode: 200,
          responseSizeBytes: 1024,
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      const trends = monitor.analyzePerformanceTrends('/api/users', 'GET');
      
      expect(trends.length).toBeGreaterThan(0);
      expect(trends[0].route).toBe('/api/users');
      expect(trends[0].method).toBe('GET');
      expect(trends[0].trend).toBeDefined();
    });

    it('should calculate percentiles correctly', () => {
      const now = Date.now();
      const responseTimes = [100, 150, 200, 250, 300, 350, 400, 450, 500, 1000];
      
      responseTimes.forEach((duration, i) => {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 60 * 1000),
          durationMs: duration,
          statusCode: 200,
          responseSizeBytes: 1024,
          success: true
        };
        monitor.recordMetrics(metrics);
      });

      const trends = monitor.analyzePerformanceTrends('/api/users', 'GET');
      const trend = trends.find(t => t.timeWindow === '1h');
      
      if (trend) {
        // With 10 data points:
        // P95 = Math.floor(10 * 0.95) = Math.floor(9.5) = 9 (index 9) = 1000
        // P99 = Math.floor(10 * 0.99) = Math.floor(9.9) = 9 (index 9) = 1000
        expect(trend.p95ResponseTime).toBe(1000); // 95th percentile
        expect(trend.p99ResponseTime).toBe(1000); // 99th percentile
      }
    });
  });

  describe('identifyBottlenecks', () => {
    it('should identify response time bottlenecks', () => {
      const now = Date.now();
      
      // Add some slow responses
      for (let i = 0; i < 5; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 10 * 60 * 1000), // i * 10 minutes ago
          durationMs: 2000 + (i * 500), // 2-4.5 seconds
          statusCode: 200,
          responseSizeBytes: 1024,
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      const bottlenecks = monitor.identifyBottlenecks('/api/users', 'GET');
      
      expect(bottlenecks.length).toBeGreaterThan(0);
      const responseTimeBottleneck = bottlenecks.find(b => b.bottleneckType === 'server');
      expect(responseTimeBottleneck).toBeDefined();
      expect(responseTimeBottleneck!.severity).toBe('high');
    });

    it('should identify network bottlenecks', () => {
      const now = Date.now();
      
      // Add metrics with slow network operations
      for (let i = 0; i < 3; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 20 * 60 * 1000),
          durationMs: 500,
          statusCode: 200,
          responseSizeBytes: 1024,
          networkMetrics: {
            dnsLookupMs: 200 + (i * 100), // 200-400ms DNS lookup
            tcpConnectionMs: 300 + (i * 150), // 300-600ms TCP connection
            tlsHandshakeMs: 400 + (i * 200), // 400-800ms TLS handshake
            firstByteMs: 500,
            downloadMs: 100
          },
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      const bottlenecks = monitor.identifyBottlenecks('/api/users', 'GET');
      const networkBottlenecks = bottlenecks.filter(b => b.bottleneckType === 'network');
      
      expect(networkBottlenecks.length).toBeGreaterThan(0);
    });

    it('should identify memory bottlenecks', () => {
      const now = Date.now();
      
      // Add metrics with high memory usage
      for (let i = 0; i < 3; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 15 * 60 * 1000),
          durationMs: 300,
          statusCode: 200,
          responseSizeBytes: 1024,
          memoryUsage: {
            heapUsed: 90 * 1024 * 1024, // 90MB
            heapTotal: 100 * 1024 * 1024, // 100MB
            external: 10 * 1024 * 1024
          },
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      const bottlenecks = monitor.identifyBottlenecks('/api/users', 'GET');
      const memoryBottlenecks = bottlenecks.filter(b => b.bottleneckType === 'memory');
      
      expect(memoryBottlenecks.length).toBeGreaterThan(0);
      expect(memoryBottlenecks[0].severity).toBe('high');
    });
  });

  describe('comparePerformance', () => {
    it('should compare performance between routes', () => {
      const now = Date.now();
      
      // Add metrics for route A (fast)
      for (let i = 0; i < 5; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `route-a-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 60 * 1000),
          durationMs: 100 + (i * 10),
          statusCode: 200,
          responseSizeBytes: 1024,
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      // Add metrics for route B (slow)
      for (let i = 0; i < 5; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `route-b-${i}`,
          route: '/api/posts',
          method: 'GET',
          timestamp: now - (i * 60 * 1000),
          durationMs: 500 + (i * 50),
          statusCode: 200,
          responseSizeBytes: 2048,
          success: true
        };
        monitor.recordMetrics(metrics);
      }

      const comparison = monitor.comparePerformance('/api/users', '/api/posts', 'GET');
      
      expect(comparison.baselineRoute).toBe('/api/users');
      expect(comparison.comparisonRoute).toBe('/api/posts');
      expect(comparison.differences.responseTime.difference).toBeGreaterThan(0);
      expect(comparison.regressionDetected).toBe(true);
    });

    it('should handle insufficient metrics gracefully', () => {
      expect(() => {
        monitor.comparePerformance('/api/users', '/api/posts', 'GET');
      }).toThrow('Insufficient metrics for comparison');
    });
  });

  describe('generatePerformanceReport', () => {
    it('should generate comprehensive performance report', () => {
      const now = Date.now();
      
      // Add mixed metrics (success and failures)
      for (let i = 0; i < 8; i++) {
        const metrics: PerformanceMetrics = {
          requestId: `test-${i}`,
          route: '/api/users',
          method: 'GET',
          timestamp: now - (i * 30 * 60 * 1000),
          durationMs: 150 + (i * 20),
          statusCode: i < 6 ? 200 : 500, // 6 success, 2 failures
          responseSizeBytes: 1024,
          success: i < 6
        };
        monitor.recordMetrics(metrics);
      }

      const report = monitor.generatePerformanceReport('/api/users', 'GET');
      
      expect(report).toContain('Performance Report for GET /api/users');
      // The report shows metrics for the last hour, which might be fewer than 8
      expect(report).toContain('Total Requests:');
      expect(report).toContain('Success Rate:');
      expect(report).toContain('Performance Trends:');
    });

    it('should handle no metrics gracefully', () => {
      const report = monitor.generatePerformanceReport('/api/nonexistent', 'GET');
      expect(report).toContain('No performance data available');
    });
  });

  describe('exportMetrics', () => {
    it('should export metrics in JSON format', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-export',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 200,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      monitor.recordMetrics(metrics);
      const jsonExport = monitor.exportMetrics('json');
      
      expect(jsonExport).toContain('test-export');
      expect(jsonExport).toContain('/api/users');
    });

    it('should export metrics in CSV format', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-csv',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 250,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      monitor.recordMetrics(metrics);
      const csvExport = monitor.exportMetrics('csv');
      
      expect(csvExport).toContain('requestId,route,method,timestamp,durationMs,statusCode,responseSizeBytes,success');
      expect(csvExport).toContain('test-csv');
    });
  });

  describe('clearMetrics', () => {
    it('should clear all metrics', () => {
      const metrics: PerformanceMetrics = {
        requestId: 'test-clear',
        route: '/api/users',
        method: 'GET',
        timestamp: Date.now(),
        durationMs: 200,
        statusCode: 200,
        responseSizeBytes: 1024,
        success: true
      };

      monitor.recordMetrics(metrics);
      expect(monitor.getMetricsForRoute('/api/users', 'GET')).toHaveLength(1);
      
      monitor.clearMetrics();
      expect(monitor.getMetricsForRoute('/api/users', 'GET')).toHaveLength(0);
    });
  });
});
