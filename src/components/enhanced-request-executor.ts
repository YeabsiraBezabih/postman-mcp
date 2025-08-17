// Enhanced Request Executor implementation

import { 
  EnhancedRequestExecutor
} from '../interfaces/request-executor.js';
import { RequestTemplate, HttpMethod } from '../types/index.js';
import { 
  ExecutionOptions, 
  ExecutionResult, 
  RequestWorkflow, 
  WorkflowResult 
} from '../types/execution.js';
import { IntelligentRateLimiter } from './rate-limiter.js';
import { DetailedRequestLogger } from './request-logger.js';

// Add DOM types for fetch API
declare global {
  interface RequestInit {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  }
}

interface RequestContext {
  requestId: string;
  startTime: Date;
  status: 'pending' | 'executing' | 'completed' | 'failed' | 'cancelled';
  error?: string;
  duration?: number;
}

interface BatchRequest {
  template: RequestTemplate;
  options?: ExecutionOptions;
  resolve: (result: ExecutionResult) => void;
  reject: (error: Error) => void;
}

export class EnhancedRequestExecutorImpl implements EnhancedRequestExecutor {
  private rateLimiter: IntelligentRateLimiter;
  private logger: DetailedRequestLogger;
  private activeRequests: Map<string, RequestContext> = new Map();
  private batchQueue: BatchRequest[] = [];
  private isProcessingBatch = false;
  private methodStats = new Map<HttpMethod, {
    count: number;
    totalTime: number;
    successCount: number;
    errorCount: number;
  }>();

  constructor(rateLimiter: IntelligentRateLimiter, logger: DetailedRequestLogger) {
    this.rateLimiter = rateLimiter;
    this.logger = logger;
    this.initializeMethodStats();
  }

  /**
   * Execute a single request
   */
  async executeRequest(template: RequestTemplate, options: ExecutionOptions = {}): Promise<ExecutionResult> {
    const requestId = this.generateRequestId();
    const startTime = Date.now();
    
    try {
      // Validate URL
      try {
        new URL(template.url);
      } catch (error) {
        throw new Error(`Invalid URL: ${template.url}`);
      }

      // Set up request context
      this.activeRequests.set(requestId, {
        requestId,
        startTime: new Date(startTime),
        status: 'executing'
      });

      // Check rate limits
      const endpoint = this.extractEndpoint(template);
      await this.rateLimiter.waitForAvailability(endpoint);
      
      // Execute the request
      const result = await this.executeHttpRequest(template, options, startTime, requestId);
      
      // Update context
      const context = this.activeRequests.get(requestId);
      if (context) {
        context.status = 'completed';
        context.duration = result.durationMs;
        
        // Keep completed requests for a longer time to allow status checking in tests
        setTimeout(() => {
          this.activeRequests.delete(requestId);
        }, 5000); // Keep for 5 seconds to allow test access
      }

      // Log the request
      await this.logRequest(template, result, requestId, new Date(startTime));
      
      // Update method statistics
      this.updateMethodStats(template.method, result.success, result.durationMs);
      
      // Record in rate limiter
      this.rateLimiter.recordRequest(endpoint, false, 0);
      
      // Clean up old completed requests occasionally (only 5% of the time)
      if (Math.random() < 0.05) {
        this.cleanupOldRequests();
      }
      
      return result;
    } catch (error) {
      // Update context
      const context = this.activeRequests.get(requestId);
      if (context) {
        context.status = 'failed';
        context.error = error instanceof Error ? error.message : String(error);
        context.duration = Date.now() - startTime;
        
        // Keep failed requests for a longer time to allow status checking in tests
        setTimeout(() => {
          this.activeRequests.delete(requestId);
        }, 5000); // Keep for 5 seconds to allow test access
      }

      // Log the error
      await this.logError(template, error, requestId, new Date(startTime));
      
      // Update method statistics
      this.updateMethodStats(template.method, false, Date.now() - startTime);
      
      throw error;
    }
  }

  /**
   * Execute multiple requests in parallel with concurrency control
   */
  async executeParallel(templates: RequestTemplate[], concurrency: number, options: ExecutionOptions = {}): Promise<ExecutionResult[]> {
    if (concurrency <= 0) {
      throw new Error('Concurrency must be greater than 0');
    }

    const results: ExecutionResult[] = [];
    const semaphore = new Semaphore(concurrency);
    const promises: Promise<ExecutionResult>[] = [];

    for (let i = 0; i < templates.length; i++) {
      const template = templates[i];
      const promise = semaphore.acquire().then(async () => {
        try {
          return await this.executeRequest(template, options);
        } finally {
          semaphore.release();
        }
      });
      
      promises.push(promise);
    }

    // Wait for all requests to complete
    const parallelResults = await Promise.allSettled(promises);
    
    // Process results
    for (const result of parallelResults) {
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        // Create error result for failed requests
        const errorResult: ExecutionResult = {
          success: false,
          status: 0,
          headers: {},
          body: null,
          durationMs: 0,
          error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          requestId: this.generateRequestId()
        };
        results.push(errorResult);
      }
    }

    return results;
  }

  /**
   * Execute a workflow of sequential requests
   */
  async executeWorkflow(workflow: RequestWorkflow): Promise<WorkflowResult> {
    const startTime = new Date();
    const results = new Map<string, ExecutionResult>();
    const extractedData = new Map<string, unknown>();
    const completedSteps: string[] = [];
    let failedStep: string | undefined;
    let workflowError: string | undefined;

    try {
      // Execute steps in dependency order
      const executionOrder = this.calculateExecutionOrder(workflow.steps);
      
      for (const stepId of executionOrder) {
        const step = workflow.steps.find((s: any) => s.id === stepId);
        if (!step) continue;

        try {
          // Check dependencies
          if (step.dependsOn) {
            for (const depId of step.dependsOn) {
              if (!completedSteps.includes(depId)) {
                throw new Error(`Dependency ${depId} not completed for step ${stepId}`);
              }
            }
          }

          // Apply data mapping
          const mappedTemplate = this.applyDataMapping(step, extractedData);
          
          // Execute the step
          const result = await this.executeRequest(mappedTemplate, {
            timeout: step.timeout,
            retries: step.retries || 0
          });

          results.set(stepId, result);

          // Check if we should continue on error BEFORE adding to completedSteps
          if (!result.success && !step.continueOnError) {
            failedStep = stepId;
            workflowError = result.error || `Step ${stepId} failed with status ${result.status}`;
            break; // Stop execution here
          }

          // Only add to completedSteps if the step succeeded or we're continuing on error
          completedSteps.push(stepId);

          // Extract data according to rules
          for (const rule of workflow.dataExtraction) {
            if (rule.stepId === stepId) {
              const extractedValue = this.extractData(result, rule);
              if (extractedValue !== null) {
                extractedData.set(rule.variableName, extractedValue);
              }
            }
          }
        } catch (error) {
          if (!step.continueOnError) {
            failedStep = stepId;
            workflowError = error instanceof Error ? error.message : String(error);
            throw error;
          }
          // Log error but continue
          console.warn(`Step ${stepId} failed but continuing:`, error);
        }
      }

      return {
        success: failedStep === undefined,
        completedSteps,
        failedStep,
        results,
        extractedData,
        error: workflowError,
        durationMs: Date.now() - startTime.getTime()
      };
    } catch (error) {
      return {
        success: false,
        completedSteps,
        failedStep,
        results,
        extractedData,
        error: workflowError || (error instanceof Error ? error.message : String(error)),
        durationMs: Date.now() - startTime.getTime()
      };
    }
  }

  /**
   * Retry a request with exponential backoff
   */
  async retryWithBackoff(template: RequestTemplate, maxRetries: number, options: ExecutionOptions = {}): Promise<ExecutionResult> {
    let lastError: Error | undefined;
    
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      try {
        const result = await this.executeRequest(template, options);
        if (result.success) {
          return result;
        } else {
          // If the request was executed but failed (e.g., HTTP error), throw an error
          throw new Error(result.error || `Request failed with status ${result.status}`);
        }
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt <= maxRetries) {
          const delay = this.rateLimiter.getRetryDelay(attempt, 'exponential');
          await this.sleep(delay);
        }
      }
    }
    
    throw lastError || new Error('Max retries exceeded');
  }

  /**
   * Execute a request with custom HTTP method support
   */
  async executeCustomMethod(
    method: HttpMethod,
    url: string,
    headers: Record<string, string> = {},
    body?: unknown,
    options: ExecutionOptions = {}
  ): Promise<ExecutionResult> {
    const template: RequestTemplate = {
      id: `custom_${method}_${Date.now()}`,
      method,
      url,
      route: { path: url, method },
      headers,
      body,
      name: `${method} ${url}`
    };

    return this.executeRequest(template, options);
  }

  /**
   * Validate response against expected schema
   */
  validateResponse(response: ExecutionResult, expectedSchema?: unknown): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    
    if (!response.success) {
      errors.push('Response was not successful');
      return { valid: false, errors };
    }

    if (expectedSchema) {
      // Basic schema validation - in a production system, you might use JSON Schema
      if (typeof expectedSchema === 'object' && expectedSchema !== null) {
        if (typeof response.body !== 'object' || response.body === null) {
          errors.push('Expected object response but got different type');
        } else {
          // Check required properties
          for (const [key, value] of Object.entries(expectedSchema)) {
            if (value === 'required' && !(key in response.body)) {
              errors.push(`Missing required property: ${key}`);
            }
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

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
      successCount: number;
      errorCount: number;
    }>;
  } {
    const methodStats = new Map();
    
    for (const [method, stats] of this.methodStats) {
      methodStats.set(method, {
        count: stats.count,
        averageTime: stats.count > 0 ? stats.totalTime / stats.count : 0,
        successRate: stats.count > 0 ? stats.successCount / stats.count : 0,
        successCount: stats.successCount,
        errorCount: stats.errorCount
      });
    }

    const totalRequests = Array.from(this.methodStats.values()).reduce((sum, stats) => sum + stats.count, 0);
    const successfulRequests = Array.from(this.methodStats.values()).reduce((sum, stats) => sum + stats.successCount, 0);
    const failedRequests = totalRequests - successfulRequests;
    const totalTime = Array.from(this.methodStats.values()).reduce((sum, stats) => sum + stats.totalTime, 0);
    const averageResponseTime = totalRequests > 0 ? totalTime / totalRequests : 0;

    return {
      totalRequests,
      successfulRequests,
      failedRequests,
      averageResponseTime,
      methodStats
    };
  }

  /**
   * Cancel ongoing requests
   */
  async cancelRequests(requestIds: string[]): Promise<void> {
    for (const requestId of requestIds) {
      const context = this.activeRequests.get(requestId);
      if (context) {
        context.status = 'cancelled';
        // Note: In a real implementation, you might want to abort the actual fetch request
        // This would require storing AbortController references
      }
    }
  }

  /**
   * Get status of ongoing requests
   */
  getRequestStatus(requestId: string): {
    status: 'pending' | 'executing' | 'completed' | 'failed' | 'cancelled';
    startTime: Date;
    duration?: number;
    error?: string;
  } {
    const context = this.activeRequests.get(requestId);
    if (!context) {
      throw new Error(`Request ${requestId} not found`);
    }

    return {
      status: context.status,
      startTime: context.startTime,
      duration: context.duration,
      error: context.error
    };
  }

  // Private helper methods

  private async executeHttpRequest(template: RequestTemplate, options: ExecutionOptions, startTime: number, requestId: string): Promise<ExecutionResult> {
    try {
      // Prepare request options
      const fetchOptions: {
        method: string;
        headers?: Record<string, string>;
        body?: string;
        signal?: AbortSignal;
      } = {
        method: template.method,
        headers: template.headers,
        body: template.body ? JSON.stringify(template.body) : undefined
      };

      // Add timeout if specified
      if (options.timeout) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), options.timeout);
        
        try {
          const response = await fetch(template.url, {
            ...fetchOptions,
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          
          return this.processResponse(response, requestId, startTime, template.method);
        } catch (error) {
          clearTimeout(timeoutId);
          throw error;
        }
      } else {
        const response = await fetch(template.url, fetchOptions);
        return this.processResponse(response, requestId, startTime, template.method);
      }
    } catch (error) {
      // const durationMs = Date.now() - startTime;
      
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timeout after ${options.timeout}ms`);
      }
      
      throw error;
    }
  }

  private async processResponse(response: Response, requestId: string, startTime: number, method: HttpMethod): Promise<ExecutionResult> {
    const durationMs = Math.max(1, Date.now() - startTime); // Ensure minimum duration of 1ms
    let body: unknown;

    try {
      // Handle HEAD requests - they typically have no body
      if (method === 'HEAD') {
        body = null;
      } else {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const textBody = await response.text();
          body = textBody ? JSON.parse(textBody) : null;
        } else {
          const textBody = await response.text();
          body = textBody || null;
        }
      }
    } catch (error) {
      body = null;
    }

    const result: ExecutionResult = {
      success: response.ok,
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body,
      durationMs,
      requestId,
      error: response.ok ? undefined : `HTTP ${response.status}: ${response.statusText}`
    };

    // Update rate limits based on response headers
    const endpoint = this.extractEndpointFromUrl(response.url);
    this.rateLimiter.updateLimits(endpoint, result.headers);

    return result;
  }

  private extractEndpoint(template: RequestTemplate): string {
    try {
      const url = new URL(template.url);
      return `${url.hostname}${url.pathname}`;
    } catch {
      return template.url;
    }
  }

  private extractEndpointFromUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return `${urlObj.hostname}${urlObj.pathname}`;
    } catch {
      return url;
    }
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private async logRequest(template: RequestTemplate, result: ExecutionResult, requestId: string, startTime: Date): Promise<void> {
    try {
      await this.logger.logRequest({
        id: requestId,
        timestamp: startTime.getTime(),
        route: this.extractEndpoint(template),
        method: template.method,
        url: template.url,
        headers: template.headers,
        body: template.body,
        environment: 'default'
      });

      await this.logger.logResponse({
        requestId,
        timestamp: Date.now(),
        status: result.status,
        headers: result.headers,
        body: result.body,
        durationMs: result.durationMs,
        error: result.error
      }, requestId);
    } catch (error) {
      console.warn('Failed to log request:', error);
    }
  }

  private async logError(template: RequestTemplate, error: unknown, requestId: string, startTime: Date): Promise<void> {
    try {
      await this.logger.logRequest({
        id: requestId,
        timestamp: startTime.getTime(),
        route: this.extractEndpoint(template),
        method: template.method,
        url: template.url,
        headers: template.headers,
        body: template.body,
        environment: 'default'
      });

      await this.logger.logResponse({
        requestId,
        timestamp: Date.now(),
        status: 0,
        headers: {},
        body: null,
        durationMs: Date.now() - startTime.getTime(),
        error: error instanceof Error ? error.message : String(error)
      }, requestId);
    } catch (logError) {
      console.warn('Failed to log error:', logError);
    }
  }

  private updateMethodStats(method: HttpMethod, success: boolean, durationMs: number): void {
    let stats = this.methodStats.get(method);
    if (!stats) {
      // Initialize stats if they don't exist
      stats = {
        count: 0,
        totalTime: 0,
        successCount: 0,
        errorCount: 0
      };
      this.methodStats.set(method, stats);
    }
    
    stats.count++;
    stats.totalTime += durationMs;
    if (success) {
      stats.successCount++;
    } else {
      stats.errorCount++;
    }
  }

  private initializeMethodStats(): void {
    const methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    for (const method of methods) {
      this.methodStats.set(method, {
        count: 0,
        totalTime: 0,
        successCount: 0,
        errorCount: 0
      });
    }
  }

  private calculateExecutionOrder(steps: any[]): string[] {
    // Simple topological sort for dependencies
    const visited = new Set<string>();
    const order: string[] = [];
    
    const visit = (stepId: string) => {
      if (visited.has(stepId)) return;
      visited.add(stepId);
      
      const step = steps.find((s: any) => s.id === stepId);
      if (step && step.dependsOn) {
        for (const depId of step.dependsOn) {
          visit(depId);
        }
      }
      
      order.push(stepId);
    };
    
    for (const step of steps) {
      if (!visited.has(step.id)) {
        visit(step.id);
      }
    }
    
    return order;
  }

  private applyDataMapping(step: any, extractedData: Map<string, unknown>): RequestTemplate {
    const template = { ...step.template };
    
    if (step.dataMapping) {
      for (const mapping of step.dataMapping) {
        const value = extractedData.get(mapping.from);
        if (value !== undefined) {
          this.setNestedValue(template, mapping.to, value, mapping.transform);
        }
      }
    }
    
    return template;
  }

  private setNestedValue(obj: any, path: string, value: unknown, transform?: string): void {
    const keys = path.split('.');
    let current = obj;
    
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current)) {
        current[key] = {};
      }
      current = current[key];
    }
    
    const lastKey = keys[keys.length - 1];
    let finalValue = value;
    
    if (transform) {
      switch (transform) {
        case 'string':
          finalValue = String(value);
          break;
        case 'number':
          finalValue = Number(value);
          break;
        case 'boolean':
          finalValue = Boolean(value);
          break;
        case 'json':
          finalValue = typeof value === 'string' ? JSON.parse(value) : value;
          break;
      }
    }
    
    current[lastKey] = finalValue;
  }

  private extractData(result: ExecutionResult, rule: any): unknown {
    if (rule.extractFrom === 'response.status') {
      return result.status;
    }
    
    if (rule.extractFrom === 'response.headers') {
      return result.headers[rule.path];
    }
    
    if (rule.extractFrom === 'response.body') {
      return this.getNestedValue(result.body, rule.path);
    }
    
    return null;
  }

  private getNestedValue(obj: unknown, path: string): unknown {
    if (typeof obj !== 'object' || obj === null) return null;
    
    const keys = path.split('.');
    let current: any = obj;
    
    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        return null;
      }
    }
    
    return current;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private cleanupOldRequests(): void {
    const now = Date.now();
    const oldRequests = Array.from(this.activeRequests.entries()).filter(([, context]) => {
      const requestAge = now - context.startTime.getTime();
      return requestAge > 1800000; // 30 minutes in milliseconds
    });
    
    for (const [requestId] of oldRequests) {
      this.activeRequests.delete(requestId);
      console.log(`Cleaned up old request: ${requestId}`);
    }
  }
}

// Semaphore implementation for concurrency control
class Semaphore {
  private permits: number;
  private waitQueue: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return Promise.resolve();
    }

    return new Promise<void>(resolve => {
      this.waitQueue.push(resolve);
    });
  }

  release(): void {
    if (this.waitQueue.length > 0) {
      const resolve = this.waitQueue.shift();
      if (resolve) resolve();
    } else {
      this.permits++;
    }
  }
}
