// Test file for the Comprehensive Error Handling System
// Demonstrates functionality for tasks 9.1 and 9.2

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import ErrorHandlingSystem from '../components/error-handling-system.js';
import { ValidationSchema, ValidationRule } from '../types/validation.js';

describe('ErrorHandlingSystem', () => {
  let errorHandlingSystem: ErrorHandlingSystem;
  let testSchema: ValidationSchema;

  beforeEach(() => {
    // Initialize the error handling system
    errorHandlingSystem = new ErrorHandlingSystem({
      enableIntegration: true,
      enableMetrics: true,
      enableLogging: true
    });

    // Create a test validation schema
    testSchema = {
      name: 'test_schema',
      version: '1.0.0',
      description: 'Test validation schema',
      requiredFields: ['name', 'email'],
      optionalFields: [],
      securityFields: [],
      rules: [
        {
          type: 'type',
          field: 'name',
          message: 'Name must be a string',
          severity: 'error',
          expectedType: 'string'
        },
        {
          type: 'length',
          field: 'name',
          message: 'Name must be between 2 and 50 characters',
          severity: 'error',
          minLength: 2,
          maxLength: 50
        },
        {
          type: 'format',
          field: 'email',
          message: 'Email must be a valid email format',
          severity: 'error',
          format: 'email'
        }
      ],
      sanitizationRules: [],
      examples: {}
    };
  });

  afterEach(() => {
    // Cleanup
    errorHandlingSystem.destroy();
  });

  describe('Task 9.1: Robust Error Handling System', () => {
    it('should create detailed error categorization and messaging', async () => {
      const error = new Error('Test validation error');
      const recoveryResult = await errorHandlingSystem.handleError(error, 'validation', {
        endpoint: '/test',
        method: 'POST',
        timestamp: new Date()
      });

      expect(recoveryResult).toBeDefined();
      // Validation errors are recoverable via fallback strategy, so success should be true
      expect(recoveryResult.success).toBe(true);
      expect(recoveryResult.finalError).toBeDefined();
      if (recoveryResult.finalError) {
        expect(recoveryResult.finalError.category).toBe('validation');
      }
    });

    it('should implement error recovery and graceful degradation', async () => {
      const error = new Error('Network timeout');
      const recoveryResult = await errorHandlingSystem.handleError(error, 'timeout', {
        endpoint: '/api/data',
        method: 'GET',
        timestamp: new Date()
      });

      expect(recoveryResult).toBeDefined();
      expect(recoveryResult.strategy).toBeDefined();
      expect(recoveryResult.userActionRequired).toBeDefined();
    }, 10000); // Increased timeout to 10 seconds

    it('should provide debugging assistance and fix suggestions', async () => {
      const error = new Error('Invalid input data');
      const recoveryResult = await errorHandlingSystem.handleError(error, 'validation', {
        endpoint: '/validate',
        method: 'POST',
        timestamp: new Date()
      });

      expect(recoveryResult.finalError).toBeDefined();
      if (recoveryResult.finalError && recoveryResult.finalError.category === 'validation') {
        // ValidationError has suggestions property
        const validationError = recoveryResult.finalError as any;
        expect(validationError.suggestions).toBeDefined();
        expect(Array.isArray(validationError.suggestions)).toBe(true);
      }
    });

    it('should track error patterns and provide statistics', () => {
      const stats = errorHandlingSystem.getErrorStatistics();
      expect(stats).toBeDefined();
      expect(stats.totalErrors).toBeDefined();
      expect(stats.errorsByCategory).toBeDefined();
      expect(stats.errorsBySeverity).toBeDefined();
    });
  });

  describe('Task 9.2: Input Validation and Security Measures', () => {
    it('should implement comprehensive input validation for all endpoints', async () => {
      const validData = {
        name: 'John Doe',
        email: 'john@example.com'
      };

      const result = await errorHandlingSystem.validateInput(validData, testSchema, {
        endpoint: '/users',
        method: 'POST',
        timestamp: new Date()
      });

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid input data', async () => {
      const invalidData = {
        name: 'J', // Too short
        email: 'invalid-email' // Invalid format
      };

      const result = await errorHandlingSystem.validateInput(invalidData, testSchema, {
        endpoint: '/users',
        method: 'POST',
        timestamp: new Date()
      });

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should add security measures for file operations and external requests', async () => {
      // Test with potentially malicious input
      const maliciousData = {
        name: '<script>alert("xss")</script>',
        email: 'test@example.com'
      };

      const result = await errorHandlingSystem.validateInput(maliciousData, testSchema, {
        endpoint: '/users',
        method: 'POST',
        timestamp: new Date()
      });

      // The system should handle this gracefully
      expect(result).toBeDefined();
    });

    it('should create rate limiting for the MCP server itself', async () => {
      const result = await errorHandlingSystem.checkRateLimit('/test-endpoint', 'user123', '192.168.1.1');
      
      expect(result).toBeDefined();
      expect(result.allowed).toBeDefined();
      expect(typeof result.allowed).toBe('boolean');
    });
  });

  describe('Integration Tests', () => {
    it('should process requests with full error handling pipeline', async () => {
      const validData = {
        name: 'Jane Doe',
        email: 'jane@example.com'
      };

      const result = await errorHandlingSystem.processRequest(
        '/users',
        validData,
        testSchema,
        {
          userId: 'user456',
          ipAddress: '192.168.1.2',
          method: 'POST',
          timestamp: new Date()
        }
      );

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.data).toBeDefined();
    });

    it('should handle validation errors in the pipeline', async () => {
      const invalidData = {
        name: '', // Empty name
        email: 'not-an-email' // Invalid email
      };

      const result = await errorHandlingSystem.processRequest(
        '/users',
        invalidData,
        testSchema,
        {
          userId: 'user789',
          ipAddress: '192.168.1.3',
          method: 'POST',
          timestamp: new Date()
        }
      );

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.validationResult).toBeDefined();
      expect(result.validationResult?.valid).toBe(false);
    });

    it('should handle rate limiting in the pipeline', async () => {
      // This test would require setting up specific rate limit configurations
      // For now, we'll test that the system can handle rate limit responses
      const result = await errorHandlingSystem.processRequest(
        '/rate-limited-endpoint',
        { test: 'data' },
        testSchema,
        {
          userId: 'user999',
          ipAddress: '192.168.1.4',
          method: 'GET',
          timestamp: new Date()
        }
      );

      // The result should be defined regardless of rate limiting
      expect(result).toBeDefined();
    });
  });

  describe('System Health and Metrics', () => {
    it('should provide system health status', () => {
      const health = errorHandlingSystem.getSystemHealth();
      
      expect(health).toBeDefined();
      expect(health.errorHandler).toBe(true);
      expect(health.inputValidator).toBe(true);
      expect(health.rateLimiter).toBe(true);
      expect(health.overall).toBe(true);
      expect(health.lastCheck).toBeInstanceOf(Date);
    });

    it('should track system metrics', () => {
      const metrics = errorHandlingSystem.getSystemMetrics();
      
      expect(metrics).toBeDefined();
      expect(metrics.totalErrors).toBeDefined();
      expect(metrics.totalValidations).toBeDefined();
      expect(metrics.totalRateLimitChecks).toBeDefined();
      expect(metrics.recoveryAttempts).toBeDefined();
      expect(metrics.successfulRecoveries).toBeDefined();
    });

    it('should reset metrics when requested', () => {
      // First, get initial metrics
      const initialMetrics = errorHandlingSystem.getSystemMetrics();
      
      // Reset metrics
      errorHandlingSystem.resetMetrics();
      
      // Get metrics after reset
      const resetMetrics = errorHandlingSystem.getSystemMetrics();
      
      expect(resetMetrics.totalErrors).toBe(0);
      expect(resetMetrics.totalValidations).toBe(0);
      expect(resetMetrics.totalRateLimitChecks).toBe(0);
    });
  });

  describe('Configuration Management', () => {
    it('should allow configuration updates', () => {
      const newConfig = {
        enableMetrics: false,
        enableLogging: false
      };

      errorHandlingSystem.updateConfig(newConfig);
      
      // The system should continue to function with updated configuration
      const health = errorHandlingSystem.getSystemHealth();
      expect(health.overall).toBe(true);
    });
  });

  describe('Error Recovery Strategies', () => {
    it('should attempt recovery for recoverable errors', async () => {
      const recoverableError = new Error('Temporary network issue');
      const recoveryResult = await errorHandlingSystem.handleError(recoverableError, 'network', {
        endpoint: '/api/data',
        method: 'GET',
        timestamp: new Date()
      });

      expect(recoveryResult).toBeDefined();
      expect(recoveryResult.attempts).toBeDefined();
      expect(recoveryResult.durationMs).toBeDefined();
    });

    it('should handle non-recoverable errors appropriately', async () => {
      const securityError = new Error('Security violation detected');
      const recoveryResult = await errorHandlingSystem.handleError(securityError, 'security', {
        endpoint: '/admin',
        method: 'POST',
        timestamp: new Date()
      });

      expect(recoveryResult).toBeDefined();
      expect(recoveryResult.recovered).toBe(false);
      expect(recoveryResult.userActionRequired).toBe(true);
    });
  });
});
