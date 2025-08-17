// Comprehensive Error Handling System for the enhanced MCP Postman server
// Integrates all error handling and validation components for tasks 9.1 and 9.2

import ComprehensiveErrorHandler from './comprehensive-error-handler.js';
import ComprehensiveInputValidator from './comprehensive-input-validator.js';
import MCPServerRateLimiter from './mcp-server-rate-limiter.js';
import { 
  DetailedError, 
  ErrorCategory, 
  ErrorContext, 
  ErrorRecoveryResult,
  ErrorHandlingConfig 
} from '../types/errors.js';
import { 
  ValidationSchema, 
  ValidationResult, 
  ValidationContext,
  ValidationConfig 
} from '../types/validation.js';
import { MCPRateLimitConfig } from './mcp-server-rate-limiter.js';

export interface ErrorHandlingSystemConfig {
  errorHandler: Partial<ErrorHandlingConfig>;
  inputValidator: Partial<ValidationConfig>;
  rateLimiter: Partial<MCPRateLimitConfig>;
  enableIntegration: boolean;
  enableMetrics: boolean;
  enableLogging: boolean;
}

export interface SystemHealthStatus {
  errorHandler: boolean;
  inputValidator: boolean;
  rateLimiter: boolean;
  overall: boolean;
  lastCheck: Date;
  errorCount: number;
  validationCount: number;
  rateLimitCount: number;
}

export class ErrorHandlingSystem {
  private errorHandler: ComprehensiveErrorHandler;
  private inputValidator: ComprehensiveInputValidator;
  private rateLimiter: MCPServerRateLimiter;
  private config: ErrorHandlingSystemConfig;
  private systemMetrics: {
    totalErrors: number;
    totalValidations: number;
    totalRateLimitChecks: number;
    recoveryAttempts: number;
    successfulRecoveries: number;
  };

  constructor(config?: Partial<ErrorHandlingSystemConfig>) {
    this.config = {
      errorHandler: {},
      inputValidator: {},
      rateLimiter: {},
      enableIntegration: true,
      enableMetrics: true,
      enableLogging: true,
      ...config
    };

    // Initialize components
    this.errorHandler = new ComprehensiveErrorHandler(this.config.errorHandler);
    this.inputValidator = new ComprehensiveInputValidator(this.config.inputValidator);
    this.rateLimiter = new MCPServerRateLimiter(this.config.rateLimiter);

    this.systemMetrics = {
      totalErrors: 0,
      totalValidations: 0,
      totalRateLimitChecks: 0,
      recoveryAttempts: 0,
      successfulRecoveries: 0
    };
  }

  /**
   * Process a request with comprehensive error handling and validation
   */
  async processRequest(
    endpoint: string,
    data: unknown,
    schema: ValidationSchema,
    context?: Partial<ValidationContext>
  ): Promise<{
    success: boolean;
    data?: unknown;
    errors: DetailedError[];
    validationResult?: ValidationResult;
    rateLimitResult?: any;
    recoveryResult?: ErrorRecoveryResult;
  }> {
    const requestId = context?.requestId || `req_${Date.now()}`;
    // const startTime = Date.now()

    try {
      // Step 1: Rate limiting check
      const rateLimitResult = await this.rateLimiter.checkRateLimit(
        endpoint,
        context?.userId,
        context?.ipAddress
      );

      if (!rateLimitResult.allowed) {
        const rateLimitError = await this.errorHandler.createDetailedError(
          new Error(`Rate limit exceeded for endpoint: ${endpoint}`),
          'rate_limit',
          {
            endpoint,
            method: context?.method || 'GET',
            userId: context?.userId,
            ipAddress: context?.ipAddress,
            requestId,
            timestamp: new Date()
          }
        );

        this.systemMetrics.totalErrors++;
        await this.errorHandler.logError(rateLimitError);

        return {
          success: false,
          errors: [rateLimitError],
          rateLimitResult
        };
      }

      this.systemMetrics.totalRateLimitChecks++;

      // Step 2: Input validation
      const validationResult = await this.inputValidator.validateInput(data, schema, context);
      this.systemMetrics.totalValidations++;

      if (!validationResult.valid) {
        const validationErrors: DetailedError[] = [];

                 // Convert validation errors to detailed errors
         for (const error of validationResult.errors) {
           const detailedError = await this.errorHandler.createDetailedError(
             new Error(error.message),
             'validation',
             {
               endpoint,
               method: context?.method || 'GET',
               userId: context?.userId,
               ipAddress: context?.ipAddress,
               requestId,
               timestamp: new Date()
             }
           );

           validationErrors.push(detailedError);
         }

        this.systemMetrics.totalErrors += validationErrors.length;
        validationErrors.forEach(error => this.errorHandler.logError(error));

        return {
          success: false,
          errors: validationErrors,
          validationResult
        };
      }

      // Step 3: Process the request (simulated)
      const processedData = await this.processValidatedRequest(data, schema, context);

      return {
        success: true,
        data: processedData,
        errors: [],
        validationResult
      };

    } catch (error) {
             // Step 4: Error handling and recovery
       const detailedError = await this.errorHandler.createDetailedError(
         error,
         'system',
         {
           endpoint,
           method: context?.method || 'GET',
           userId: context?.userId,
           ipAddress: context?.ipAddress,
           requestId,
           timestamp: new Date()
         }
       );

       this.systemMetrics.totalErrors++;
       await this.errorHandler.logError(detailedError);

      // Attempt error recovery
      if (this.config.enableIntegration) {
        const recoveryResult = await this.errorHandler.attemptErrorRecovery(detailedError, {
          endpoint,
          method: context?.method || 'GET',
          userId: context?.userId,
          ipAddress: context?.ipAddress,
          requestId,
          timestamp: new Date()
        });

        this.systemMetrics.recoveryAttempts++;
        if (recoveryResult.recovered) {
          this.systemMetrics.successfulRecoveries++;
        }

        return {
          success: false,
          errors: [detailedError],
          recoveryResult
        };
      }

      return {
        success: false,
        errors: [detailedError]
      };
    }
  }

  /**
   * Validate input data with comprehensive validation
   */
  async validateInput(
    data: unknown,
    schema: ValidationSchema,
    context?: Partial<ValidationContext>
  ): Promise<ValidationResult> {
    try {
      const result = await this.inputValidator.validateInput(data, schema, context);
      this.systemMetrics.totalValidations++;
      return result;
         } catch (error) {
       const detailedError = await this.errorHandler.createDetailedError(
         error,
         'validation',
         context
       );
       await this.errorHandler.logError(detailedError);
       throw detailedError;
     }
  }

  /**
   * Handle errors with comprehensive error handling
   */
     async handleError(
     error: Error | string | unknown,
     category: ErrorCategory,
     context?: Partial<ErrorContext>
   ): Promise<ErrorRecoveryResult> {
     const detailedError = await this.errorHandler.createDetailedError(error, category, context);
     await this.errorHandler.logError(detailedError);
     this.systemMetrics.totalErrors++;

         if (this.config.enableIntegration) {
       const completeContext: ErrorContext = {
         timestamp: new Date(),
         ...context
       };
       const recoveryResult = await this.errorHandler.attemptErrorRecovery(detailedError, completeContext);
       this.systemMetrics.recoveryAttempts++;
      if (recoveryResult.recovered) {
        this.systemMetrics.successfulRecoveries++;
      }
      return recoveryResult;
    }

    return {
      success: false,
      recovered: false,
      strategy: 'no_recovery',
      attempts: 0,
      durationMs: 0,
      finalError: detailedError,
      userActionRequired: true,
      nextSteps: ['Enable error recovery in configuration']
    };
  }

  /**
   * Check rate limits for the MCP server
   */
  async checkRateLimit(
    endpoint: string,
    userId?: string,
    ipAddress?: string
  ): Promise<any> {
    try {
      const result = await this.rateLimiter.checkRateLimit(endpoint, userId, ipAddress);
      this.systemMetrics.totalRateLimitChecks++;
      return result;
         } catch (error) {
       const detailedError = await this.errorHandler.createDetailedError(
         error,
         'system',
         { endpoint, userId, ipAddress, timestamp: new Date() }
       );
       await this.errorHandler.logError(detailedError);
       throw detailedError;
     }
  }

  /**
   * Get system health status
   */
  getSystemHealth(): SystemHealthStatus {
    const errorHandlerStatus = this.errorHandler !== null;
    const inputValidatorStatus = this.inputValidator !== null;
    const rateLimiterStatus = this.rateLimiter !== null;

    return {
      errorHandler: errorHandlerStatus,
      inputValidator: inputValidatorStatus,
      rateLimiter: rateLimiterStatus,
      overall: errorHandlerStatus && inputValidatorStatus && rateLimiterStatus,
      lastCheck: new Date(),
      errorCount: this.systemMetrics.totalErrors,
      validationCount: this.systemMetrics.totalValidations,
      rateLimitCount: this.systemMetrics.totalRateLimitChecks
    };
  }

  /**
   * Get system metrics
   */
  getSystemMetrics() {
    return {
      ...this.systemMetrics,
      recoveryRate: this.systemMetrics.recoveryAttempts > 0 
        ? this.systemMetrics.successfulRecoveries / this.systemMetrics.recoveryAttempts 
        : 0,
      errorRate: this.systemMetrics.totalValidations > 0 
        ? this.systemMetrics.totalErrors / this.systemMetrics.totalValidations 
        : 0
    };
  }

  /**
   * Reset system metrics
   */
  resetMetrics(): void {
    this.systemMetrics = {
      totalErrors: 0,
      totalValidations: 0,
      totalRateLimitChecks: 0,
      recoveryAttempts: 0,
      successfulRecoveries: 0
    };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ErrorHandlingSystemConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Get error statistics
   */
  getErrorStatistics(timeWindowMs?: number) {
    return this.errorHandler.getErrorStatistics(timeWindowMs);
  }

  /**
   * Get rate limit metrics
   */
  getRateLimitMetrics() {
    return this.rateLimiter.getMetrics();
  }

  /**
   * Cleanup and destroy components
   */
  destroy(): void {
    this.rateLimiter.destroy();
    // Reset metrics
    this.resetMetrics();
  }

  // Private methods
  private async processValidatedRequest(
    data: unknown,
    schema: ValidationSchema,
    context?: Partial<ValidationContext>
  ): Promise<unknown> {
    // Simulate processing the validated request
    // In a real implementation, this would execute the actual business logic
    await new Promise(resolve => setTimeout(resolve, 10)); // Simulate processing time
    
    return {
      processed: true,
      originalData: data,
      schema: schema.name,
      timestamp: new Date(),
      requestId: context?.requestId
    };
  }
}

// Export the class
export default ErrorHandlingSystem;
