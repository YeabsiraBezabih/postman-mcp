// Logging and analysis types

export interface LoggedRequest {
  id: string;
  timestamp: number;
  route: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  environment?: string;
  authProfile?: string;
}

export interface LoggedResponse {
  requestId: string;
  timestamp: number;
  status: number;
  headers: Record<string, string>;
  body: unknown;
  durationMs: number;
  error?: string;
}

export interface LogEntry {
  request: LoggedRequest;
  response?: LoggedResponse;
  success: boolean;
  error?: string;
}

export interface LogFilter {
  route?: string;
  method?: string;
  status?: number;
  dateFrom?: Date;
  dateTo?: Date;
  success?: boolean;
  environment?: string;
}

export interface PatternAnalysis {
  successRate: number;
  averageResponseTime: number;
  commonErrors: LogErrorPattern[];
  performanceTrends: PerformanceTrend[];
}

export interface LogErrorPattern {
  status: number;
  message: string;
  frequency: number;
  lastOccurrence: Date;
}

export interface PerformanceTrend {
  date: Date;
  averageResponseTime: number;
  requestCount: number;
  errorRate: number;
}

export interface SuccessPattern {
  route: string;
  method: string;
  successfulRequestData: unknown;
  responsePattern: unknown;
  frequency: number;
}

export interface FailurePattern {
  route: string;
  method: string;
  failureReason: string;
  commonRequestData: unknown;
  frequency: number;
}

export interface RequestLogEntry {
  timestamp: string;
  id: string;
  route: string;
  method: string;
  url: string;
  request: {
    headers: Record<string, string>;
    body?: unknown;
  };
  response: {
    status: number;
    headers: Record<string, string>;
    body: unknown;
    durationMs: number;
  };
  environment?: string;
  authProfile?: string;
  success: boolean;
  error?: string;
}