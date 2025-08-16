// Request Logger interface

import { 
  LoggedRequest, 
  LoggedResponse, 
  LogEntry, 
  LogFilter, 
  PatternAnalysis, 
  SuccessPattern, 
  FailurePattern 
} from '../types/logging.js';

export interface RequestLogger {
  /**
   * Log a request and return the log ID
   */
  logRequest(request: LoggedRequest): Promise<string>;

  /**
   * Log a response associated with a request
   */
  logResponse(response: LoggedResponse, requestId: string): Promise<void>;

  /**
   * Query logs with filters
   */
  queryLogs(filters: LogFilter): Promise<LogEntry[]>;

  /**
   * Analyze patterns for a specific route
   */
  analyzePatterns(route: string): Promise<PatternAnalysis>;

  /**
   * Get successful request patterns for a route
   */
  getSuccessPatterns(route: string): Promise<SuccessPattern[]>;

  /**
   * Get failure patterns for a route
   */
  getFailurePatterns(route: string): Promise<FailurePattern[]>;

  /**
   * Create daily log files with rotation
   */
  rotateLogs(): Promise<void>;

  /**
   * Clean up old log files
   */
  cleanupOldLogs(retentionDays: number): Promise<void>;

  /**
   * Export logs in various formats
   */
  exportLogs(format: 'json' | 'csv' | 'jsonl', filters?: LogFilter): Promise<string>;

  /**
   * Get log statistics
   */
  getLogStatistics(dateFrom?: Date, dateTo?: Date): Promise<{
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    topRoutes: Array<{ route: string; count: number }>;
    topErrors: Array<{ error: string; count: number }>;
  }>;
}