// Comprehensive error handling types for the enhanced MCP Postman server

export type ErrorCategory = 
  | 'validation'      // Input validation errors
  | 'authentication'  // Auth-related errors
  | 'authorization'   // Permission/access errors
  | 'network'         // Network/connection errors
  | 'rate_limit'      // Rate limiting errors
  | 'timeout'         // Timeout errors
  | 'parsing'         // Data parsing errors
  | 'file_operation'  // File system errors
  | 'workflow'        // Workflow execution errors
  | 'performance'     // Performance-related errors
  | 'security'        // Security violations
  | 'system'          // System/internal errors
  | 'unknown';        // Unclassified errors

export type ErrorSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface BaseError {
  id: string;
  timestamp: Date;
  category: ErrorCategory;
  severity: ErrorSeverity;
  message: string;
  details?: string;
  context?: Record<string, unknown>;
  stackTrace?: string;
  recoverable: boolean;
  retryable: boolean;
  maxRetries?: number;
}

export interface ValidationError extends BaseError {
  category: 'validation';
  field?: string;
  value?: unknown;
  expectedType?: string;
  constraints?: string[];
  suggestions?: FixSuggestion[];
}

export interface AuthenticationError extends BaseError {
  category: 'authentication';
  authType?: string;
  missingCredentials?: string[];
  expiredToken?: boolean;
  invalidSignature?: boolean;
  suggestions?: FixSuggestion[];
}

export interface NetworkError extends BaseError {
  category: 'network';
  statusCode?: number;
  url?: string;
  method?: string;
  retryable: true;
  backoffStrategy?: 'exponential' | 'linear' | 'fixed';
  maxRetries: number;
}

export interface RateLimitError extends BaseError {
  category: 'rate_limit';
  limitType: 'requests_per_second' | 'requests_per_minute' | 'burst';
  currentLimit: number;
  resetTime?: Date;
  retryable: true;
  retryAfter?: number;
  suggestions?: FixSuggestion[];
}

export interface TimeoutError extends BaseError {
  category: 'timeout';
  timeoutMs: number;
  operation?: string;
  retryable: true;
  maxRetries: number;
}

export interface ParsingError extends BaseError {
  category: 'parsing';
  format?: string;
  line?: number;
  column?: number;
  path?: string;
  content?: string;
  suggestions?: FixSuggestion[];
}

export interface FileOperationError extends BaseError {
  category: 'file_operation';
  operation: 'read' | 'write' | 'delete' | 'create' | 'move';
  filePath?: string;
  permissions?: string;
  diskSpace?: boolean;
  suggestions?: FixSuggestion[];
}

export interface WorkflowError extends BaseError {
  category: 'workflow';
  stepId?: string;
  stepName?: string;
  workflowId?: string;
  stepNumber?: number;
  totalSteps?: number;
  previousSteps?: string[];
  suggestions?: FixSuggestion[];
}

export interface PerformanceError extends BaseError {
  category: 'performance';
  metric?: string;
  threshold?: number;
  actualValue?: number;
  impact?: 'low' | 'medium' | 'high';
  suggestions?: FixSuggestion[];
}

export interface SecurityError extends BaseError {
  category: 'security';
  violationType: 'injection' | 'xss' | 'csrf' | 'privilege_escalation' | 'data_exposure';
  severity: 'critical';
  recoverable: false;
  retryable: false;
  securityImplications?: string[];
  immediateActions?: string[];
}

export interface SystemError extends BaseError {
  category: 'system';
  component?: string;
  resource?: string;
  memoryUsage?: number;
  cpuUsage?: number;
  diskUsage?: number;
  suggestions?: FixSuggestion[];
}

export type DetailedError = 
  | ValidationError 
  | AuthenticationError 
  | NetworkError 
  | RateLimitError 
  | TimeoutError 
  | ParsingError 
  | FileOperationError 
  | WorkflowError 
  | PerformanceError 
  | SecurityError 
  | SystemError;

// Error recovery and handling interfaces
export interface ErrorRecoveryStrategy {
  errorType: ErrorCategory;
  strategy: 'retry' | 'fallback' | 'degraded' | 'abort' | 'manual_intervention';
  maxAttempts?: number;
  backoffMs?: number;
  fallbackAction?: string;
  degradedMode?: string;
  requiresUserAction?: boolean;
}

export interface ErrorContext {
  userId?: string;
  sessionId?: string;
  requestId?: string;
  endpoint?: string;
  method?: string;
  environment?: string;
  timestamp: Date;
  userAgent?: string;
  ipAddress?: string;
  requestBody?: unknown;
  headers?: Record<string, string>;
}

export interface ErrorResponse {
  success: false;
  error: {
    id: string;
    category: ErrorCategory;
    severity: ErrorSeverity;
    message: string;
    details?: string;
    recoverable: boolean;
    retryable: boolean;
    suggestions?: FixSuggestion[];
    helpUrl?: string;
    contactSupport?: boolean;
  };
  context?: ErrorContext;
  timestamp: Date;
}

// Debugging assistance interfaces
export interface FixSuggestion {
  type: 'code' | 'config' | 'data' | 'auth' | 'network' | 'system';
  description: string;
  action: string;
  confidence: number;
  impact: 'low' | 'medium' | 'high';
  effort: 'low' | 'medium' | 'high';
  codeExample?: string;
  documentationUrl?: string;
  relatedErrors?: string[];
}

export interface ErrorCorrelation {
  errorId: string;
  relatedErrors: string[];
  commonPatterns: string[];
  rootCause?: string;
  frequency: number;
  timeWindow: number; // in milliseconds
  affectedEndpoints: string[];
  suggestions: FixSuggestion[];
}

export interface ErrorPattern {
  pattern: string;
  frequency: number;
  firstOccurrence: Date;
  lastOccurrence: Date;
  affectedUsers: number;
  severity: ErrorSeverity;
  commonContext: Record<string, unknown>;
  suggestedFixes: FixSuggestion[];
}

// Error handling configuration
export interface ErrorHandlingConfig {
  enableDetailedLogging: boolean;
  enableErrorRecovery: boolean;
  enableGracefulDegradation: boolean;
  maxRetryAttempts: number;
  defaultBackoffMs: number;
  enableErrorCorrelation: boolean;
  enablePatternAnalysis: boolean;
  errorRetentionDays: number;
  enableSecurityMonitoring: boolean;
  enablePerformanceMonitoring: boolean;
}

// Error recovery result
export interface ErrorRecoveryResult {
  success: boolean;
  recovered: boolean;
  strategy: string;
  attempts: number;
  durationMs: number;
  finalError?: DetailedError;
  fallbackResult?: unknown;
  degradedMode?: string;
  userActionRequired?: boolean;
  nextSteps?: string[];
}
