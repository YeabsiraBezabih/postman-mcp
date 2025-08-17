// MCP Server Rate Limiter for the enhanced MCP Postman server
// Implements task 9.2: Create rate limiting for the MCP server itself



export interface MCPRateLimitConfig {
  // General rate limiting
  enableRateLimiting: boolean;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  
  // Burst protection
  maxBurstRequests: number;
  burstTimeWindow: number; // in milliseconds
  
  // Per-endpoint limits
  endpointLimits: Map<string, EndpointLimit>;
  
  // Per-user limits
  userLimits: Map<string, UserLimit>;
  
  // IP-based limits
  ipLimits: Map<string, IPLimit>;
  
  // Rate limiting strategies
  strategy: 'token_bucket' | 'leaky_bucket' | 'fixed_window' | 'sliding_window';
  
  // Response headers
  includeRateLimitHeaders: boolean;
  includeRetryAfterHeader: boolean;
  
  // Blocking behavior
  blockOnLimitExceeded: boolean;
  return429OnLimitExceeded: boolean;
  
  // Monitoring and logging
  logRateLimitViolations: boolean;
  enableMetrics: boolean;
  
  // Cleanup settings
  cleanupInterval: number; // in milliseconds
  maxStoredEntries: number;
}

export interface EndpointLimit {
  endpoint: string;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  maxBurstRequests: number;
  burstTimeWindow: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface UserLimit {
  userId: string;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  maxBurstRequests: number;
  burstTimeWindow: number;
  isPremium: boolean;
  customLimits?: Record<string, number>;
}

export interface IPLimit {
  ipAddress: string;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  maxBurstRequests: number;
  burstTimeWindow: number;
  isWhitelisted: boolean;
  isBlacklisted: boolean;
  blacklistReason?: string;
  blacklistExpiry?: Date;
}

export interface RateLimitInfo {
  endpoint: string;
  userId?: string;
  ipAddress?: string;
  currentRequests: number;
  limit: number;
  timeWindow: number;
  resetTime: Date;
  remainingRequests: number;
  exceeded: boolean;
  retryAfter?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limitInfo: RateLimitInfo;
  headers: Record<string, string>;
  blocked: boolean;
  reason?: string;
  suggestions?: string[];
}

export interface RateLimitMetrics {
  totalRequests: number;
  blockedRequests: number;
  rateLimitViolations: number;
  averageResponseTime: number;
  endpoints: Map<string, EndpointMetrics>;
  users: Map<string, UserMetrics>;
  ips: Map<string, IPMetrics>;
  timestamp: Date;
}

export interface EndpointMetrics {
  endpoint: string;
  requestCount: number;
  blockedCount: number;
  averageResponseTime: number;
  lastRequestTime: Date;
}

export interface UserMetrics {
  userId: string;
  requestCount: number;
  blockedCount: number;
  averageResponseTime: number;
  lastRequestTime: Date;
}

export interface IPMetrics {
  ipAddress: string;
  requestCount: number;
  blockedCount: number;
  averageResponseTime: number;
  lastRequestTime: Date;
}

export class MCPServerRateLimiter {
  private config: MCPRateLimitConfig;
  private requestCounters: Map<string, RequestCounter> = new Map();
  private burstCounters: Map<string, BurstCounter> = new Map();
  private metrics: RateLimitMetrics;
  private cleanupTimer?: any;

  constructor(config?: Partial<MCPRateLimitConfig>) {
    this.config = {
      enableRateLimiting: true,
      maxRequestsPerMinute: 1000,
      maxRequestsPerHour: 50000,
      maxRequestsPerDay: 1000000,
      maxBurstRequests: 100,
      burstTimeWindow: 1000, // 1 second
      endpointLimits: new Map(),
      userLimits: new Map(),
      ipLimits: new Map(),
      strategy: 'sliding_window',
      includeRateLimitHeaders: true,
      includeRetryAfterHeader: true,
      blockOnLimitExceeded: false,
      return429OnLimitExceeded: true,
      logRateLimitViolations: true,
      enableMetrics: true,
      cleanupInterval: 60000, // 1 minute
      maxStoredEntries: 10000,
      ...config
    };

    this.metrics = {
      totalRequests: 0,
      blockedRequests: 0,
      rateLimitViolations: 0,
      averageResponseTime: 0,
      endpoints: new Map(),
      users: new Map(),
      ips: new Map(),
      timestamp: new Date()
    };

    this.startCleanupTimer();
  }

  /**
   * Check if a request is allowed based on rate limiting rules
   */
  async checkRateLimit(
    endpoint: string,
    userId?: string,
    ipAddress?: string
  ): Promise<RateLimitResult> {
    if (!this.config.enableRateLimiting) {
      return {
        allowed: true,
        limitInfo: this.createDefaultLimitInfo(endpoint, userId, ipAddress),
        headers: {},
        blocked: false
      };
    }

    const now = Date.now();

    try {
      // Check endpoint limits
      const endpointLimit = this.config.endpointLimits.get(endpoint);
      if (endpointLimit) {
        const endpointResult = this.checkEndpointLimit(endpointLimit, now);
        if (!endpointResult.allowed) {
          return this.createRateLimitResult(endpointResult, endpoint, userId, ipAddress, now);
        }
      }

      // Check user limits
      if (userId) {
        const userLimit = this.config.userLimits.get(userId);
        if (userLimit) {
          const userResult = this.checkUserLimit(userLimit, userId, now);
          if (!userResult.allowed) {
            return this.createRateLimitResult(userResult, endpoint, userId, ipAddress, now);
          }
        }
      }

      // Check IP limits
      if (ipAddress) {
        const ipLimit = this.config.ipLimits.get(ipAddress);
        if (ipLimit) {
          if (ipLimit.isBlacklisted) {
            return {
              allowed: false,
              limitInfo: this.createDefaultLimitInfo(endpoint, userId, ipAddress),
              headers: {},
              blocked: true,
              reason: 'IP address is blacklisted',
              suggestions: ['Contact support to remove blacklist']
            };
          }

          const ipResult = this.checkIPLimit(ipLimit, ipAddress, now);
          if (!ipResult.allowed) {
            return this.createRateLimitResult(ipResult, endpoint, userId, ipAddress, now);
          }
        }
      }

      // Check global limits
      const globalResult = this.checkGlobalLimits(endpoint, userId, ipAddress, now);
      if (!globalResult.allowed) {
        return this.createRateLimitResult(globalResult, endpoint, userId, ipAddress, now);
      }

      // Check burst limits
      const burstResult = this.checkBurstLimits(endpoint, userId, ipAddress, now);
      if (!burstResult.allowed) {
        return this.createRateLimitResult(burstResult, endpoint, userId, ipAddress, now);
      }

      // Request is allowed, update counters
      this.updateCounters(endpoint, userId, ipAddress, now);
      this.updateMetrics(endpoint, userId, ipAddress, now);

      return {
        allowed: true,
        limitInfo: this.createLimitInfo(endpoint, userId, ipAddress, now),
        headers: this.createRateLimitHeaders(endpoint, userId, ipAddress, now),
        blocked: false
      };

    } catch (error) {
      // Log error and allow request (fail open)
      if (this.config.logRateLimitViolations) {
        console.error('Rate limiting error:', error);
      }

      return {
        allowed: true,
        limitInfo: this.createDefaultLimitInfo(endpoint, userId, ipAddress),
        headers: {},
        blocked: false
      };
    }
  }

  /**
   * Check endpoint-specific rate limits
   */
  private checkEndpointLimit(
    limit: EndpointLimit,
    now: number
  ): { allowed: boolean; limitInfo: RateLimitInfo } {
    const key = `endpoint:${limit.endpoint}`;
    const counter = this.getOrCreateCounter(key);

    // Check per-minute limit
    const minuteLimit = limit.maxRequestsPerMinute;
    const minuteCount = this.getCountInWindow(counter, now, 60 * 1000);
    
    if (minuteCount >= minuteLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: limit.endpoint,
          currentRequests: minuteCount,
          limit: minuteLimit,
          timeWindow: 60 * 1000,
          resetTime: new Date(now + 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 60
        }
      };
    }

    // Check per-hour limit
    const hourLimit = limit.maxRequestsPerHour;
    const hourCount = this.getCountInWindow(counter, now, 60 * 60 * 1000);
    
    if (hourCount >= hourLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: limit.endpoint,
          currentRequests: hourCount,
          limit: hourLimit,
          timeWindow: 60 * 60 * 1000,
          resetTime: new Date(now + 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 3600
        }
      };
    }

    // Check per-day limit
    const dayLimit = limit.maxRequestsPerDay;
    const dayCount = this.getCountInWindow(counter, now, 24 * 60 * 60 * 1000);
    
    if (dayCount >= dayLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: limit.endpoint,
          currentRequests: dayCount,
          limit: dayLimit,
          timeWindow: 24 * 60 * 60 * 1000,
          resetTime: new Date(now + 24 * 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 86400
        }
      };
    }

    return {
      allowed: true,
      limitInfo: {
        endpoint: limit.endpoint,
        currentRequests: minuteCount,
        limit: minuteLimit,
        timeWindow: 60 * 1000,
        resetTime: new Date(now + 60 * 1000),
        remainingRequests: minuteLimit - minuteCount,
        exceeded: false
      }
    };
  }

  /**
   * Check user-specific rate limits
   */
  private checkUserLimit(
    limit: UserLimit,
    userId: string,
    now: number
  ): { allowed: boolean; limitInfo: RateLimitInfo } {
    const key = `user:${userId}`;
    const counter = this.getOrCreateCounter(key);

    // Check per-minute limit
    const minuteLimit = limit.maxRequestsPerMinute;
    const minuteCount = this.getCountInWindow(counter, now, 60 * 1000);
    
    if (minuteCount >= minuteLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'user',
          userId,
          currentRequests: minuteCount,
          limit: minuteLimit,
          timeWindow: 60 * 1000,
          resetTime: new Date(now + 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 60
        }
      };
    }

    // Check per-hour limit
    const hourLimit = limit.maxRequestsPerHour;
    const hourCount = this.getCountInWindow(counter, now, 60 * 60 * 1000);
    
    if (hourCount >= hourLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'user',
          userId,
          currentRequests: hourCount,
          limit: hourLimit,
          timeWindow: 60 * 60 * 1000,
          resetTime: new Date(now + 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 3600
        }
      };
    }

    // Check per-day limit
    const dayLimit = limit.maxRequestsPerDay;
    const dayCount = this.getCountInWindow(counter, now, 24 * 60 * 60 * 1000);
    
    if (dayCount >= dayLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'user',
          userId,
          currentRequests: dayCount,
          limit: dayLimit,
          timeWindow: 24 * 60 * 60 * 1000,
          resetTime: new Date(now + 24 * 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 86400
        }
      };
    }

    return {
      allowed: true,
      limitInfo: {
        endpoint: 'user',
        userId,
        currentRequests: minuteCount,
        limit: minuteLimit,
        timeWindow: 60 * 1000,
        resetTime: new Date(now + 60 * 1000),
        remainingRequests: minuteLimit - minuteCount,
        exceeded: false
      }
    };
  }

  /**
   * Check IP-specific rate limits
   */
  private checkIPLimit(
    limit: IPLimit,
    ipAddress: string,
    now: number
  ): { allowed: boolean; limitInfo: RateLimitInfo } {
    const key = `ip:${ipAddress}`;
    const counter = this.getOrCreateCounter(key);

    // Check per-minute limit
    const minuteLimit = limit.maxRequestsPerMinute;
    const minuteCount = this.getCountInWindow(counter, now, 60 * 1000);
    
    if (minuteCount >= minuteLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'ip',
          ipAddress,
          currentRequests: minuteCount,
          limit: minuteLimit,
          timeWindow: 60 * 1000,
          resetTime: new Date(now + 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 60
        }
      };
    }

    // Check per-hour limit
    const hourLimit = limit.maxRequestsPerHour;
    const hourCount = this.getCountInWindow(counter, now, 60 * 60 * 1000);
    
    if (hourCount >= hourLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'ip',
          ipAddress,
          currentRequests: hourCount,
          limit: hourLimit,
          timeWindow: 60 * 60 * 1000,
          resetTime: new Date(now + 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 3600
        }
      };
    }

    // Check per-day limit
    const dayLimit = limit.maxRequestsPerDay;
    const dayCount = this.getCountInWindow(counter, now, 24 * 60 * 60 * 1000);
    
    if (dayCount >= dayLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'ip',
          ipAddress,
          currentRequests: dayCount,
          limit: dayLimit,
          timeWindow: 24 * 60 * 60 * 1000,
          resetTime: new Date(now + 24 * 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 86400
        }
      };
    }

    return {
      allowed: true,
      limitInfo: {
        endpoint: 'ip',
        ipAddress,
        currentRequests: minuteCount,
        limit: minuteLimit,
        timeWindow: 60 * 1000,
        resetTime: new Date(now + 60 * 1000),
        remainingRequests: minuteLimit - minuteCount,
        exceeded: false
      }
    };
  }

  /**
   * Check global rate limits
   */
  private checkGlobalLimits(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): { allowed: boolean; limitInfo: RateLimitInfo } {
    const key = 'global';
    const counter = this.getOrCreateCounter(key);
    const currentNow = now || Date.now();

    // Check per-minute limit
    const minuteLimit = this.config.maxRequestsPerMinute;
    const minuteCount = this.getCountInWindow(counter, currentNow, 60 * 1000);
    
    if (minuteCount >= minuteLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'global',
          currentRequests: minuteCount,
          limit: minuteLimit,
          timeWindow: 60 * 1000,
          resetTime: new Date(currentNow + 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 60
        }
      };
    }

    // Check per-hour limit
    const hourLimit = this.config.maxRequestsPerHour;
    const hourCount = this.getCountInWindow(counter, currentNow, 60 * 60 * 1000);
    
    if (hourCount >= hourLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'global',
          currentRequests: hourCount,
          limit: hourLimit,
          timeWindow: 60 * 60 * 1000,
          resetTime: new Date(currentNow + 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 3600
        }
      };
    }

    // Check per-day limit
    const dayLimit = this.config.maxRequestsPerDay;
    const dayCount = this.getCountInWindow(counter, currentNow, 24 * 60 * 60 * 1000);
    
    if (dayCount >= dayLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'global',
          currentRequests: dayCount,
          limit: dayLimit,
          timeWindow: 24 * 60 * 60 * 1000,
          resetTime: new Date(currentNow + 24 * 60 * 60 * 1000),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: 86400
        }
      };
    }

    return {
      allowed: true,
      limitInfo: {
        endpoint: 'global',
        currentRequests: minuteCount,
        limit: minuteLimit,
        timeWindow: 60 * 1000,
        resetTime: new Date(currentNow + 60 * 1000),
        remainingRequests: minuteLimit - minuteCount,
        exceeded: false
      }
    };
  }

  /**
   * Check burst rate limits
   */
  private checkBurstLimits(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): { allowed: boolean; limitInfo: RateLimitInfo } {
    const key = `burst:${endpoint}:${userId || 'anonymous'}:${ipAddress || 'unknown'}`;
    const counter = this.getOrCreateBurstCounter(key);
    const currentNow = now || Date.now();

    const burstLimit = this.config.maxBurstRequests;
    const burstWindow = this.config.burstTimeWindow;
    const burstCount = this.getBurstCount(counter, currentNow, burstWindow);

    if (burstCount >= burstLimit) {
      return {
        allowed: false,
        limitInfo: {
          endpoint: 'burst',
          currentRequests: burstCount,
          limit: burstLimit,
          timeWindow: burstWindow,
          resetTime: new Date(currentNow + burstWindow),
          remainingRequests: 0,
          exceeded: true,
          retryAfter: Math.ceil(burstWindow / 1000)
        }
      };
    }

    return {
      allowed: true,
      limitInfo: {
        endpoint: 'burst',
        currentRequests: burstCount,
        limit: burstLimit,
        timeWindow: burstWindow,
        resetTime: new Date(currentNow + burstWindow),
        remainingRequests: burstLimit - burstCount,
        exceeded: false
      }
    };
  }

  /**
   * Create rate limit result
   */
  private createRateLimitResult(
    checkResult: { allowed: boolean; limitInfo: RateLimitInfo },
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): RateLimitResult {
    const currentNow = now || Date.now();

    if (this.config.logRateLimitViolations) {
      console.warn(`Rate limit exceeded for ${endpoint}`, {
        userId,
        ipAddress,
        limitInfo: checkResult.limitInfo
      });
    }

    this.metrics.rateLimitViolations++;

    const headers = this.createRateLimitHeaders(endpoint, userId, ipAddress, currentNow);
    
    if (this.config.return429OnLimitExceeded) {
      headers['Retry-After'] = checkResult.limitInfo.retryAfter?.toString() || '60';
    }

    return {
      allowed: false,
      limitInfo: checkResult.limitInfo,
      headers,
      blocked: this.config.blockOnLimitExceeded,
      reason: 'Rate limit exceeded',
      suggestions: [
        'Wait before making another request',
        'Reduce request frequency',
        'Contact support for higher limits'
      ]
    };
  }

  /**
   * Create rate limit headers
   */
  private createRateLimitHeaders(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): Record<string, string> {
    if (!this.config.includeRateLimitHeaders) {
      return {};
    }

    const currentNow = now || Date.now();
    const headers: Record<string, string> = {};

    // Global rate limit headers
    const globalCounter = this.requestCounters.get('global');
    if (globalCounter) {
      const minuteCount = this.getCountInWindow(globalCounter, currentNow, 60 * 1000);
      const hourCount = this.getCountInWindow(globalCounter, currentNow, 60 * 60 * 1000);
      const dayCount = this.getCountInWindow(globalCounter, currentNow, 24 * 60 * 60 * 1000);

      headers['X-RateLimit-Limit-Minute'] = this.config.maxRequestsPerMinute.toString();
      headers['X-RateLimit-Remaining-Minute'] = Math.max(0, this.config.maxRequestsPerMinute - minuteCount).toString();
      headers['X-RateLimit-Reset-Minute'] = new Date(currentNow + 60 * 1000).toISOString();

      headers['X-RateLimit-Limit-Hour'] = this.config.maxRequestsPerHour.toString();
      headers['X-RateLimit-Remaining-Hour'] = Math.max(0, this.config.maxRequestsPerHour - hourCount).toString();
      headers['X-RateLimit-Reset-Hour'] = new Date(currentNow + 60 * 60 * 1000).toISOString();

      headers['X-RateLimit-Limit-Day'] = this.config.maxRequestsPerDay.toString();
      headers['X-RateLimit-Remaining-Day'] = Math.max(0, this.config.maxRequestsPerDay - dayCount).toString();
      headers['X-RateLimit-Reset-Day'] = new Date(currentNow + 24 * 60 * 60 * 1000).toISOString();
    }

    // Endpoint-specific headers
    const endpointCounter = this.requestCounters.get(`endpoint:${endpoint}`);
    if (endpointCounter) {
      const endpointLimit = this.config.endpointLimits.get(endpoint);
      if (endpointLimit) {
        const minuteCount = this.getCountInWindow(endpointCounter, currentNow, 60 * 1000);
        headers['X-RateLimit-Endpoint-Limit-Minute'] = endpointLimit.maxRequestsPerMinute.toString();
        headers['X-RateLimit-Endpoint-Remaining-Minute'] = Math.max(0, endpointLimit.maxRequestsPerMinute - minuteCount).toString();
      }
    }

    // User-specific headers
    if (userId) {
      const userCounter = this.requestCounters.get(`user:${userId}`);
      if (userCounter) {
        const userLimit = this.config.userLimits.get(userId);
        if (userLimit) {
          const minuteCount = this.getCountInWindow(userCounter, currentNow, 60 * 1000);
          headers['X-RateLimit-User-Limit-Minute'] = userLimit.maxRequestsPerMinute.toString();
          headers['X-RateLimit-User-Remaining-Minute'] = Math.max(0, userLimit.maxRequestsPerMinute - minuteCount).toString();
        }
      }
    }

    // IP-specific headers
    if (ipAddress) {
      const ipCounter = this.requestCounters.get(`ip:${ipAddress}`);
      if (ipCounter) {
        const ipLimit = this.config.ipLimits.get(ipAddress);
        if (ipLimit) {
          const minuteCount = this.getCountInWindow(ipCounter, currentNow, 60 * 1000);
          headers['X-RateLimit-IP-Limit-Minute'] = ipLimit.maxRequestsPerMinute.toString();
          headers['X-RateLimit-IP-Remaining-Minute'] = Math.max(0, ipLimit.maxRequestsPerMinute - minuteCount).toString();
        }
      }
    }

    return headers;
  }

  /**
   * Update request counters
   */
  private updateCounters(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): void {
    const currentNow = now || Date.now();

    // Update global counter
    const globalKey = 'global';
    const globalCounter = this.getOrCreateCounter(globalKey);
    this.incrementCounter(globalCounter, currentNow);

    // Update endpoint counter
    const endpointKey = `endpoint:${endpoint}`;
    const endpointCounter = this.getOrCreateCounter(endpointKey);
    this.incrementCounter(endpointCounter, currentNow);

    // Update user counter
    if (userId) {
      const userKey = `user:${userId}`;
      const userCounter = this.getOrCreateCounter(userKey);
      this.incrementCounter(userCounter, currentNow);
    }

    // Update IP counter
    if (ipAddress) {
      const ipKey = `ip:${ipAddress}`;
      const ipCounter = this.getOrCreateCounter(ipKey);
      this.incrementCounter(ipCounter, currentNow);
    }

    // Update burst counter
    const burstKey = `burst:${endpoint}:${userId || 'anonymous'}:${ipAddress || 'unknown'}`;
    const burstCounter = this.getOrCreateBurstCounter(burstKey);
    this.incrementBurstCounter(burstCounter, currentNow);
  }

  /**
   * Update metrics
   */
  private updateMetrics(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): void {
    if (!this.config.enableMetrics) return;

    const currentNow = now || Date.now();

    // Update global metrics
    this.metrics.totalRequests++;

    // Update endpoint metrics
    if (!this.metrics.endpoints.has(endpoint)) {
      this.metrics.endpoints.set(endpoint, {
        endpoint,
        requestCount: 0,
        blockedCount: 0,
        averageResponseTime: 0,
        lastRequestTime: new Date()
      });
    }
    const endpointMetrics = this.metrics.endpoints.get(endpoint)!;
    endpointMetrics.requestCount++;
    endpointMetrics.lastRequestTime = new Date(currentNow);

    // Update user metrics
    if (userId) {
      if (!this.metrics.users.has(userId)) {
        this.metrics.users.set(userId, {
          userId,
          requestCount: 0,
          blockedCount: 0,
          averageResponseTime: 0,
          lastRequestTime: new Date()
        });
      }
      const userMetrics = this.metrics.users.get(userId)!;
      userMetrics.requestCount++;
      userMetrics.lastRequestTime = new Date(currentNow);
    }

    // Update IP metrics
    if (ipAddress) {
      if (!this.metrics.ips.has(ipAddress)) {
        this.metrics.ips.set(ipAddress, {
          ipAddress,
          requestCount: 0,
          blockedCount: 0,
          averageResponseTime: 0,
          lastRequestTime: new Date()
        });
      }
      const ipMetrics = this.metrics.ips.get(ipAddress)!;
      ipMetrics.requestCount++;
      ipMetrics.lastRequestTime = new Date(currentNow);
    }
  }

  /**
   * Get or create request counter
   */
  private getOrCreateCounter(key: string): RequestCounter {
    if (!this.requestCounters.has(key)) {
      this.requestCounters.set(key, {
        key,
        requests: [],
        lastUpdated: Date.now()
      });
    }
    return this.requestCounters.get(key)!;
  }

  /**
   * Get or create burst counter
   */
  private getOrCreateBurstCounter(key: string): BurstCounter {
    if (!this.burstCounters.has(key)) {
      this.burstCounters.set(key, {
        key,
        requests: [],
        lastUpdated: Date.now()
      });
    }
    return this.burstCounters.get(key)!;
  }

  /**
   * Increment request counter
   */
  private incrementCounter(counter: RequestCounter, timestamp: number): void {
    counter.requests.push(timestamp);
    counter.lastUpdated = timestamp;

    // Clean up old requests (older than 24 hours)
    const cutoff = timestamp - 24 * 60 * 60 * 1000;
    counter.requests = counter.requests.filter(t => t > cutoff);
  }

  /**
   * Increment burst counter
   */
  private incrementBurstCounter(counter: BurstCounter, timestamp: number): void {
    counter.requests.push(timestamp);
    counter.lastUpdated = timestamp;

    // Clean up old requests (older than burst window)
    const cutoff = timestamp - this.config.burstTimeWindow;
    counter.requests = counter.requests.filter(t => t > cutoff);
  }

  /**
   * Get count in time window
   */
  private getCountInWindow(counter: RequestCounter, timestamp: number, windowMs: number): number {
    const cutoff = timestamp - windowMs;
    return counter.requests.filter(t => t > cutoff).length;
  }

  /**
   * Get burst count
   */
  private getBurstCount(counter: BurstCounter, timestamp: number, windowMs: number): number {
    const cutoff = timestamp - windowMs;
    return counter.requests.filter(t => t > cutoff).length;
  }

  /**
   * Create default limit info
   */
  private createDefaultLimitInfo(
    endpoint: string,
    userId?: string,
    ipAddress?: string
  ): RateLimitInfo {
    return {
      endpoint,
      userId,
      ipAddress,
      currentRequests: 0,
      limit: this.config.maxRequestsPerMinute,
      timeWindow: 60 * 1000,
      resetTime: new Date(Date.now() + 60 * 1000),
      remainingRequests: this.config.maxRequestsPerMinute,
      exceeded: false
    };
  }

  /**
   * Create limit info
   */
  private createLimitInfo(
    endpoint: string,
    userId?: string,
    ipAddress?: string,
    now?: number
  ): RateLimitInfo {
    const currentNow = now || Date.now();
    const globalCounter = this.requestCounters.get('global');
    
    if (globalCounter) {
      const minuteCount = this.getCountInWindow(globalCounter, currentNow, 60 * 1000);
      return {
        endpoint,
        userId,
        ipAddress,
        currentRequests: minuteCount,
        limit: this.config.maxRequestsPerMinute,
        timeWindow: 60 * 1000,
        resetTime: new Date(currentNow + 60 * 1000),
        remainingRequests: Math.max(0, this.config.maxRequestsPerMinute - minuteCount),
        exceeded: false
      };
    }

    return this.createDefaultLimitInfo(endpoint, userId, ipAddress);
  }

  /**
   * Start cleanup timer
   */
  private startCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }

    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Cleanup old entries
   */
  private cleanup(): void {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    // Clean up request counters
    for (const [key, counter] of this.requestCounters.entries()) {
      if (now - counter.lastUpdated > maxAge) {
        this.requestCounters.delete(key);
      }
    }

    // Clean up burst counters
    for (const [key, counter] of this.burstCounters.entries()) {
      if (now - counter.lastUpdated > maxAge) {
        this.burstCounters.delete(key);
      }
    }

    // Limit total entries
    if (this.requestCounters.size > this.config.maxStoredEntries) {
      const entries = Array.from(this.requestCounters.entries());
      entries.sort((a, b) => a[1].lastUpdated - b[1].lastUpdated);
      
      const toDelete = entries.slice(0, entries.length - this.config.maxStoredEntries);
      for (const [key] of toDelete) {
        this.requestCounters.delete(key);
      }
    }

    if (this.burstCounters.size > this.config.maxStoredEntries) {
      const entries = Array.from(this.burstCounters.entries());
      entries.sort((a, b) => a[1].lastUpdated - b[1].lastUpdated);
      
      const toDelete = entries.slice(0, entries.length - this.config.maxStoredEntries);
      for (const [key] of toDelete) {
        this.burstCounters.delete(key);
      }
    }
  }

  /**
   * Get current metrics
   */
  getMetrics(): RateLimitMetrics {
    return { ...this.metrics };
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      blockedRequests: 0,
      rateLimitViolations: 0,
      averageResponseTime: 0,
      endpoints: new Map(),
      users: new Map(),
      ips: new Map(),
      timestamp: new Date()
    };
  }

  /**
   * Add endpoint limit
   */
  addEndpointLimit(limit: EndpointLimit): void {
    this.config.endpointLimits.set(limit.endpoint, limit);
  }

  /**
   * Remove endpoint limit
   */
  removeEndpointLimit(endpoint: string): void {
    this.config.endpointLimits.delete(endpoint);
  }

  /**
   * Add user limit
   */
  addUserLimit(limit: UserLimit): void {
    this.config.userLimits.set(limit.userId, limit);
  }

  /**
   * Remove user limit
   */
  removeUserLimit(userId: string): void {
    this.config.userLimits.delete(userId);
  }

  /**
   * Add IP limit
   */
  addIPLimit(limit: IPLimit): void {
    this.config.ipLimits.set(limit.ipAddress, limit);
  }

  /**
   * Remove IP limit
   */
  removeIPLimit(ipAddress: string): void {
    this.config.ipLimits.delete(ipAddress);
  }

  /**
   * Blacklist IP address
   */
  blacklistIP(ipAddress: string, reason: string, expiry?: Date): void {
    const limit: IPLimit = {
      ipAddress,
      maxRequestsPerMinute: 0,
      maxRequestsPerHour: 0,
      maxRequestsPerDay: 0,
      maxBurstRequests: 0,
      burstTimeWindow: 0,
      isWhitelisted: false,
      isBlacklisted: true,
      blacklistReason: reason,
      blacklistExpiry: expiry
    };

    this.config.ipLimits.set(ipAddress, limit);
  }

  /**
   * Whitelist IP address
   */
  whitelistIP(ipAddress: string): void {
    const limit: IPLimit = {
      ipAddress,
      maxRequestsPerMinute: 10000,
      maxRequestsPerHour: 500000,
      maxRequestsPerDay: 10000000,
      maxBurstRequests: 1000,
      burstTimeWindow: 1000,
      isWhitelisted: true,
      isBlacklisted: false
    };

    this.config.ipLimits.set(ipAddress, limit);
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<MCPRateLimitConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Destroy the rate limiter
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    this.requestCounters.clear();
    this.burstCounters.clear();
  }
}

// Internal interfaces
interface RequestCounter {
  key: string;
  requests: number[];
  lastUpdated: number;
}

interface BurstCounter {
  key: string;
  requests: number[];
  lastUpdated: number;
}

// Export the class
export default MCPServerRateLimiter;
