// Rate Limiter interface

import { RateLimitConfig } from '../types/execution.js';

export interface RateLimiter {
  /**
   * Check if a request to the endpoint is allowed
   */
  checkLimit(endpoint: string): Promise<boolean>;

  /**
   * Wait until a request to the endpoint is allowed
   */
  waitForAvailability(endpoint: string): Promise<void>;

  /**
   * Update rate limits based on response headers
   */
  updateLimits(endpoint: string, headers: Record<string, string>): void;

  /**
   * Get retry delay for a specific attempt number
   */
  getRetryDelay(attempt: number, strategy?: 'exponential' | 'linear' | 'fixed'): number;

  /**
   * Configure rate limits for an endpoint
   */
  configureEndpoint(endpoint: string, config: RateLimitConfig): void;

  /**
   * Get current rate limit status for an endpoint
   */
  getStatus(endpoint: string): {
    requestsRemaining: number;
    resetTime: Date;
    retryAfter?: number;
  };

  /**
   * Reset rate limits for an endpoint
   */
  resetLimits(endpoint: string): void;

  /**
   * Get global rate limit statistics
   */
  getStatistics(): {
    totalRequests: number;
    throttledRequests: number;
    averageWaitTime: number;
    endpointStats: Map<string, {
      requests: number;
      throttled: number;
      averageWaitTime: number;
    }>;
  };
}