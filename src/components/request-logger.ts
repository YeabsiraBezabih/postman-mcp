// Request Logger implementation with daily log rotation and structured logging

import { promises as fs } from 'fs';
import path from 'path';
import { 
  LoggedRequest, 
  LoggedResponse, 
  LogEntry, 
  LogFilter, 
  PatternAnalysis, 
  SuccessPattern, 
  FailurePattern,
  RequestLogEntry,
  PerformanceTrend,
  LogErrorPattern
} from '../types/logging.js';
import { RequestLogger } from '../interfaces/request-logger.js';

export class DetailedRequestLogger implements RequestLogger {
  private readonly logDirectory: string;
  private readonly maxRetentionDays: number;
  private readonly performanceThresholds: {
    slowResponseMs: number;
    memoryThresholdMB: number;
    errorRateThreshold: number;
  };

  constructor(logDirectory = 'postman-mcp/logs', maxRetentionDays = 30) {
    this.logDirectory = logDirectory;
    this.maxRetentionDays = maxRetentionDays;
    this.performanceThresholds = {
      slowResponseMs: 1000, // 1 second
      memoryThresholdMB: 100,
      errorRateThreshold: 0.1 // 10%
    };
  }

  /**
   * Initialize the logger by creating necessary directories
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.logDirectory, { recursive: true });
  }

  /**
   * Log a request and return the log ID
   */
  async logRequest(request: LoggedRequest): Promise<string> {
    await this.initialize();
    
    const logEntry: Partial<RequestLogEntry> = {
      timestamp: new Date(request.timestamp).toISOString(),
      id: request.id,
      route: request.route,
      method: request.method,
      url: request.url,
      request: {
        headers: this.sanitizeHeaders(request.headers),
        body: request.body
      },
      environment: request.environment,
      authProfile: request.authProfile,
      success: false // Will be updated when response is logged
    };

    await this.writeLogEntry(logEntry, 'requests');
    return request.id;
  }

  /**
   * Log a response associated with a request
   */
  async logResponse(response: LoggedResponse, requestId: string): Promise<void> {
    const logEntry: Partial<RequestLogEntry> = {
      timestamp: new Date(response.timestamp).toISOString(),
      id: requestId,   
      response: {
        status: response.status,
        headers: this.sanitizeHeaders(response.headers),
        body: response.body,
        durationMs: response.durationMs
      },
      success: response.status >= 200 && response.status < 400,
      error: response.error
    };

    await this.writeLogEntry(logEntry, 'responses');
    
    // Check for performance issues and log warnings
    await this.checkPerformanceIssues(response, requestId);
  }

  /**
   * Query logs with filters
   */
  async queryLogs(filters: LogFilter): Promise<LogEntry[]> {
    const logFiles = await this.getLogFiles();
    const entries: LogEntry[] = [];

    // Group log files by date directory
    const dateGroups = new Map<string, string[]>();
    for (const logFile of logFiles) {
      const dateDir = path.dirname(logFile);
      const date = path.basename(dateDir);
      if (!dateGroups.has(date)) {
        dateGroups.set(date, []);
      }
      dateGroups.get(date)!.push(logFile);
    }

    // Process each date group to correlate requests and responses
    for (const [date, files] of dateGroups) {
      const dateEntries = await this.readDateLogs(date, files);
      const filteredEntries = dateEntries.filter(entry => this.matchesFilter(entry, filters));
      entries.push(...filteredEntries);
    }

    return entries.sort((a, b) => b.request.timestamp - a.request.timestamp);
  }

  /**
   * Analyze patterns for a specific route
   */
  async analyzePatterns(route: string): Promise<PatternAnalysis> {
    const logs = await this.queryLogs({ route });
    
    if (logs.length === 0) {
      return {
        successRate: 0,
        averageResponseTime: 0,
        commonErrors: [],
        performanceTrends: []
      };
    }

    const successfulLogs = logs.filter(log => log.success);
    const successRate = successfulLogs.length / logs.length;
    
    const responseTimes = logs
      .filter(log => log.response)
      .map(log => log.response!.durationMs);
    const averageResponseTime = responseTimes.length > 0 
      ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length 
      : 0;

    const commonErrors = this.analyzeErrors(logs);
    const performanceTrends = this.analyzePerformanceTrends(logs);

    return {
      successRate,
      averageResponseTime,
      commonErrors,
      performanceTrends
    };
  }

  /**
   * Get successful request patterns for a route
   */
  async getSuccessPatterns(route: string): Promise<SuccessPattern[]> {
    const logs = await this.queryLogs({ route, success: true });
    const patterns = new Map<string, SuccessPattern>();

    for (const log of logs) {
      if (!log.response) continue;

      // Group by method and route combination
      const key = `${log.request.method}-${log.request.route}`;
      const existing = patterns.get(key);

      if (existing) {
        existing.frequency++;
        // Update response pattern if this response is different
        if (existing.responsePattern !== this.extractResponsePattern(log.response.body)) {
          existing.responsePattern = this.extractResponsePattern(log.response.body);
        }
      } else {
        patterns.set(key, {
          route: log.request.route,
          method: log.request.method,
          successfulRequestData: log.request.body,
          responsePattern: this.extractResponsePattern(log.response.body),
          frequency: 1
        });
      }
    }

    return Array.from(patterns.values())
      .sort((a, b) => b.frequency - a.frequency);
  }

  /**
   * Get failure patterns for a route
   */
  async getFailurePatterns(route: string): Promise<FailurePattern[]> {
    const logs = await this.queryLogs({ route, success: false });
    const patterns = new Map<string, FailurePattern>();

    for (const log of logs) {
      const failureReason = log.error || `HTTP ${log.response?.status || 'Unknown'}`;
      const key = `${log.request.method}-${log.request.route}-${failureReason}`;
      const existing = patterns.get(key);

      if (existing) {
        existing.frequency++;
      } else {
        patterns.set(key, {
          route: log.request.route,
          method: log.request.method,
          failureReason,
          commonRequestData: log.request.body,
          frequency: 1
        });
      }
    }

    return Array.from(patterns.values())
      .sort((a, b) => b.frequency - a.frequency);
  }

  /**
   * Create daily log files with rotation
   */
  async rotateLogs(): Promise<void> {
    await this.initialize();
    // Log rotation is handled automatically by using date-based file names
    // This method can be used to trigger manual rotation if needed
    await this.cleanupOldLogs(this.maxRetentionDays);
  }

  /**
   * Clean up old log files
   */
  async cleanupOldLogs(retentionDays: number): Promise<void> {
    try {
      const files = await fs.readdir(this.logDirectory);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      for (const file of files) {
        if (file.match(/^\d{4}-\d{2}-\d{2}$/)) {
          const fileDate = new Date(file);
          if (fileDate < cutoffDate) {
            const filePath = path.join(this.logDirectory, file);
            await fs.rm(filePath, { recursive: true, force: true });
          }
        }
      }
    } catch (error) {
      console.error('Error cleaning up old logs:', error);
    }
  }

  /**
   * Export logs in various formats
   */
  async exportLogs(format: 'json' | 'csv' | 'jsonl', filters?: LogFilter): Promise<string> {
    const logs = await this.queryLogs(filters || {});

    switch (format) {
      case 'json':
        return JSON.stringify(logs, null, 2);
      case 'jsonl':
        return logs.map(log => JSON.stringify(log)).join('\n');
      case 'csv':
        return this.convertToCsv(logs);
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }

  /**
   * Get log statistics
   */
  async getLogStatistics(dateFrom?: Date, dateTo?: Date): Promise<{
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    topRoutes: Array<{ route: string; count: number }>;
    topErrors: Array<{ error: string; count: number }>;
  }> {
    const filters: LogFilter = {};
    if (dateFrom) filters.dateFrom = dateFrom;
    if (dateTo) filters.dateTo = dateTo;

    const logs = await this.queryLogs(filters);
    const successfulLogs = logs.filter(log => log.success);
    const failedLogs = logs.filter(log => !log.success);

    const responseTimes = logs
      .filter(log => log.response)
      .map(log => log.response!.durationMs);
    const averageResponseTime = responseTimes.length > 0
      ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length
      : 0;

    // Calculate top routes
    const routeCounts = new Map<string, number>();
    logs.forEach(log => {
      const route = `${log.request.method} ${log.request.route}`;
      routeCounts.set(route, (routeCounts.get(route) || 0) + 1);
    });
    const topRoutes = Array.from(routeCounts.entries())
      .map(([route, count]) => ({ route, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Calculate top errors
    const errorCounts = new Map<string, number>();
    failedLogs.forEach(log => {
      const error = log.error || `HTTP ${log.response?.status || 'Unknown'}`;
      errorCounts.set(error, (errorCounts.get(error) || 0) + 1);
    });
    const topErrors = Array.from(errorCounts.entries())
      .map(([error, count]) => ({ error, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalRequests: logs.length,
      successfulRequests: successfulLogs.length,
      failedRequests: failedLogs.length,
      averageResponseTime,
      topRoutes,
      topErrors
    };
  }

  /**
   * Enhanced method to identify performance bottlenecks and suggest optimizations
   */
  async identifyPerformanceBottlenecks(route?: string): Promise<{
    slowEndpoints: Array<{ route: string; method: string; avgResponseTime: number; requestCount: number }>;
    highErrorRates: Array<{ route: string; method: string; errorRate: number; totalRequests: number }>;
    memoryIssues: Array<{ route: string; method: string; issue: string; severity: 'low' | 'medium' | 'high' }>;
    suggestions: string[];
  }> {
    const filters: LogFilter = {};
    if (route) filters.route = route;
    
    const logs = await this.queryLogs(filters);
    const routeStats = new Map<string, {
      responseTimes: number[];
      totalRequests: number;
      errors: number;
      methods: Set<string>;
    }>();

    // Aggregate statistics by route-method combination
    for (const log of logs) {
      const routeMethodKey = `${log.request.route}-${log.request.method}`;
      const stats = routeStats.get(routeMethodKey) || {
        responseTimes: [],
        totalRequests: 0,
        errors: 0,
        methods: new Set<string>()
      };

      stats.totalRequests++;
      stats.methods.add(log.request.method);
      if (!log.success) stats.errors++;
      if (log.response) stats.responseTimes.push(log.response.durationMs);

      routeStats.set(routeMethodKey, stats);
    }

    const slowEndpoints: Array<{ route: string; method: string; avgResponseTime: number; requestCount: number }> = [];
    const highErrorRates: Array<{ route: string; method: string; errorRate: number; totalRequests: number }> = [];
    const memoryIssues: Array<{ route: string; method: string; issue: string; severity: 'low' | 'medium' | 'high' }> = [];
    const suggestions: string[] = [];

    for (const [routeMethodKey, stats] of routeStats) {
      const [route, method] = routeMethodKey.split('-', 2);
      const avgResponseTime = stats.responseTimes.length > 0
        ? stats.responseTimes.reduce((sum, time) => sum + time, 0) / stats.responseTimes.length
        : 0;
      
      const errorRate = stats.totalRequests > 0 ? stats.errors / stats.totalRequests : 0;

      // Check for slow endpoints
      if (avgResponseTime > this.performanceThresholds.slowResponseMs) {
        slowEndpoints.push({
          route,
          method,
          avgResponseTime,
          requestCount: stats.totalRequests
        });
      }

      // Check for high error rates
      if (errorRate > this.performanceThresholds.errorRateThreshold) {
        highErrorRates.push({
          route,
          method,
          errorRate,
          totalRequests: stats.totalRequests
        });
      }

      // Check for potential memory issues (high request volume with errors)
      if (stats.totalRequests > 1000 && errorRate > 0.05) {
        const severity: 'low' | 'medium' | 'high' = 
          errorRate > 0.2 ? 'high' : errorRate > 0.1 ? 'medium' : 'low';
        
        memoryIssues.push({
          route,
          method,
          issue: 'High error rate with high request volume - potential memory/resource issues',
          severity
        });
      }
    }

    // Generate suggestions
    if (slowEndpoints.length > 0) {
      suggestions.push('Consider implementing caching for slow endpoints');
      suggestions.push('Review database queries and add indexes where appropriate');
      suggestions.push('Implement request queuing for high-traffic endpoints');
    }

    if (highErrorRates.length > 0) {
      suggestions.push('Review error handling and add retry logic');
      suggestions.push('Implement circuit breaker pattern for failing endpoints');
      suggestions.push('Add monitoring and alerting for error rate thresholds');
    }

    if (memoryIssues.length > 0) {
      suggestions.push('Implement connection pooling for database connections');
      suggestions.push('Add memory usage monitoring and garbage collection optimization');
      suggestions.push('Consider horizontal scaling for high-traffic endpoints');
    }

    return {
      slowEndpoints: slowEndpoints.sort((a, b) => b.avgResponseTime - a.avgResponseTime),
      highErrorRates: highErrorRates.sort((a, b) => b.errorRate - a.errorRate),
      memoryIssues: memoryIssues.sort((a, b) => {
        const severityOrder = { low: 1, medium: 2, high: 3 };
        return severityOrder[b.severity] - severityOrder[a.severity];
      }),
      suggestions
    };
  }

  /**
   * Enhanced method to correlate request patterns with response behaviors
   */
  async correlateRequestResponsePatterns(route: string): Promise<{
    successfulPatterns: Array<{ requestPattern: unknown; responsePattern: unknown; frequency: number }>;
    failurePatterns: Array<{ requestPattern: unknown; failureReason: string; frequency: number }>;
    performanceCorrelations: Array<{ requestSize: number; avgResponseTime: number; correlation: number }>;
  }> {
    const logs = await this.queryLogs({ route });
    
    const successfulPatterns = new Map<string, { requestPattern: unknown; responsePattern: unknown; frequency: number }>();
    const failurePatterns = new Map<string, { requestPattern: unknown; failureReason: string; frequency: number }>();
    const performanceData: Array<{ requestSize: number; responseTime: number }> = [];

    for (const log of logs) {
      const requestPattern = this.extractRequestPattern(log.request);
      const requestKey = JSON.stringify(requestPattern);

      if (log.success && log.response) {
        const responsePattern = this.extractResponsePattern(log.response.body);
        const patternKey = `${requestKey}-${JSON.stringify(responsePattern)}`;
        
        const existing = successfulPatterns.get(patternKey);
        if (existing) {
          existing.frequency++;
        } else {
          successfulPatterns.set(patternKey, {
            requestPattern,
            responsePattern,
            frequency: 1
          });
        }

        // Collect performance data
        const requestSize = this.calculateRequestSize(log.request);
        performanceData.push({
          requestSize,
          responseTime: log.response.durationMs
        });
      } else {
        const failureReason = log.error || `HTTP ${log.response?.status || 'Unknown'}`;
        const patternKey = `${requestKey}-${failureReason}`;
        
        const existing = failurePatterns.get(patternKey);
        if (existing) {
          existing.frequency++;
        } else {
          failurePatterns.set(patternKey, {
            requestPattern,
            failureReason,
            frequency: 1
          });
        }
      }
    }

    // Calculate performance correlations
    const performanceCorrelations = this.calculatePerformanceCorrelations(performanceData);

    return {
      successfulPatterns: Array.from(successfulPatterns.values())
        .sort((a, b) => b.frequency - a.frequency),
      failurePatterns: Array.from(failurePatterns.values())
        .sort((a, b) => b.frequency - a.frequency),
      performanceCorrelations
    };
  }

  // Private helper methods

  private async checkPerformanceIssues(response: LoggedResponse, requestId: string): Promise<void> {
    if (response.durationMs > this.performanceThresholds.slowResponseMs) {
      console.warn(`Performance warning: Request ${requestId} took ${response.durationMs}ms (threshold: ${this.performanceThresholds.slowResponseMs}ms)`);
    }
  }

  private async writeLogEntry(entry: Partial<RequestLogEntry>, type: 'requests' | 'responses'): Promise<void> {
    try {
      // Use the timestamp from the entry if available, otherwise use current date
      let dateStr: string;
      if (entry.timestamp) {
        try {
          const entryDate = new Date(entry.timestamp);
          dateStr = entryDate.toISOString().split('T')[0];
        } catch {
          // Fallback to current date if timestamp parsing fails
          dateStr = new Date().toISOString().split('T')[0];
        }
      } else {
        dateStr = new Date().toISOString().split('T')[0];
      }
      
      const logDir = path.join(this.logDirectory, dateStr);
      
      // Ensure the log directory exists
      try {
        await fs.mkdir(logDir, { recursive: true });
      } catch (mkdirError) {
        // If directory creation fails, try to create the parent directory first
        const parentDir = path.dirname(logDir);
        try {
          await fs.mkdir(parentDir, { recursive: true });
          await fs.mkdir(logDir, { recursive: true });
        } catch (parentError) {
          console.warn(`Failed to create log directory: ${logDir}`, parentError);
          // Continue without logging if directory creation fails
          return;
        }
      }

      const logFile = path.join(logDir, `${type}.jsonl`);
      const logLine = JSON.stringify(entry) + '\n';

      await fs.appendFile(logFile, logLine, 'utf8');
    } catch (error) {
      console.warn(`Failed to write log entry:`, error);
      // Don't throw - logging should not break the main application flow
    }
  }

  private sanitizeHeaders(headers: Record<string, string>): Record<string, string> {
    const sanitized = { ...headers };
    
    // Remove sensitive headers
    const sensitiveHeaders = ['authorization', 'x-api-key', 'cookie', 'set-cookie'];
    sensitiveHeaders.forEach(header => {
      if (sanitized[header]) {
        sanitized[header] = '[REDACTED]';
      }
      if (sanitized[header.toLowerCase()]) {
        sanitized[header.toLowerCase()] = '[REDACTED]';
      }
    });

    return sanitized;
  }

  private async getLogFiles(): Promise<string[]> {
    try {
      const entries = await fs.readdir(this.logDirectory, { withFileTypes: true });
      const logFiles: string[] = [];

      for (const entry of entries) {
        if (entry.isDirectory() && entry.name.match(/^\d{4}-\d{2}-\d{2}$/)) {
          const dayDir = path.join(this.logDirectory, entry.name);
          try {
            const dayFiles = await fs.readdir(dayDir);
            
            for (const file of dayFiles) {
              if (file.endsWith('.jsonl')) {
                logFiles.push(path.join(dayDir, file));
              }
            }
          } catch (error) {
            // Skip directories that can't be read
            console.warn(`Cannot read directory: ${dayDir}`, error);
          }
        }
      }

      return logFiles.sort();
    } catch (error) {
      // If the main log directory doesn't exist, return empty array
      return [];
    }
  }

  /**
   * Read and correlate logs for a specific date
   */
  private async readDateLogs(date: string, files: string[]): Promise<LogEntry[]> {
    const requestMap = new Map<string, Partial<RequestLogEntry>>();
    const responseMap = new Map<string, Partial<RequestLogEntry>>();

    // Read all files for this date
    for (const filePath of files) {
      try {
        const content = await fs.readFile(filePath, 'utf8');
        const lines = content.trim().split('\n').filter(line => line.trim());

        for (const line of lines) {
          try {
            const entry = JSON.parse(line) as Partial<RequestLogEntry>;
            if (entry.id) {
              // Check if this is a request entry (has request data but no response)
              if (entry.request && !entry.response) {
                requestMap.set(entry.id, entry);
              }
              // Check if this is a response entry (has response data)
              if (entry.response) {
                responseMap.set(entry.id, entry);
              }
            }
          } catch (parseError) {
            console.warn('Failed to parse log line:', line, parseError);
          }
        }
      } catch (error) {
        console.error('Error reading log file:', filePath, error);
      }
    }

    // Combine requests and responses
    const entries: LogEntry[] = [];
    for (const [id, requestEntry] of requestMap) {
      const responseEntry = responseMap.get(id);
      
      const logEntry: LogEntry = {
        request: {
          id: requestEntry.id!,
          timestamp: new Date(requestEntry.timestamp!).getTime(),
          route: requestEntry.route!,
          method: requestEntry.method!,
          url: requestEntry.url!,
          headers: requestEntry.request?.headers || {},
          body: requestEntry.request?.body,
          environment: requestEntry.environment,
          authProfile: requestEntry.authProfile
        },
        response: responseEntry?.response ? {
          requestId: id,
          timestamp: new Date(responseEntry.timestamp!).getTime(),
          status: responseEntry.response.status,
          headers: responseEntry.response.headers,
          body: responseEntry.response.body,
          durationMs: responseEntry.response.durationMs,
          error: responseEntry.error
        } : undefined,
        success: responseEntry?.success || false,
        error: responseEntry?.error
      };

      entries.push(logEntry);
    }

    return entries;
  }

  private matchesFilter(entry: LogEntry, filters: LogFilter): boolean {
    if (filters.route && entry.request.route !== filters.route) return false;
    if (filters.method && entry.request.method !== filters.method) return false;
    if (filters.status && entry.response?.status !== filters.status) return false;
    if (filters.success !== undefined && entry.success !== filters.success) return false;
    if (filters.environment && entry.request.environment !== filters.environment) return false;
    
    if (filters.dateFrom || filters.dateTo) {
      const entryDate = new Date(entry.request.timestamp);
      if (filters.dateFrom && entryDate < filters.dateFrom) return false;
      if (filters.dateTo && entryDate > filters.dateTo) return false;
    }

    return true;
  }

  private analyzeErrors(logs: LogEntry[]): LogErrorPattern[] {
    const errorMap = new Map<string, LogErrorPattern>();
    const failedLogs = logs.filter(log => !log.success);

    for (const log of failedLogs) {
      const status = log.response?.status || 0;
      const message = log.error || `HTTP ${status}`;
      const key = `${status}-${message}`;

      const existing = errorMap.get(key);
      if (existing) {
        existing.frequency++;
        if (log.request.timestamp > existing.lastOccurrence.getTime()) {
          existing.lastOccurrence = new Date(log.request.timestamp);
        }
      } else {
        errorMap.set(key, {
          status,
          message,
          frequency: 1,
          lastOccurrence: new Date(log.request.timestamp)
        });
      }
    }

    return Array.from(errorMap.values())
      .sort((a, b) => b.frequency - a.frequency);
  }

  private analyzePerformanceTrends(logs: LogEntry[]): PerformanceTrend[] {
    const dailyStats = new Map<string, {
      responseTimes: number[];
      totalRequests: number;
      errors: number;
    }>();

    for (const log of logs) {
      const date = new Date(log.request.timestamp).toISOString().split('T')[0];
      const stats = dailyStats.get(date) || {
        responseTimes: [],
        totalRequests: 0,
        errors: 0
      };

      stats.totalRequests++;
      if (!log.success) stats.errors++;
      if (log.response) stats.responseTimes.push(log.response.durationMs);

      dailyStats.set(date, stats);
    }

    return Array.from(dailyStats.entries())
      .map(([dateStr, stats]) => ({
        date: new Date(dateStr),
        averageResponseTime: stats.responseTimes.length > 0
          ? stats.responseTimes.reduce((sum, time) => sum + time, 0) / stats.responseTimes.length
          : 0,
        requestCount: stats.totalRequests,
        errorRate: stats.totalRequests > 0 ? stats.errors / stats.totalRequests : 0
      }))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private extractResponsePattern(body: unknown): unknown {
    if (typeof body === 'object' && body !== null) {
      // Extract the structure/schema of the response, not the actual data
      if (Array.isArray(body)) {
        return body.length > 0 ? [this.extractResponsePattern(body[0])] : [];
      } else {
        const pattern: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(body)) {
          pattern[key] = typeof value;
        }
        return pattern;
      }
    }
    return typeof body;
  }

  private extractRequestPattern(request: LoggedRequest): unknown {
    if (typeof request.body === 'object' && request.body !== null) {
      if (Array.isArray(request.body)) {
        return request.body.length > 0 ? [this.extractRequestPattern(request.body[0])] : [];
      } else {
        const pattern: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(request.body)) {
          pattern[key] = typeof value;
        }
        return pattern;
      }
    }
    return typeof request.body;
  }

  private calculateRequestSize(request: LoggedRequest): number {
    let size = 0;
    
    // URL size
    size += request.url.length;
    
    // Headers size
    for (const [key, value] of Object.entries(request.headers)) {
      size += key.length + value.length;
    }
    
    // Body size
    if (request.body) {
      size += JSON.stringify(request.body).length;
    }
    
    return size;
  }

  private calculatePerformanceCorrelations(performanceData: Array<{ requestSize: number; responseTime: number }>): Array<{ requestSize: number; avgResponseTime: number; correlation: number }> {
    if (performanceData.length < 2) return [];

    // Group by request size ranges
    const sizeGroups = new Map<number, number[]>();
    for (const data of performanceData) {
      const sizeRange = Math.floor(data.requestSize / 1000) * 1000; // Group by 1KB ranges
      const group = sizeGroups.get(sizeRange) || [];
      group.push(data.responseTime);
      sizeGroups.set(sizeRange, group);
    }

    return Array.from(sizeGroups.entries())
      .map(([sizeRange, responseTimes]) => ({
        requestSize: sizeRange,
        avgResponseTime: responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length,
        correlation: this.calculateCorrelationCoefficient(performanceData.map(d => d.requestSize), performanceData.map(d => d.responseTime))
      }))
      .sort((a, b) => a.requestSize - b.requestSize);
  }

  private calculateCorrelationCoefficient(x: number[], y: number[]): number {
    if (x.length !== y.length || x.length === 0) return 0;

    const n = x.length;
    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = y.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0);
    const sumX2 = x.reduce((sum, val) => sum + val * val, 0);
    const sumY2 = y.reduce((sum, val) => sum + val * val, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator === 0 ? 0 : numerator / denominator;
  }

  private convertToCsv(logs: LogEntry[]): string {
    const headers = [
      'timestamp', 'id', 'method', 'route', 'url', 'status', 
      'duration_ms', 'success', 'error', 'environment', 'auth_profile'
    ];

    const rows = logs.map(log => [
      new Date(log.request.timestamp).toISOString(),
      log.request.id,
      log.request.method,
      log.request.route,
      log.request.url,
      log.response?.status || '',
      log.response?.durationMs || '',
      log.success,
      log.error || '',
      log.request.environment || '',
      log.request.authProfile || ''
    ]);

    return [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
  }
}