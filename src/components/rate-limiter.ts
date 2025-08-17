// Intelligent Rate Limiter implementation

import { RateLimiter } from '../interfaces/rate-limiter.js';
import { RateLimitConfig } from '../types/execution.js';

interface EndpointRateLimit {
  config: RateLimitConfig;
  currentRequests: number;
  lastResetTime: Date;
  retryAfter?: number;
  waitQueue: Array<{
    resolve: () => void;
    reject: (error: Error) => void;
    timestamp: Date;
  }>;
}

interface RateLimitHeaders {
  'x-ratelimit-limit'?: string;
  'x-ratelimit-remaining'?: string;
  'x-ratelimit-reset'?: string;
  'retry-after'?: string;
  'x-ratelimit-reset-time'?: string;
}

export class IntelligentRateLimiter implements RateLimiter {
  private endpointLimits: Map<string, EndpointRateLimit> = new Map();
  private globalStats = {
    totalRequests: 0,
    throttledRequests: 0,
    totalWaitTime: 0,
    endpointStats: new Map<string, {
      requests: number;
      throttled: number;
      totalWaitTime: number;
    }>()
  };

  constructor() {
    // Set up periodic cleanup of expired rate limits
    setInterval(() => this.cleanupExpiredLimits(), 60000); // Every minute
  }

  /**
   * Check if a request to the endpoint is allowed
   */
  async checkLimit(endpoint: string): Promise<boolean> {
    const limit = this.endpointLimits.get(endpoint);
    if (!limit) return true; // No limits configured

    // Check if we're within the rate limits
    const now = new Date();
    const timeSinceReset = now.getTime() - limit.lastResetTime.getTime();
    
    // Reset counters if we've passed the reset time
    if (timeSinceReset >= 60000) { // 1 minute
      limit.currentRequests = 0;
      limit.lastResetTime = now;
    }

    // Check per-second limit
    if (limit.config.requestsPerSecond > 0) {
      const requestsThisSecond = this.getRequestsInTimeWindow(endpoint, 1000);
      if (requestsThisSecond >= limit.config.requestsPerSecond) {
        return false;
      }
    }

    // Check per-minute limit
    if (limit.config.requestsPerMinute > 0) {
      if (limit.currentRequests >= limit.config.requestsPerMinute) {
        return false;
      }
    }

    // Check burst limit
    if (limit.config.burstLimit > 0) {
      const requestsInLastSecond = this.getRequestsInTimeWindow(endpoint, 1000);
      if (requestsInLastSecond >= limit.config.burstLimit) {
        return false;
      }
    }

    return true;
  }

  /**
   * Wait until a request to the endpoint is allowed
   */
  async waitForAvailability(endpoint: string): Promise<void> {
    const limit = this.endpointLimits.get(endpoint);
    if (!limit) return;

    // Check if we have a retry-after time set
    if (limit.retryAfter && limit.retryAfter > Date.now()) {
      const waitTime = limit.retryAfter - Date.now();
      await this.sleep(waitTime);
      // Clear the retry-after after waiting
      limit.retryAfter = undefined;
      return;
    }

    // Check if we can proceed immediately
    if (await this.checkLimit(endpoint)) {
      return;
    }

    // Record that this request was throttled
    this.recordThrottledRequest(endpoint, 0);

    // Add to wait queue and wait
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      limit.waitQueue.push({
        resolve: () => {
          const waitTime = Date.now() - startTime;
          this.recordThrottledRequest(endpoint, waitTime);
          resolve();
        },
        reject,
        timestamp: new Date()
      });

      // Process queue after a short delay
      setTimeout(() => this.processQueue(endpoint), 100);
    });
  }

  /**
   * Update rate limits based on response headers
   */
  updateLimits(endpoint: string, headers: Record<string, string>): void {
    const limit = this.endpointLimits.get(endpoint);
    if (!limit) return;

    const rateLimitHeaders = headers as RateLimitHeaders;
    
    // Parse rate limit headers
    if (rateLimitHeaders['x-ratelimit-limit']) {
      const limitValue = parseInt(rateLimitHeaders['x-ratelimit-limit']);
      if (!isNaN(limitValue)) {
        limit.config.requestsPerMinute = limitValue;
      }
    }

    if (rateLimitHeaders['x-ratelimit-remaining']) {
      const remaining = parseInt(rateLimitHeaders['x-ratelimit-remaining']);
      if (!isNaN(remaining)) {
        limit.currentRequests = Math.max(0, limit.config.requestsPerMinute - remaining);
      }
    }

    if (rateLimitHeaders['x-ratelimit-reset'] || rateLimitHeaders['x-ratelimit-reset-time']) {
      const resetTime = rateLimitHeaders['x-ratelimit-reset-time'] || 
                       rateLimitHeaders['x-ratelimit-reset'];
      if (resetTime) {
        const resetTimestamp = parseInt(resetTime);
        if (!isNaN(resetTimestamp)) {
          // If it's a Unix timestamp, convert to Date
          if (resetTimestamp > 1000000000000) { // If it's already in milliseconds
            limit.lastResetTime = new Date(resetTimestamp);
          } else {
            // It's a Unix timestamp in seconds, convert to milliseconds
            limit.lastResetTime = new Date(resetTimestamp * 1000);
          }
        }
      }
    }

    // Handle retry-after header
    if (rateLimitHeaders['retry-after']) {
      const retryAfter = parseFloat(rateLimitHeaders['retry-after']);
      if (!isNaN(retryAfter)) {
        limit.retryAfter = Date.now() + (retryAfter * 1000);
      }
    }

    // Update global statistics
    this.updateGlobalStats(endpoint, false);
  }

  /**
   * Get retry delay for a specific attempt number
   */
  getRetryDelay(attempt: number, strategy: 'exponential' | 'linear' | 'fixed' = 'exponential'): number {
    const baseDelay = 1000; // 1 second base delay
    
    switch (strategy) {
      case 'exponential':
        // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s, 64s, 128s, 256s, 512s
        return Math.min(baseDelay * Math.pow(2, attempt - 1), 300000); // Max 5 minutes
      
      case 'linear':
        // Linear backoff: 1s, 2s, 3s, 4s, 5s, 6s, 7s, 8s, 9s, 10s
        return Math.min(baseDelay * attempt, 60000); // Max 1 minute
      
      case 'fixed':
        // Fixed delay: always 1s
        return baseDelay;
      
      default:
        return baseDelay;
    }
  }

  /**
   * Configure rate limits for an endpoint
   */
  configureEndpoint(endpoint: string, config: RateLimitConfig): void {
    this.endpointLimits.set(endpoint, {
      config,
      currentRequests: 0,
      lastResetTime: new Date(),
      retryAfter: undefined,
      waitQueue: []
    });

    // Initialize global stats for this endpoint
    if (!this.globalStats.endpointStats.has(endpoint)) {
      this.globalStats.endpointStats.set(endpoint, {
        requests: 0,
        throttled: 0,
        totalWaitTime: 0
      });
    }
  }

  /**
   * Get current rate limit status for an endpoint
   */
  getStatus(endpoint: string): {
    requestsRemaining: number;
    resetTime: Date;
    retryAfter?: number;
  } {
    const limit = this.endpointLimits.get(endpoint);
    if (!limit) {
      return {
        requestsRemaining: Infinity,
        resetTime: new Date(),
        retryAfter: undefined
      };
    }

    const now = new Date();
    const timeSinceReset = now.getTime() - limit.lastResetTime.getTime();
    
    // If we have a custom reset time from headers, use it
    if (timeSinceReset < 0) {
      // The reset time is in the future (set by headers)
      return {
        requestsRemaining: Math.max(0, limit.config.requestsPerMinute - limit.currentRequests),
        resetTime: limit.lastResetTime,
        retryAfter: limit.retryAfter
      };
    }
    
    if (timeSinceReset >= 60000) { // 1 minute
      return {
        requestsRemaining: limit.config.requestsPerMinute,
        resetTime: new Date(limit.lastResetTime.getTime() + 60000),
        retryAfter: limit.retryAfter
      };
    }

    return {
      requestsRemaining: Math.max(0, limit.config.requestsPerMinute - limit.currentRequests),
      resetTime: new Date(limit.lastResetTime.getTime() + 60000),
      retryAfter: limit.retryAfter
    };
  }

  /**
   * Reset rate limits for an endpoint
   */
  resetLimits(endpoint: string): void {
    const limit = this.endpointLimits.get(endpoint);
    if (limit) {
      limit.currentRequests = 0;
      limit.lastResetTime = new Date();
      limit.retryAfter = undefined;
      
      // Clear wait queue
      limit.waitQueue.forEach(item => {
        item.reject(new Error('Rate limits reset'));
      });
      limit.waitQueue = [];
    }
  }

  /**
   * Get global rate limit statistics
   */
  getStatistics(): {
    totalRequests: number;
    throttledRequests: number;
    totalWaitTime: number;
    endpointStats: Map<string, {
      requests: number;
      throttled: number;
      totalWaitTime: number;
    }>;
  } {
    const endpointStats = new Map();
    
    for (const [endpoint, stats] of this.globalStats.endpointStats) {
      endpointStats.set(endpoint, {
        requests: stats.requests,
        throttled: stats.throttled,
        totalWaitTime: stats.totalWaitTime
      });
    }

    return {
      totalRequests: this.globalStats.totalRequests,
      throttledRequests: this.globalStats.throttledRequests,
      totalWaitTime: this.globalStats.totalWaitTime,
      endpointStats
    };
  }

  /**
   * Record a request execution (called by request executor)
   */
  recordRequest(endpoint: string, wasThrottled: boolean, waitTime: number): void {
    this.globalStats.totalRequests++;
    
    if (wasThrottled) {
      this.globalStats.throttledRequests++;
    }
    
    this.globalStats.totalWaitTime += waitTime;

    const endpointStats = this.globalStats.endpointStats.get(endpoint);
    if (endpointStats) {
      endpointStats.requests++;
      if (wasThrottled) {
        endpointStats.throttled++;
      }
      endpointStats.totalWaitTime += waitTime;
    }

    // Update current request count for the endpoint
    const limit = this.endpointLimits.get(endpoint);
    if (limit) {
      limit.currentRequests++;
    }
  }

  /**
   * Record a throttled request (called by waitForAvailability)
   */
  recordThrottledRequest(endpoint: string, waitTime: number): void {
    this.globalStats.totalRequests++;
    this.globalStats.throttledRequests++;
    this.globalStats.totalWaitTime += waitTime;

    const endpointStats = this.globalStats.endpointStats.get(endpoint);
    if (endpointStats) {
      endpointStats.requests++;
      endpointStats.throttled++;
      endpointStats.totalWaitTime += waitTime;
    }
  }

  // Private helper methods

  private getRequestsInTimeWindow(endpoint: string, windowMs: number): number {
    // This is a simplified implementation
    // In a production system, you might want to use a more sophisticated
    // sliding window algorithm with Redis or similar
    const limit = this.endpointLimits.get(endpoint);
    if (!limit) return 0;

    const now = new Date();
    const timeSinceReset = now.getTime() - limit.lastResetTime.getTime();
    
    if (windowMs === 1000) { // 1 second window
      // For per-second limits, we'll use a simple counter that resets every second
      if (timeSinceReset >= 1000) {
        return 0;
      }
      // Use a more granular counter for per-second limits
      return Math.min(limit.currentRequests, limit.config.requestsPerSecond || limit.currentRequests);
    }
    
    return limit.currentRequests;
  }

  private async processQueue(endpoint: string): Promise<void> {
    const limit = this.endpointLimits.get(endpoint);
    if (!limit || limit.waitQueue.length === 0) return;

    // Check if we can process any queued requests
    while (limit.waitQueue.length > 0 && await this.checkLimit(endpoint)) {
      const queuedRequest = limit.waitQueue.shift();
      if (queuedRequest) {
        queuedRequest.resolve();
      }
    }
  }

  private cleanupExpiredLimits(): void {
    const now = new Date();
    
    for (const [endpoint, limit] of this.endpointLimits) {
      // Clean up endpoints that haven't been used in the last hour
      const timeSinceLastReset = now.getTime() - limit.lastResetTime.getTime();
      if (timeSinceLastReset > 3600000) { // 1 hour
        this.endpointLimits.delete(endpoint);
        this.globalStats.endpointStats.delete(endpoint);
      }
    }
  }

  private updateGlobalStats(endpoint: string, wasThrottled: boolean): void {
    const endpointStats = this.globalStats.endpointStats.get(endpoint);
    if (endpointStats) {
      if (wasThrottled) {
        endpointStats.throttled++;
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
