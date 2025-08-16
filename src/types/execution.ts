// Request execution and workflow types

import { RequestTemplate } from './index.js';

export interface ExecutionOptions {
  environment?: string;
  authProfile?: string;
  timeout?: number;
  retries?: number;
  followRedirects?: boolean;
  validateResponse?: boolean;
}

export interface ExecutionResult {
  success: boolean;
  status: number;
  headers: Record<string, string>;
  body: unknown;
  durationMs: number;
  error?: string;
  requestId: string;
}

export interface RequestWorkflow {
  id: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
  dataExtraction: DataExtractionRule[];
  errorHandling: ErrorHandlingRule[];
}

export interface WorkflowStep {
  id: string;
  name: string;
  template: RequestTemplate;
  dependsOn?: string[];
  dataMapping?: DataMapping[];
  continueOnError?: boolean;
  retries?: number;
  timeout?: number;
}

export interface DataExtractionRule {
  stepId: string;
  extractFrom: 'response.body' | 'response.headers' | 'response.status';
  path: string; // JSONPath or simple property path
  variableName: string;
}

export interface DataMapping {
  from: string; // Variable name from previous step
  to: string; // Path in current request (e.g., 'body.userId', 'headers.Authorization')
  transform?: 'string' | 'number' | 'boolean' | 'json';
}

export interface ErrorHandlingRule {
  condition: ErrorCondition;
  action: 'retry' | 'skip' | 'abort' | 'continue';
  maxRetries?: number;
  retryDelay?: number;
}

export interface ErrorCondition {
  type: 'status' | 'timeout' | 'network' | 'validation';
  value?: number | string;
  operator?: 'eq' | 'ne' | 'gt' | 'lt' | 'contains';
}

export interface WorkflowResult {
  success: boolean;
  completedSteps: string[];
  failedStep?: string;
  results: Map<string, ExecutionResult>;
  extractedData: Map<string, unknown>;
  error?: string;
  durationMs: number;
}

export interface RateLimitConfig {
  requestsPerSecond: number;
  requestsPerMinute: number;
  burstLimit: number;
  backoffStrategy: 'exponential' | 'linear' | 'fixed';
}

export interface RateLimitInfo {
  requestsPerSecond?: number;
  requestsPerMinute?: number;
  burstAllowed?: number;
  headers?: string[];
}