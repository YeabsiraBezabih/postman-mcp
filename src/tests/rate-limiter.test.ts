import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { IntelligentRateLimiter } from '../components/rate-limiter.js';
import { RateLimitConfig } from '../types/execution.js';

describe('IntelligentRateLimiter', () => {
  let rateLimiter: IntelligentRateLimiter;

  beforeEach(() => {
    rateLimiter = new IntelligentRateLimiter();
  });

  afterEach(() => {
    // Clean up any timers
    vi.clearAllTimers();
  });

  describe('Basic Rate Limiting', () => {
    it('should allow requests when no limits are configured', async () => {
      const endpoint = '/api/test';
      
      const canProceed = await rateLimiter.checkLimit(endpoint);
      expect(canProceed).toBe(true);
      
      await rateLimiter.waitForAvailability(endpoint);
      // Should not throw or wait
    });

    it('should enforce per-minute rate limits', async () => {
      const endpoint = '/api/limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 5,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // First 5 requests should be allowed
      for (let i = 0; i < 5; i++) {
        const canProceed = await rateLimiter.checkLimit(endpoint);
        expect(canProceed).toBe(true);
        rateLimiter.recordRequest(endpoint, false, 0);
      }

      // 6th request should be blocked
      const canProceed = await rateLimiter.checkLimit(endpoint);
      expect(canProceed).toBe(false);
    });

    it('should enforce per-second rate limits', async () => {
      const endpoint = '/api/second-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 3,
        requestsPerMinute: 0,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // First 3 requests should be allowed
      for (let i = 0; i < 3; i++) {
        const canProceed = await rateLimiter.checkLimit(endpoint);
        expect(canProceed).toBe(true);
        rateLimiter.recordRequest(endpoint, false, 0);
      }

      // 4th request should be blocked
      const canProceed = await rateLimiter.checkLimit(endpoint);
      expect(canProceed).toBe(false);
    });

    it('should enforce burst limits', async () => {
      const endpoint = '/api/burst-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 0,
        burstLimit: 2,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // First 2 requests should be allowed
      for (let i = 0; i < 2; i++) {
        const canProceed = await rateLimiter.checkLimit(endpoint);
        expect(canProceed).toBe(true);
        rateLimiter.recordRequest(endpoint, false, 0);
      }

      // 3rd request should be blocked
      const canProceed = await rateLimiter.checkLimit(endpoint);
      expect(canProceed).toBe(false);
    });
  });

  describe('Rate Limit Detection from Headers', () => {
    it('should parse x-ratelimit-limit header', () => {
      const endpoint = '/api/header-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const headers = {
        'x-ratelimit-limit': '20'
      };

      rateLimiter.updateLimits(endpoint, headers);

      const status = rateLimiter.getStatus(endpoint);
      expect(status.requestsRemaining).toBe(20);
    });

    it('should parse x-ratelimit-remaining header', () => {
      const endpoint = '/api/remaining-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 100,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const headers = {
        'x-ratelimit-remaining': '75'
      };

      rateLimiter.updateLimits(endpoint, headers);

      const status = rateLimiter.getStatus(endpoint);
      expect(status.requestsRemaining).toBe(75);
    });

    it('should parse retry-after header', () => {
      const endpoint = '/api/retry-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const headers = {
        'retry-after': '30'
      };

      rateLimiter.updateLimits(endpoint, headers);

      const status = rateLimiter.getStatus(endpoint);
      expect(status.retryAfter).toBeDefined();
      expect(status.retryAfter!).toBeGreaterThan(Date.now());
    });

    it('should parse x-ratelimit-reset header', () => {
      const endpoint = '/api/reset-limited';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const resetTime = Date.now() + 60000; // 60 seconds from now in milliseconds
      const headers = {
        'x-ratelimit-reset': Math.floor(resetTime / 1000).toString()
      };

      rateLimiter.updateLimits(endpoint, headers);

      const status = rateLimiter.getStatus(endpoint);
      // Allow for some timing variance - check that it's roughly 60 seconds in the future
      const timeDiff = status.resetTime.getTime() - Date.now();
      expect(timeDiff).toBeGreaterThan(58000);
      expect(timeDiff).toBeLessThan(62000);
    });
  });

  describe('Exponential Backoff and Retry Delays', () => {
    it('should provide exponential backoff delays', () => {
      const endpoint = '/api/backoff';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const delay1 = rateLimiter.getRetryDelay(1, 'exponential');
      const delay2 = rateLimiter.getRetryDelay(2, 'exponential');
      const delay3 = rateLimiter.getRetryDelay(3, 'exponential');

      expect(delay1).toBe(1000); // 1 second
      expect(delay2).toBe(2000); // 2 seconds
      expect(delay3).toBe(4000); // 4 seconds
    });

    it('should provide linear backoff delays', () => {
      const delay1 = rateLimiter.getRetryDelay(1, 'linear');
      const delay2 = rateLimiter.getRetryDelay(2, 'linear');
      const delay3 = rateLimiter.getRetryDelay(3, 'linear');

      expect(delay1).toBe(1000); // 1 second
      expect(delay2).toBe(2000); // 2 seconds
      expect(delay3).toBe(3000); // 3 seconds
    });

    it('should provide fixed backoff delays', () => {
      const delay1 = rateLimiter.getRetryDelay(1, 'fixed');
      const delay2 = rateLimiter.getRetryDelay(2, 'fixed');
      const delay3 = rateLimiter.getRetryDelay(3, 'fixed');

      expect(delay1).toBe(1000); // 1 second
      expect(delay2).toBe(1000); // 1 second
      expect(delay3).toBe(1000); // 1 second
    });

    it('should cap exponential backoff at maximum value', () => {
      const delay10 = rateLimiter.getRetryDelay(10, 'exponential');
      const delay15 = rateLimiter.getRetryDelay(15, 'exponential');

      expect(delay10).toBeLessThanOrEqual(300000); // Max 5 minutes
      expect(delay15).toBeLessThanOrEqual(300000); // Max 5 minutes
    });
  });

  describe('Request Queuing and Throttling', () => {
    it('should queue requests when rate limit is exceeded', async () => {
      const endpoint = '/api/queued';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 1,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // First request should be allowed
      const canProceed1 = await rateLimiter.checkLimit(endpoint);
      expect(canProceed1).toBe(true);
      rateLimiter.recordRequest(endpoint, false, 0);

      // Second request should be blocked
      const canProceed2 = await rateLimiter.checkLimit(endpoint);
      expect(canProceed2).toBe(false);

      // Wait for availability should queue the request
      const waitPromise = rateLimiter.waitForAvailability(endpoint);
      
      // Simulate time passing and rate limit reset
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Manually allow the request by updating the rate limit
      const headers = { 'x-ratelimit-remaining': '1' };
      rateLimiter.updateLimits(endpoint, headers);
      
      // The queued request should now proceed
      await waitPromise;
    });

    it('should respect retry-after header when waiting', async () => {
      const endpoint = '/api/retry-wait';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // Set retry-after to 200ms from now
      const headers = {
        'retry-after': '0.2'
      };
      rateLimiter.updateLimits(endpoint, headers);

      // Mock the sleep function to avoid actual waiting
      const originalSleep = rateLimiter['sleep'];
      let sleepCalled = false;
      rateLimiter['sleep'] = async (ms: number) => {
        sleepCalled = true;
        expect(ms).toBeGreaterThanOrEqual(180);
        expect(ms).toBeLessThanOrEqual(220);
      };

      await rateLimiter.waitForAvailability(endpoint);
      
      expect(sleepCalled).toBe(true);
      
      // Restore original sleep function
      rateLimiter['sleep'] = originalSleep;
    });
  });

  describe('Rate Limit Status and Statistics', () => {
    it('should provide accurate rate limit status', () => {
      const endpoint = '/api/status';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const initialStatus = rateLimiter.getStatus(endpoint);
      expect(initialStatus.requestsRemaining).toBe(10);
      expect(initialStatus.resetTime).toBeInstanceOf(Date);

      // Make some requests
      rateLimiter.recordRequest(endpoint, false, 0);
      rateLimiter.recordRequest(endpoint, false, 0);

      const updatedStatus = rateLimiter.getStatus(endpoint);
      expect(updatedStatus.requestsRemaining).toBe(8);
    });

    it('should provide global statistics', () => {
      const endpoint1 = '/api/stats1';
      const endpoint2 = '/api/stats2';
      
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint1, config);
      rateLimiter.configureEndpoint(endpoint2, config);

      // Record some requests
      rateLimiter.recordRequest(endpoint1, false, 50);
      rateLimiter.recordRequest(endpoint1, false, 100);
      rateLimiter.recordRequest(endpoint2, false, 75);

      const stats = rateLimiter.getStatistics();
      
      expect(stats.totalRequests).toBe(3);
      expect(stats.throttledRequests).toBe(0);
      expect(stats.endpointStats.size).toBe(2);
      
      const endpoint1Stats = stats.endpointStats.get(endpoint1);
      expect(endpoint1Stats?.requests).toBe(2);
      expect(endpoint1Stats?.throttled).toBe(0);
      expect(endpoint1Stats?.totalWaitTime).toBe(150);
    });
  });

  describe('Rate Limit Configuration and Management', () => {
    it('should configure endpoints with custom limits', () => {
      const endpoint = '/api/custom';
      const config: RateLimitConfig = {
        requestsPerSecond: 5,
        requestsPerMinute: 100,
        burstLimit: 10,
        backoffStrategy: 'linear'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const status = rateLimiter.getStatus(endpoint);
      expect(status.requestsRemaining).toBe(100);
    });

    it('should reset rate limits for endpoints', () => {
      const endpoint = '/api/reset';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 5,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // Make some requests
      rateLimiter.recordRequest(endpoint, false, 0);
      rateLimiter.recordRequest(endpoint, false, 0);

      const beforeReset = rateLimiter.getStatus(endpoint);
      expect(beforeReset.requestsRemaining).toBe(3);

      // Reset limits
      rateLimiter.resetLimits(endpoint);

      const afterReset = rateLimiter.getStatus(endpoint);
      expect(afterReset.requestsRemaining).toBe(5);
    });

    it('should handle multiple endpoints independently', () => {
      const endpoint1 = '/api/endpoint1';
      const endpoint2 = '/api/endpoint2';
      
      const config1: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 5,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      const config2: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'linear'
      };

      rateLimiter.configureEndpoint(endpoint1, config1);
      rateLimiter.configureEndpoint(endpoint2, config2);

      const status1 = rateLimiter.getStatus(endpoint1);
      const status2 = rateLimiter.getStatus(endpoint2);

      expect(status1.requestsRemaining).toBe(5);
      expect(status2.requestsRemaining).toBe(10);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle malformed rate limit headers gracefully', () => {
      const endpoint = '/api/malformed';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const malformedHeaders = {
        'x-ratelimit-limit': 'invalid',
        'x-ratelimit-remaining': 'not-a-number',
        'retry-after': 'malformed'
      };

      // Should not throw errors
      expect(() => {
        rateLimiter.updateLimits(endpoint, malformedHeaders);
      }).not.toThrow();

      // Should maintain original configuration
      const status = rateLimiter.getStatus(endpoint);
      expect(status.requestsRemaining).toBe(10);
    });

    it('should handle concurrent rate limit checks', async () => {
      const endpoint = '/api/concurrent';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 5,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // Make multiple concurrent checks
      const promises = Array.from({ length: 10 }, () => rateLimiter.checkLimit(endpoint));
      const results = await Promise.all(promises);

      // All should be true since checkLimit doesn't increment the counter
      // Only recordRequest does that
      const trueCount = results.filter(r => r).length;
      const falseCount = results.filter(r => !r).length;

      expect(trueCount).toBe(10);
      expect(falseCount).toBe(0);
    });

    it('should handle rapid rate limit updates', () => {
      const endpoint = '/api/rapid';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 10,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      // Rapidly update rate limits
      for (let i = 0; i < 100; i++) {
        const headers = {
          'x-ratelimit-remaining': (10 - i).toString()
        };
        rateLimiter.updateLimits(endpoint, headers);
      }

      // Should handle without errors
      const status = rateLimiter.getStatus(endpoint);
      expect(status.requestsRemaining).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle large numbers of endpoints efficiently', () => {
      const startTime = Date.now();
      
      // Configure 1000 endpoints
      for (let i = 0; i < 1000; i++) {
        const endpoint = `/api/endpoint${i}`;
        const config: RateLimitConfig = {
          requestsPerSecond: 0,
          requestsPerMinute: 10,
          burstLimit: 0,
          backoffStrategy: 'exponential'
        };
        
        rateLimiter.configureEndpoint(endpoint, config);
      }

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete in reasonable time (less than 100ms)
      expect(duration).toBeLessThan(100);
    });

    it('should handle high-frequency rate limit checks', async () => {
      const endpoint = '/api/high-freq';
      const config: RateLimitConfig = {
        requestsPerSecond: 0,
        requestsPerMinute: 1000,
        burstLimit: 0,
        backoffStrategy: 'exponential'
      };

      rateLimiter.configureEndpoint(endpoint, config);

      const startTime = Date.now();
      
      // Perform 1000 rate limit checks
      for (let i = 0; i < 1000; i++) {
        await rateLimiter.checkLimit(endpoint);
        rateLimiter.recordRequest(endpoint, false, 0);
      }

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete in reasonable time (less than 500ms)
      expect(duration).toBeLessThan(500);
    });
  });
});
