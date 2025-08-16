// Enhanced Request Executor interface

import { 
  RequestTemplate, 
  HttpMethod 
} from '../types/index.js';
import { 
  ExecutionOptions, 
  ExecutionResult, 
  RequestWorkflow, 
  WorkflowResult 
} from '../types/execution.js';

export interface EnhancedRequestExecutor {
  /**
   * Execute a single request
   */
  executeRequest(template: RequestTemplate, options?: ExecutionOptions): Promise<ExecutionResult>;

  /**
   * Execute multiple requests in parallel with concurrency control
   */
  executeParallel(templates: RequestTemplate[], concurrency: number, options?: ExecutionOptions): Promise<ExecutionResult[]>;

  /**
   * Execute a workflow of sequential requests
   */
  executeWorkflow(workflow: RequestWorkflow): Promise<WorkflowResult>;

  /**
   * Retry a request with exponential backoff
   */
  retryWithBackoff(template: RequestTemplate, maxRetries: number, options?: ExecutionOptions): Promise<ExecutionResult>;

  /**
   * Execute a request with custom HTTP method support
   */
  executeCustomMethod(
    method: HttpMethod,
    url: string,
    headers?: Record<string, string>,
    body?: unknown,
    options?: ExecutionOptions
  ): Promise<ExecutionResult>;

  /**
   * Validate response against expected schema
   */
  validateResponse(response: ExecutionResult, expectedSchema?: unknown): {
    valid: boolean;
    errors: string[];
  };

  /**
   * Get execution statistics
   */
  getStatistics(): {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    methodStats: Map<HttpMethod, {
      count: number;
      averageTime: number;
      successRate: number;
    }>;
  };

  /**
   * Cancel ongoing requests
   */
  cancelRequests(requestIds: string[]): Promise<void>;

  /**
   * Get status of ongoing requests
   */
  getRequestStatus(requestId: string): {
    status: 'pending' | 'executing' | 'completed' | 'failed' | 'cancelled';
    startTime: Date;
    duration?: number;
    error?: string;
  };
}