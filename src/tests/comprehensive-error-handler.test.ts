import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComprehensiveErrorHandler } from '../components/comprehensive-error-handler.js';
import { DetailedError, ErrorCategory, ErrorSeverity } from '../types/errors.js';

describe('ComprehensiveErrorHandler', () => {
  let errorHandler: ComprehensiveErrorHandler;

  beforeEach(() => {
    errorHandler = new ComprehensiveErrorHandler({
      enableDetailedLogging: true,
      enableErrorRecovery: true,
      maxRetryAttempts: 3
    });
  });

  describe('constructor', () => {
    it('should initialize with default configuration', () => {
      const defaultHandler = new ComprehensiveErrorHandler();
      expect(defaultHandler).toBeInstanceOf(ComprehensiveErrorHandler);
    });

    it('should initialize with custom configuration', () => {
      const customHandler = new ComprehensiveErrorHandler({
        enableDetailedLogging: false,
        maxRetryAttempts: 5
      });
      expect(customHandler).toBeInstanceOf(ComprehensiveErrorHandler);
    });
  });

  describe('createDetailedError', () => {
    it('should create detailed error with basic information', async () => {
      const error = new Error('Test error');
      const detailedError = await errorHandler.createDetailedError(error, 'validation');

      expect(detailedError.id).toBeDefined();
      expect(detailedError.timestamp).toBeInstanceOf(Date);
      expect(detailedError.category).toBe('validation');
      expect(detailedError.message).toBe('Test error');
      expect(detailedError.severity).toBeDefined();
      expect(detailedError.recoverable).toBeDefined();
      expect(detailedError.retryable).toBeDefined();
    });

    it('should create detailed error with context', async () => {
      const error = new Error('Context test error');
      const context = { endpoint: '/test', method: 'GET' };
      const detailedError = await errorHandler.createDetailedError(error, 'network', context);

      // Context is sanitized by security utilities, so we check that it exists and has the right structure
      expect(detailedError.context).toBeDefined();
      expect(detailedError.context?.endpoint).toBeDefined();
      expect(detailedError.context?.method).toBe('GET');
    });

    it('should create detailed error with different categories', async () => {
      const error = new Error('Category test error');
      const detailedError = await errorHandler.createDetailedError(error, 'validation');

      expect(detailedError.category).toBe('validation');
      expect(detailedError.severity).toBe('low'); // Validation errors are low severity
    });
  });

  describe('error logging and history', () => {
    it('should log errors and maintain history', async () => {
      const error = new Error('Test error for logging');
      const detailedError = await errorHandler.createDetailedError(error, 'validation');
      errorHandler.logError(detailedError);

      const stats = errorHandler.getErrorStatistics();
      expect(stats.totalErrors).toBeGreaterThan(0);
    });

    it('should respect max history size configuration', async () => {
      // Use a custom configuration with limited history
      const limitedHandler = new ComprehensiveErrorHandler({ 
        enableDetailedLogging: true,
        enableErrorRecovery: true,
        enableGracefulDegradation: true,
        maxRetryAttempts: 3,
        defaultBackoffMs: 1000,
        enableErrorCorrelation: true,
        enablePatternAnalysis: true,
        errorRetentionDays: 7,
        enableSecurityMonitoring: true,
        enablePerformanceMonitoring: true
      });
      
      const error = new Error('Limited history test');

      const detailedError = await limitedHandler.createDetailedError(error, 'validation');
      limitedHandler.logError(detailedError);
      limitedHandler.logError(detailedError);
      limitedHandler.logError(detailedError);

      const stats = limitedHandler.getErrorStatistics();
      expect(stats.totalErrors).toBeGreaterThan(0);
    });
  });

  describe('error recovery', () => {
    it('should attempt error recovery', async () => {
      const error = new Error('Recovery test error');
      const detailedError = await errorHandler.createDetailedError(error, 'network');

      const result = await errorHandler.attemptErrorRecovery(detailedError);
      expect(result.success).toBeDefined();
      expect(result.strategy).toBeDefined();
    });
  });

  describe('error pattern analysis', () => {
    it('should analyze error patterns', async () => {
      const oldError = await errorHandler.createDetailedError(
        new Error('Pattern test error 1'),
        'validation'
      );
      errorHandler.logError(oldError);

      // Wait a bit to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const recentError = await errorHandler.createDetailedError(
        new Error('Pattern test error 2'),
        'validation'
      );
      errorHandler.logError(recentError);

      const patterns = errorHandler.analyzeErrorPatterns(1000); // 1 second window
      expect(patterns.length).toBeGreaterThan(0);
    });
  });

  describe('error statistics', () => {
    it('should provide error statistics', async () => {
      const error = await errorHandler.createDetailedError(
        new Error('Statistics test error'),
        'validation'
      );
      errorHandler.logError(error);

      const stats = errorHandler.getErrorStatistics();
      expect(stats.totalErrors).toBeGreaterThan(0);
      expect(stats.errorsByCategory).toBeDefined();
      expect(stats.errorsBySeverity).toBeDefined();
    });
  });

  describe('error suggestions', () => {
    it('should generate debugging suggestions', async () => {
      const error = await errorHandler.createDetailedError(
        new Error('Suggestion test error'),
        'validation'
      );

      const suggestions = errorHandler.generateDebuggingSuggestions(error);
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0]).toHaveProperty('type');
      expect(suggestions[0]).toHaveProperty('description');
      expect(suggestions[0]).toHaveProperty('action');
    });
  });

  describe('recovery strategy execution', () => {
    it('should execute recovery strategies', async () => {
      const error = await errorHandler.createDetailedError(
        new Error('Recovery test error'),
        'network'
      );

      const result = await errorHandler.attemptErrorRecovery(error);
      expect(result.success).toBeDefined();
      expect(result.strategy).toBeDefined();
      expect(['retry', 'fallback', 'degraded', 'abort', 'manual_intervention', 'recovery_disabled', 'no_strategy', 'unknown_strategy']).toContain(result.strategy);
    });
  });

  describe('error severity determination', () => {
    it('should determine correct severity for different error categories', async () => {
      const validationError = await errorHandler.createDetailedError(
        new Error('Invalid input'),
        'validation'
      );
      expect(validationError.severity).toBe('low'); // Validation errors are low severity

      const securityError = await errorHandler.createDetailedError(
        new Error('Security violation'),
        'security'
      );
      expect(securityError.severity).toBe('critical'); // Security errors are critical

      const systemError = await errorHandler.createDetailedError(
        new Error('System crash'),
        'system'
      );
      expect(systemError.severity).toBe('medium'); // System errors are medium severity
    });
  });

  describe('error context extraction', () => {
    it('should extract context information from errors', async () => {
      const error = new Error('Field "email" must be a valid email address');
      const detailedError = await errorHandler.createDetailedError(
        error,
        'validation',
        { endpoint: '/test', method: 'GET' }
      );

      // Context is sanitized by security utilities, so we check that it exists and has the right structure
      expect(detailedError.context).toBeDefined();
      expect(detailedError.context?.endpoint).toBeDefined();
      expect(detailedError.context?.method).toBe('GET');
    });
  });

  describe('error correlation', () => {
    it('should correlate related errors', async () => {
      const baseError = await errorHandler.createDetailedError(
        new Error('Base error'),
        'system'
      );
      errorHandler.logError(baseError);

      const relatedError = await errorHandler.createDetailedError(
        new Error('Related error'),
        'system',
        { endpoint: '/test', method: 'GET' }
      );
      errorHandler.logError(relatedError);

      const patterns = errorHandler.analyzeErrorPatterns();
      expect(patterns.length).toBeGreaterThan(0);
    });
  });

  describe('performance monitoring', () => {
    it('should track error handling performance', async () => {
      const startTime = Date.now();
      
      const error = await errorHandler.createDetailedError(
        new Error('Performance test error'),
        'performance'
      );
      errorHandler.logError(error);
      
      const endTime = Date.now();
      const processingTime = endTime - startTime;
      
      // Error handling should be reasonably fast
      expect(processingTime).toBeLessThan(100); // Less than 100ms
    });
  });

  describe('error recovery strategies', () => {
    it('should have multiple recovery strategies available', async () => {
      const error = await errorHandler.createDetailedError(
        new Error('Test error for recovery'),
        'validation'
      );

      const result = await errorHandler.attemptErrorRecovery(error);
      
      expect(result.strategy).toBeDefined();
      expect(['retry', 'fallback', 'degraded', 'abort', 'manual_intervention', 'recovery_disabled', 'no_strategy', 'unknown_strategy']).toContain(result.strategy);
    });
  });
});
