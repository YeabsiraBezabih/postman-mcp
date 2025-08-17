import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

export interface PerformanceMetrics {
  requestId: string;
  route: string;
  method: string;
  timestamp: number;
  durationMs: number;
  statusCode: number;
  responseSizeBytes: number;
  memoryUsage?: {
    heapUsed: number;
    heapTotal: number;
    external: number;
  };
  cpuUsage?: {
    user: number;
    system: number;
  };
  networkMetrics?: {
    dnsLookupMs: number;
    tcpConnectionMs: number;
    tlsHandshakeMs: number;
    firstByteMs: number;
    downloadMs: number;
  };
  success: boolean;
  error?: string;
}

export interface PerformanceTrend {
  route: string;
  method: string;
  timeWindow: '1h' | '6h' | '24h' | '7d';
  averageResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  successRate: number;
  requestCount: number;
  trend: 'improving' | 'stable' | 'degrading';
}

export interface BottleneckAnalysis {
  route: string;
  method: string;
  bottleneckType: 'network' | 'server' | 'database' | 'memory' | 'cpu';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  recommendations: string[];
  confidence: number;
  evidence: {
    metric: string;
    value: number;
    threshold: number;
  }[];
}

export interface PerformanceComparison {
  baselineRoute: string;
  comparisonRoute: string;
  baselineMetrics: PerformanceMetrics[];
  comparisonMetrics: PerformanceMetrics[];
  differences: {
    responseTime: {
      baseline: number;
      comparison: number;
      difference: number;
      percentageChange: number;
    };
    successRate: {
      baseline: number;
      comparison: number;
      difference: number;
    };
    throughput: {
      baseline: number;
      comparison: number;
      difference: number;
    };
  };
  regressionDetected: boolean;
  regressionDetails?: string;
}

export class PerformanceMonitor {
  private metrics: PerformanceMetrics[] = [];
  private readonly metricsDir: string;
  private readonly maxMetricsInMemory = 10000;

  constructor(metricsDir: string = 'postman-mcp/performance') {
    this.metricsDir = metricsDir;
    this.ensureMetricsDirectory();
    this.loadHistoricalMetrics();
  }

  private ensureMetricsDirectory(): void {
    if (!existsSync(this.metricsDir)) {
      mkdirSync(this.metricsDir, { recursive: true });
    }
  }

  private loadHistoricalMetrics(): void {
    try {
      const metricsFile = join(this.metricsDir, 'metrics.json');
      if (existsSync(metricsFile)) {
        const data = readFileSync(metricsFile, 'utf-8');
        this.metrics = JSON.parse(data);
      }
    } catch (error) {
      console.warn('Failed to load historical metrics:', error);
    }
  }

  private saveMetrics(): void {
    try {
      const metricsFile = join(this.metricsDir, 'metrics.json');
      writeFileSync(metricsFile, JSON.stringify(this.metrics, null, 2));
    } catch (error) {
      console.error('Failed to save metrics:', error);
    }
  }

  recordMetrics(metrics: PerformanceMetrics): void {
    this.metrics.push(metrics);
    
    // Keep only recent metrics in memory
    if (this.metrics.length > this.maxMetricsInMemory) {
      this.metrics = this.metrics.slice(-this.maxMetricsInMemory);
    }
    
    // Save to disk periodically
    if (this.metrics.length % 100 === 0) {
      this.saveMetrics();
    }
  }

  getMetricsForRoute(route: string, method: string, timeWindow: number = 24 * 60 * 60 * 1000): PerformanceMetrics[] {
    const cutoff = Date.now() - timeWindow;
    return this.metrics.filter(m => 
      m.route === route && 
      m.method === method && 
      m.timestamp >= cutoff
    );
  }

  analyzePerformanceTrends(route: string, method: string): PerformanceTrend[] {
    const trends: PerformanceTrend[] = [];
    const timeWindows: { window: '1h' | '6h' | '24h' | '7d'; ms: number }[] = [
      { window: '1h', ms: 60 * 60 * 1000 },
      { window: '6h', ms: 6 * 60 * 60 * 1000 },
      { window: '24h', ms: 24 * 60 * 60 * 1000 },
      { window: '7d', ms: 7 * 24 * 60 * 60 * 1000 }
    ];

    for (const { window, ms } of timeWindows) {
      const metrics = this.getMetricsForRoute(route, method, ms);
      if (metrics.length === 0) continue;

      const responseTimes = metrics.map(m => m.durationMs).sort((a, b) => a - b);
      const successCount = metrics.filter(m => m.success).length;
      
      const averageResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const p95ResponseTime = responseTimes[Math.floor(responseTimes.length * 0.95)];
      const p99ResponseTime = responseTimes[Math.floor(responseTimes.length * 0.99)];
      const successRate = successCount / metrics.length;

      // Determine trend by comparing with previous window
      let trend: 'improving' | 'stable' | 'degrading' = 'stable';
      if (window !== '1h') {
        const previousWindow = timeWindows.find(tw => tw.ms < ms);
        if (previousWindow) {
          const previousMetrics = this.getMetricsForRoute(route, method, previousWindow.ms);
          if (previousMetrics.length > 0) {
            const previousAvg = previousMetrics.reduce((a, b) => a + b.durationMs, 0) / previousMetrics.length;
            if (averageResponseTime < previousAvg * 0.9) trend = 'improving';
            else if (averageResponseTime > previousAvg * 1.1) trend = 'degrading';
          }
        }
      }

      trends.push({
        route,
        method,
        timeWindow: window,
        averageResponseTime,
        p95ResponseTime,
        p99ResponseTime,
        successRate,
        requestCount: metrics.length,
        trend
      });
    }

    return trends;
  }

  identifyBottlenecks(route: string, method: string): BottleneckAnalysis[] {
    const metrics = this.getMetricsForRoute(route, method, 60 * 60 * 1000); // Last hour
    if (metrics.length === 0) return [];

    const bottlenecks: BottleneckAnalysis[] = [];
    
    // Analyze response time bottlenecks
    const responseTimes = metrics.map(m => m.durationMs);
    // const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
    const p95ResponseTime = responseTimes.sort((a, b) => a - b)[Math.floor(responseTimes.length * 0.95)];
    
    if (p95ResponseTime > 1000) { // > 1 second
      bottlenecks.push({
        route,
        method,
        bottleneckType: 'server',
        severity: p95ResponseTime > 5000 ? 'critical' : p95ResponseTime > 2000 ? 'high' : 'medium',
        description: `High response time detected: P95 is ${p95ResponseTime}ms`,
        recommendations: [
          'Check server resource utilization',
          'Review database query performance',
          'Consider implementing caching',
          'Analyze server-side processing logic'
        ],
        confidence: 0.8,
        evidence: [{
          metric: 'P95 Response Time',
          value: p95ResponseTime,
          threshold: 1000
        }]
      });
    }

    // Analyze network bottlenecks
    const networkMetrics = metrics.filter(m => m.networkMetrics).map(m => m.networkMetrics!);
    if (networkMetrics.length > 0) {
      const avgDnsLookup = networkMetrics.reduce((a, b) => a + b.dnsLookupMs, 0) / networkMetrics.length;
      const avgTcpConnection = networkMetrics.reduce((a, b) => a + b.tcpConnectionMs, 0) / networkMetrics.length;
      // const avgTlsHandshake = networkMetrics.reduce((a, b) => a + b.tlsHandshakeMs, 0) / networkMetrics.length;

      if (avgDnsLookup > 100) {
        bottlenecks.push({
          route,
          method,
          bottleneckType: 'network',
          severity: avgDnsLookup > 500 ? 'high' : 'medium',
          description: `Slow DNS lookup: average ${avgDnsLookup}ms`,
          recommendations: [
            'Check DNS server configuration',
            'Consider using DNS caching',
            'Verify network connectivity'
          ],
          confidence: 0.7,
          evidence: [{
            metric: 'Average DNS Lookup',
            value: avgDnsLookup,
            threshold: 100
          }]
        });
      }

      if (avgTcpConnection > 200) {
        bottlenecks.push({
          route,
          method,
          bottleneckType: 'network',
          severity: avgTcpConnection > 1000 ? 'high' : 'medium',
          description: `Slow TCP connection: average ${avgTcpConnection}ms`,
          recommendations: [
            'Check network latency',
            'Verify server availability',
            'Consider connection pooling'
          ],
          confidence: 0.7,
          evidence: [{
            metric: 'Average TCP Connection',
            value: avgTcpConnection,
            threshold: 200
          }]
        });
      }
    }

    // Analyze memory bottlenecks
    const memoryMetrics = metrics.filter(m => m.memoryUsage).map(m => m.memoryUsage!);
    if (memoryMetrics.length > 0) {
      const avgHeapUsed = memoryMetrics.reduce((a, b) => a + b.heapUsed, 0) / memoryMetrics.length;
      const avgHeapTotal = memoryMetrics.reduce((a, b) => a + b.heapTotal, 0) / memoryMetrics.length;
      const memoryUtilization = avgHeapUsed / avgHeapTotal;

      if (memoryUtilization > 0.8) {
        bottlenecks.push({
          route,
          method,
          bottleneckType: 'memory',
          severity: memoryUtilization > 0.95 ? 'critical' : 'high',
          description: `High memory utilization: ${(memoryUtilization * 100).toFixed(1)}%`,
          recommendations: [
            'Check for memory leaks',
            'Review memory allocation patterns',
            'Consider increasing memory limits',
            'Implement memory monitoring'
          ],
          confidence: 0.9,
          evidence: [{
            metric: 'Memory Utilization',
            value: memoryUtilization,
            threshold: 0.8
          }]
        });
      }
    }

    return bottlenecks;
  }

  comparePerformance(baselineRoute: string, comparisonRoute: string, method: string): PerformanceComparison {
    const baselineMetrics = this.getMetricsForRoute(baselineRoute, method, 24 * 60 * 60 * 1000); // Last 24h
    const comparisonMetrics = this.getMetricsForRoute(comparisonRoute, method, 24 * 60 * 60 * 1000);

    if (baselineMetrics.length === 0 || comparisonMetrics.length === 0) {
      throw new Error('Insufficient metrics for comparison');
    }

    const baselineAvgTime = baselineMetrics.reduce((a, b) => a + b.durationMs, 0) / baselineMetrics.length;
    const comparisonAvgTime = comparisonMetrics.reduce((a, b) => a + b.durationMs, 0) / comparisonMetrics.length;
    const baselineSuccessRate = baselineMetrics.filter(m => m.success).length / baselineMetrics.length;
    const comparisonSuccessRate = comparisonMetrics.filter(m => m.success).length / comparisonMetrics.length;
    const baselineThroughput = baselineMetrics.length / 24; // requests per hour
    const comparisonThroughput = comparisonMetrics.length / 24;

    const responseTimeDiff = comparisonAvgTime - baselineAvgTime;
    const responseTimePercentageChange = (responseTimeDiff / baselineAvgTime) * 100;
    const successRateDiff = comparisonSuccessRate - baselineSuccessRate;
    const throughputDiff = comparisonThroughput - baselineThroughput;

    const regressionDetected = responseTimeDiff > 0 || successRateDiff < 0;
    const regressionDetails = regressionDetected ? 
      `Performance regression detected: Response time increased by ${responseTimePercentageChange.toFixed(1)}%, success rate changed by ${(successRateDiff * 100).toFixed(1)}%` : 
      undefined;

    return {
      baselineRoute,
      comparisonRoute,
      baselineMetrics,
      comparisonMetrics,
      differences: {
        responseTime: {
          baseline: baselineAvgTime,
          comparison: comparisonAvgTime,
          difference: responseTimeDiff,
          percentageChange: responseTimePercentageChange
        },
        successRate: {
          baseline: baselineSuccessRate,
          comparison: comparisonSuccessRate,
          difference: successRateDiff
        },
        throughput: {
          baseline: baselineThroughput,
          comparison: comparisonThroughput,
          difference: throughputDiff
        }
      },
      regressionDetected,
      regressionDetails
    };
  }

  generatePerformanceReport(route: string, method: string): string {
    const trends = this.analyzePerformanceTrends(route, method);
    const bottlenecks = this.identifyBottlenecks(route, method);
    const recentMetrics = this.getMetricsForRoute(route, method, 60 * 60 * 1000); // Last hour

    if (recentMetrics.length === 0) {
      return `No performance data available for ${method} ${route}`;
    }

    const avgResponseTime = recentMetrics.reduce((a, b) => a + b.durationMs, 0) / recentMetrics.length;
    const successRate = recentMetrics.filter(m => m.success).length / recentMetrics.length;
    const requestCount = recentMetrics.length;

    let report = `Performance Report for ${method} ${route}\n`;
    report += `=====================================\n\n`;
    report += `Recent Activity (Last Hour):\n`;
    report += `- Total Requests: ${requestCount}\n`;
    report += `- Average Response Time: ${avgResponseTime.toFixed(2)}ms\n`;
    report += `- Success Rate: ${(successRate * 100).toFixed(1)}%\n\n`;

    if (trends.length > 0) {
      report += `Performance Trends:\n`;
      trends.forEach(trend => {
        report += `- ${trend.timeWindow}: Avg ${trend.averageResponseTime.toFixed(2)}ms, P95 ${trend.p95ResponseTime.toFixed(2)}ms, ${(trend.successRate * 100).toFixed(1)}% success (${trend.trend})\n`;
      });
      report += `\n`;
    }

    if (bottlenecks.length > 0) {
      report += `Identified Bottlenecks:\n`;
      bottlenecks.forEach(bottleneck => {
        report += `- ${bottleneck.bottleneckType.toUpperCase()} (${bottleneck.severity}): ${bottleneck.description}\n`;
        report += `  Recommendations:\n`;
        bottleneck.recommendations.forEach(rec => {
          report += `    • ${rec}\n`;
        });
        report += `\n`;
      });
    } else {
      report += `No significant bottlenecks detected.\n`;
    }

    return report;
  }

  exportMetrics(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      const headers = ['requestId', 'route', 'method', 'timestamp', 'durationMs', 'statusCode', 'responseSizeBytes', 'success'];
      const csvRows = [headers.join(',')];
      
      this.metrics.forEach(metric => {
        const row = [
          metric.requestId,
          metric.route,
          metric.method,
          metric.timestamp,
          metric.durationMs,
          metric.statusCode,
          metric.responseSizeBytes,
          metric.success
        ].map(field => `"${field}"`).join(',');
        csvRows.push(row);
      });
      
      return csvRows.join('\n');
    } else {
      return JSON.stringify(this.metrics, null, 2);
    }
  }

  clearMetrics(): void {
    this.metrics = [];
    this.saveMetrics();
  }
}
