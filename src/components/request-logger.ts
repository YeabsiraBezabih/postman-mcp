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
  ErrorPattern,
  PerformanceTrend
} from '../types/logging.js';
import { RequestLogger } from '../interfaces/request-logger.js';

export class DetailedRequestLogger implements RequestLogger {
  private readonly logDirectory: string;
  private readonly maxRetentionDays: number;

  constructor(logDirectory = 'postman-mcp/logs', maxRetentionDays = 30) {
    this.logDirectory = logDirectory;
    this.maxRetentionDays = maxRetentionDays;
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
  }

  /**
   * Query logs with filters
   */
  async queryLogs(filters: LogFilter): Promise<LogEntry[]> {
    const logFiles = await this.getLogFiles();
    const entries: LogEntry[] = [];

    for (const logFile of logFiles) {
      const fileEntries = await this.readLogFile(logFile);
      const filteredEntries = fileEntries.filter(entry => this.matchesFilter(entry, filters));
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

      const key = `${log.request.method}-${log.request.route}`;
      const existing = patterns.get(key);

      if (existing) {
        existing.frequency++;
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

  // Private helper methods

  private async writeLogEntry(entry: Partial<RequestLogEntry>, type: 'requests' | 'responses'): Promise<void> {
    const dateStr = new Date().toISOString().split('T')[0];
    const logDir = path.join(this.logDirectory, dateStr);
    await fs.mkdir(logDir, { recursive: true });

    const logFile = path.join(logDir, `${type}.jsonl`);
    const logLine = JSON.stringify(entry) + '\n';

    await fs.appendFile(logFile, logLine, 'utf8');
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
          const dayFiles = await fs.readdir(dayDir);
          
          for (const file of dayFiles) {
            if (file.endsWith('.jsonl')) {
              logFiles.push(path.join(dayDir, file));
            }
          }
        }
      }

      return logFiles.sort();
    } catch (error) {
      return [];
    }
  }

  private async readLogFile(filePath: string): Promise<LogEntry[]> {
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const lines = content.trim().split('\n').filter(line => line.trim());
      const entries: LogEntry[] = [];

      // Group requests and responses by ID
      const requestMap = new Map<string, Partial<RequestLogEntry>>();
      const responseMap = new Map<string, Partial<RequestLogEntry>>();

      for (const line of lines) {
        try {
          const entry = JSON.parse(line) as Partial<RequestLogEntry>;
          if (entry.id) {
            if (entry.request && !entry.response) {
              requestMap.set(entry.id, entry);
            } else if (entry.response) {
              responseMap.set(entry.id, entry);
            }
          }
        } catch (parseError) {
          console.warn('Failed to parse log line:', line, parseError);
        }
      }

      // Combine requests and responses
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
    } catch (error) {
      console.error('Error reading log file:', filePath, error);
      return [];
    }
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

  private analyzeErrors(logs: LogEntry[]): ErrorPattern[] {
    const errorMap = new Map<string, ErrorPattern>();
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