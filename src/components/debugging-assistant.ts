
import { PerformanceMonitor, PerformanceMetrics } from './performance-monitor';

export interface FailurePattern {
  route: string;
  method: string;
  errorType: string;
  errorMessage: string;
  statusCode: number;
  timestamp: number;
  frequency: number;
  lastOccurrence: number;
  relatedFailures: string[];
  potentialCauses: string[];
  debuggingSteps: string[];
}

export interface ErrorCorrelation {
  primaryError: string;
  correlatedErrors: {
    error: string;
    correlationStrength: number;
    route: string;
    method: string;
    timestamp: number;
  }[];
  commonPatterns: string[];
  suggestedRootCause: string;
  confidence: number;
}

export interface DebuggingSuggestion {
  type: 'code' | 'config' | 'data' | 'auth' | 'network' | 'server';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  action: string;
  expectedOutcome: string;
  confidence: number;
  evidence: string[];
  relatedIssues: string[];
}

export interface LoadTestingPattern {
  route: string;
  method: string;
  pattern: 'ramp-up' | 'constant-load' | 'spike-test' | 'stress-test' | 'endurance-test';
  parameters: {
    concurrency: number;
    duration: number;
    rampUpTime: number;
    targetRPS: number;
    maxResponseTime: number;
  };
  expectedBehavior: string;
  failureThresholds: {
    errorRate: number;
    responseTime: number;
    throughput: number;
  };
  monitoringPoints: string[];
}

export interface DebuggingContext {
  route: string;
  method: string;
  recentFailures: number;
  performanceMetrics: PerformanceMetrics[];
  errorHistory: string[];
  environment: string;
  authProfile?: string;
  requestPatterns: string[];
}

export class DebuggingAssistant {
  private performanceMonitor: PerformanceMonitor;
  private readonly logsDir: string;
  private readonly maxAnalysisDepth = 1000;

  constructor(performanceMonitor: PerformanceMonitor, logsDir: string = 'postman-mcp/logs') {
    this.performanceMonitor = performanceMonitor;
    this.logsDir = logsDir;
  }

  analyzeFailurePatterns(route: string, method: string, timeWindow: number = 24 * 60 * 60 * 1000): FailurePattern[] {
    const metrics = this.performanceMonitor.getMetricsForRoute(route, method, timeWindow);
    const failures = metrics.filter(m => !m.success);
    
    if (failures.length === 0) return [];

    const failurePatterns = new Map<string, FailurePattern>();
    
    failures.forEach(failure => {
      const errorKey = `${failure.statusCode}:${failure.error || 'unknown'}`;
      
      if (!failurePatterns.has(errorKey)) {
        failurePatterns.set(errorKey, {
          route,
          method,
          errorType: this.categorizeError(failure.statusCode, failure.error),
          errorMessage: failure.error || 'Unknown error',
          statusCode: failure.statusCode,
          timestamp: failure.timestamp,
          frequency: 1,
          lastOccurrence: failure.timestamp,
          relatedFailures: [],
          potentialCauses: this.identifyPotentialCauses(failure.statusCode, failure.error),
          debuggingSteps: this.generateDebuggingSteps(failure.statusCode, failure.error)
        });
      } else {
        const pattern = failurePatterns.get(errorKey)!;
        pattern.frequency++;
        pattern.lastOccurrence = Math.max(pattern.lastOccurrence, failure.timestamp);
      }
    });

    // Find related failures
    const patterns = Array.from(failurePatterns.values());
    patterns.forEach(pattern => {
      pattern.relatedFailures = this.findRelatedFailures(pattern, patterns);
    });

    return patterns.sort((a, b) => b.frequency - a.frequency);
  }

  private categorizeError(statusCode: number, errorMessage?: string): string {
    if (statusCode >= 500) return 'server-error';
    if (statusCode >= 400) return 'client-error';
    if (statusCode >= 300) return 'redirection';
    return 'success';
  }

  private identifyPotentialCauses(statusCode: number, errorMessage?: string): string[] {
    const causes: string[] = [];
    
    if (statusCode >= 500) {
      causes.push('Server internal error');
      causes.push('Database connection issues');
      causes.push('Resource exhaustion (memory, CPU)');
      causes.push('Third-party service failures');
      causes.push('Configuration errors');
    } else if (statusCode >= 400) {
      if (statusCode === 400) {
        causes.push('Invalid request format');
        causes.push('Missing required parameters');
        causes.push('Data validation failures');
      } else if (statusCode === 401) {
        causes.push('Invalid authentication credentials');
        causes.push('Expired tokens');
        causes.push('Missing authentication headers');
      } else if (statusCode === 403) {
        causes.push('Insufficient permissions');
        causes.push('Role-based access control issues');
        causes.push('IP restrictions');
      } else if (statusCode === 404) {
        causes.push('Resource not found');
        causes.push('Incorrect URL path');
        causes.push('API version mismatch');
      } else if (statusCode === 429) {
        causes.push('Rate limiting exceeded');
        causes.push('Too many requests');
        causes.push('API quota exceeded');
      }
    }

    // Add specific causes based on error message
    if (errorMessage) {
      if (errorMessage.toLowerCase().includes('timeout')) {
        causes.push('Request timeout');
        causes.push('Slow database queries');
        causes.push('Network latency issues');
      }
      if (errorMessage.toLowerCase().includes('memory')) {
        causes.push('Memory allocation issues');
        causes.push('Memory leaks');
        causes.push('Insufficient memory resources');
      }
      if (errorMessage.toLowerCase().includes('database')) {
        causes.push('Database connection pool exhaustion');
        causes.push('Slow database queries');
        causes.push('Database deadlocks');
      }
    }

    return causes;
  }

  private generateDebuggingSteps(statusCode: number, errorMessage?: string): string[] {
    const steps: string[] = [];
    
    if (statusCode >= 500) {
      steps.push('Check server logs for detailed error information');
      steps.push('Monitor server resource utilization (CPU, memory, disk)');
      steps.push('Verify database connectivity and performance');
      steps.push('Check third-party service status and logs');
      steps.push('Review recent code deployments or configuration changes');
    } else if (statusCode >= 400) {
      if (statusCode === 400) {
        steps.push('Validate request payload against API schema');
        steps.push('Check required parameters and their formats');
        steps.push('Verify data types and constraints');
        steps.push('Review request headers for content-type and encoding');
      } else if (statusCode === 401) {
        steps.push('Verify authentication token validity and expiration');
        steps.push('Check authentication header format and values');
        steps.push('Confirm API key or credentials are correct');
        steps.push('Review authentication middleware configuration');
      } else if (statusCode === 403) {
        steps.push('Verify user permissions and role assignments');
        steps.push('Check IP whitelist/blacklist configurations');
        steps.push('Review access control policies');
        steps.push('Confirm user account status and restrictions');
      } else if (statusCode === 404) {
        steps.push('Verify API endpoint URL and path parameters');
        steps.push('Check API version compatibility');
        steps.push('Confirm resource exists in the system');
        steps.push('Review routing configuration');
      } else if (statusCode === 429) {
        steps.push('Check current rate limit usage');
        steps.push('Review rate limiting configuration');
        steps.push('Implement exponential backoff for retries');
        steps.push('Consider increasing rate limits if appropriate');
      }
    }

    return steps;
  }

  private findRelatedFailures(pattern: FailurePattern, allPatterns: FailurePattern[]): string[] {
    const related: string[] = [];
    
    allPatterns.forEach(otherPattern => {
      if (otherPattern.route === pattern.route && otherPattern.method === pattern.method) {
        if (otherPattern.statusCode === pattern.statusCode && otherPattern.errorType === pattern.errorType) {
          return; // Same pattern
        }
        
        // Check for temporal correlation
        const timeDiff = Math.abs(pattern.timestamp - otherPattern.timestamp);
        if (timeDiff < 5 * 60 * 1000) { // Within 5 minutes
          related.push(`${otherPattern.method} ${otherPattern.route} - ${otherPattern.errorType}`);
        }
      }
    });

    return related;
  }

  correlateErrors(route: string, method: string, timeWindow: number = 24 * 60 * 60 * 1000): ErrorCorrelation[] {
    const metrics = this.performanceMonitor.getMetricsForRoute(route, method, timeWindow);
    const failures = metrics.filter(m => !m.success);
    
    if (failures.length === 0) return [];

    const errorGroups = new Map<string, PerformanceMetrics[]>();
    
    // Group failures by error type
    failures.forEach(failure => {
      const errorType = this.categorizeError(failure.statusCode, failure.error);
      if (!errorGroups.has(errorType)) {
        errorGroups.set(errorType, []);
      }
      errorGroups.get(errorType)!.push(failure);
    });

    const correlations: ErrorCorrelation[] = [];
    
    errorGroups.forEach((failures, errorType) => {
      const primaryError = errorType;
      const correlatedErrors: ErrorCorrelation['correlatedErrors'] = [];
      
      // Find correlations with other error types
      errorGroups.forEach((otherFailures, otherErrorType) => {
        if (otherErrorType === errorType) return;
        
        const correlationStrength = this.calculateCorrelationStrength(failures, otherFailures);
        
        if (correlationStrength > 0.3) { // Threshold for meaningful correlation
          correlatedErrors.push({
            error: otherErrorType,
            correlationStrength,
            route,
            method,
            timestamp: otherFailures[0]?.timestamp || 0
          });
        }
      });

      // Sort by correlation strength
      correlatedErrors.sort((a, b) => b.correlationStrength - a.correlationStrength);

      const commonPatterns = this.identifyCommonPatterns(failures);
      const suggestedRootCause = this.suggestRootCause(errorType, correlatedErrors, commonPatterns);
      const confidence = this.calculateConfidence(failures, correlatedErrors);

      correlations.push({
        primaryError,
        correlatedErrors,
        commonPatterns,
        suggestedRootCause,
        confidence
      });
    });

    return correlations.sort((a, b) => b.confidence - a.confidence);
  }

  private calculateCorrelationStrength(failures1: PerformanceMetrics[], failures2: PerformanceMetrics[]): number {
    if (failures1.length === 0 || failures2.length === 0) return 0;
    
    const timestamps1 = failures1.map(f => f.timestamp).sort((a, b) => a - b);
    const timestamps2 = failures2.map(f => f.timestamp).sort((a, b) => a - b);
    
    let correlationCount = 0;
    const timeWindow = 5 * 60 * 1000; // 5 minutes
    
    timestamps1.forEach(t1 => {
      timestamps2.forEach(t2 => {
        if (Math.abs(t1 - t2) < timeWindow) {
          correlationCount++;
        }
      });
    });
    
    return correlationCount / (timestamps1.length * timestamps2.length);
  }

  private identifyCommonPatterns(failures: PerformanceMetrics[]): string[] {
    const patterns: string[] = [];
    
    // Check for time-based patterns
    const hourOfDay = new Map<number, number>();
    failures.forEach(failure => {
      const hour = new Date(failure.timestamp).getHours();
      hourOfDay.set(hour, (hourOfDay.get(hour) || 0) + 1);
    });
    
    const peakHour = Array.from(hourOfDay.entries()).sort((a, b) => b[1] - a[1])[0];
    if (peakHour && peakHour[1] > failures.length * 0.3) {
      patterns.push(`Peak failure rate at ${peakHour[0]}:00`);
    }
    
    // Check for response time patterns
    const slowFailures = failures.filter(f => f.durationMs > 1000);
    if (slowFailures.length > failures.length * 0.5) {
      patterns.push('Failures often occur with slow response times');
    }
    
    // Check for status code patterns
    const statusCodeCounts = new Map<number, number>();
    failures.forEach(failure => {
      statusCodeCounts.set(failure.statusCode, (statusCodeCounts.get(failure.statusCode) || 0) + 1);
    });
    
    const mostCommonStatus = Array.from(statusCodeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (mostCommonStatus && mostCommonStatus[1] > failures.length * 0.6) {
      patterns.push(`Most common error: ${mostCommonStatus[0]} status code`);
    }
    
    return patterns;
  }

  private suggestRootCause(errorType: string, correlatedErrors: ErrorCorrelation['correlatedErrors'], patterns: string[]): string {
    if (correlatedErrors.length === 0) {
      return `Isolated ${errorType} issue - likely specific to this endpoint`;
    }
    
    const highCorrelationErrors = correlatedErrors.filter(e => e.correlationStrength > 0.7);
    
    if (highCorrelationErrors.length > 0) {
      const topCorrelation = highCorrelationErrors[0];
      if (topCorrelation.error === 'server-error') {
        return 'System-wide server issues affecting multiple endpoints';
      } else if (topCorrelation.error === 'network') {
        return 'Network connectivity or infrastructure problems';
      } else if (topCorrelation.error === 'auth') {
        return 'Authentication system or credential management issues';
      }
    }
    
    if (patterns.some(p => p.includes('Peak failure rate'))) {
      return 'Time-based resource constraints or scheduled maintenance';
    }
    
    if (patterns.some(p => p.includes('slow response times'))) {
      return 'Performance degradation affecting error handling';
    }
    
    return 'Multiple correlated issues suggesting systemic problems';
  }

  private calculateConfidence(failures: PerformanceMetrics[], correlatedErrors: ErrorCorrelation['correlatedErrors']): number {
    let confidence = 0.5; // Base confidence
    
    // More failures increase confidence
    if (failures.length > 10) confidence += 0.2;
    if (failures.length > 50) confidence += 0.1;
    
    // Strong correlations increase confidence
    const strongCorrelations = correlatedErrors.filter(e => e.correlationStrength > 0.7);
    if (strongCorrelations.length > 0) confidence += 0.2;
    
    // Clear patterns increase confidence
    if (failures.length > 5) {
      const recentFailures = failures.slice(-5);
      const consistentErrors = recentFailures.every(f => f.statusCode === failures[0].statusCode);
      if (consistentErrors) confidence += 0.1;
    }
    
    return Math.min(confidence, 1.0);
  }

  generateDebuggingSuggestions(context: DebuggingContext): DebuggingSuggestion[] {
    const suggestions: DebuggingSuggestion[] = [];
    
    // Analyze recent failures
    if (context.recentFailures > 0) {
      const failurePatterns = this.analyzeFailurePatterns(context.route, context.method);
      
      failurePatterns.forEach(pattern => {
        if (pattern.frequency > 2) {
          suggestions.push({
            type: this.mapErrorTypeToSuggestionType(pattern.errorType),
            priority: pattern.frequency > 5 ? 'high' : 'medium',
            title: `Investigate ${pattern.errorType} failures`,
            description: `Route ${context.route} has experienced ${pattern.frequency} ${pattern.errorType} failures`,
            action: `Review ${pattern.debuggingSteps.join(', ')}`,
            expectedOutcome: 'Reduced failure rate and improved reliability',
            confidence: Math.min(pattern.frequency / 10, 0.9),
            evidence: [
              `${pattern.frequency} failures in recent history`,
              `Status code: ${pattern.statusCode}`,
              `Error: ${pattern.errorMessage}`
            ],
            relatedIssues: pattern.relatedFailures
          });
        }
      });
    }
    
    // Performance-based suggestions
    if (context.performanceMetrics.length > 0) {
      const avgResponseTime = context.performanceMetrics.reduce((a, b) => a + b.durationMs, 0) / context.performanceMetrics.length;
      
      if (avgResponseTime > 1000) {
        suggestions.push({
          type: 'server',
          priority: avgResponseTime > 5000 ? 'high' : 'medium',
          title: 'Optimize response time',
          description: `Average response time is ${avgResponseTime.toFixed(2)}ms, which is above optimal thresholds`,
          action: 'Profile server-side processing, optimize database queries, implement caching',
          expectedOutcome: 'Reduced response time and improved user experience',
          confidence: 0.8,
          evidence: [
            `Average response time: ${avgResponseTime.toFixed(2)}ms`,
            `${context.performanceMetrics.length} recent requests analyzed`
          ],
          relatedIssues: []
        });
      }
    }
    
    // Environment-specific suggestions
    if (context.environment === 'production') {
      suggestions.push({
        type: 'config',
        priority: 'medium',
        title: 'Enable production monitoring',
        description: 'Production environment detected - ensure comprehensive monitoring is enabled',
        action: 'Enable APM, logging, and alerting for production endpoints',
        expectedOutcome: 'Better visibility into production issues and faster incident response',
        confidence: 0.9,
        evidence: ['Production environment detected'],
        relatedIssues: []
      });
    }
    
    // Authentication suggestions
    if (context.authProfile && context.errorHistory.some(e => e.includes('401') || e.includes('403'))) {
      suggestions.push({
        type: 'auth',
        priority: 'high',
        title: 'Review authentication configuration',
        description: 'Authentication errors detected - verify credentials and permissions',
        action: 'Check auth profile configuration, verify token validity, review permissions',
        expectedOutcome: 'Resolved authentication issues and successful API access',
        confidence: 0.8,
        evidence: context.errorHistory.filter(e => e.includes('401') || e.includes('403')),
        relatedIssues: []
      });
    }
    
    return suggestions.sort((a, b) => {
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  private mapErrorTypeToSuggestionType(errorType: string): DebuggingSuggestion['type'] {
    switch (errorType) {
      case 'server-error': return 'server';
      case 'client-error': return 'code';
      case 'auth': return 'auth';
      case 'network': return 'network';
      default: return 'code';
    }
  }

  generateLoadTestingPatterns(route: string, method: string): LoadTestingPattern[] {
    const patterns: LoadTestingPattern[] = [];
    
    // Ramp-up pattern for new endpoints
    patterns.push({
      route,
      method,
      pattern: 'ramp-up',
      parameters: {
        concurrency: 10,
        duration: 300, // 5 minutes
        rampUpTime: 60, // 1 minute
        targetRPS: 5,
        maxResponseTime: 1000
      },
      expectedBehavior: 'Gradual increase in load to identify breaking points',
      failureThresholds: {
        errorRate: 0.05, // 5%
        responseTime: 2000, // 2 seconds
        throughput: 2 // 2 RPS
      },
      monitoringPoints: [
        'Response time progression',
        'Error rate changes',
        'Resource utilization',
        'Throughput stability'
      ]
    });
    
    // Constant load pattern for stability testing
    patterns.push({
      route,
      method,
      pattern: 'constant-load',
      parameters: {
        concurrency: 20,
        duration: 600, // 10 minutes
        rampUpTime: 30, // 30 seconds
        targetRPS: 10,
        maxResponseTime: 800
      },
      expectedBehavior: 'Sustained load to test system stability and resource management',
      failureThresholds: {
        errorRate: 0.02, // 2%
        responseTime: 1500, // 1.5 seconds
        throughput: 8 // 8 RPS
      },
      monitoringPoints: [
        'Memory usage trends',
        'CPU utilization',
        'Database connection pool',
        'Network latency'
      ]
    });
    
    // Spike test pattern for burst handling
    patterns.push({
      route,
      method,
      pattern: 'spike-test',
      parameters: {
        concurrency: 50,
        duration: 120, // 2 minutes
        rampUpTime: 10, // 10 seconds
        targetRPS: 25,
        maxResponseTime: 3000
      },
      expectedBehavior: 'Sudden load spike to test system resilience and recovery',
      failureThresholds: {
        errorRate: 0.1, // 10%
        responseTime: 5000, // 5 seconds
        throughput: 15 // 15 RPS
      },
      monitoringPoints: [
        'System recovery time',
        'Error handling under stress',
        'Resource allocation patterns',
        'Degradation behavior'
      ]
    });
    
    // Stress test pattern for breaking point identification
    patterns.push({
      route,
      method,
      pattern: 'stress-test',
      parameters: {
        concurrency: 100,
        duration: 300, // 5 minutes
        rampUpTime: 60, // 1 minute
        targetRPS: 50,
        maxResponseTime: 10000
      },
      expectedBehavior: 'High load to identify system breaking points and failure modes',
      failureThresholds: {
        errorRate: 0.2, // 20%
        responseTime: 10000, // 10 seconds
        throughput: 30 // 30 RPS
      },
      monitoringPoints: [
        'Breaking point identification',
        'Failure mode analysis',
        'Resource exhaustion patterns',
        'System degradation curve'
      ]
    });
    
    // Endurance test pattern for long-term stability
    patterns.push({
      route,
      method,
      pattern: 'endurance-test',
      parameters: {
        concurrency: 15,
        duration: 3600, // 1 hour
        rampUpTime: 120, // 2 minutes
        targetRPS: 8,
        maxResponseTime: 1200
      },
      expectedBehavior: 'Extended load to identify memory leaks and long-term stability issues',
      failureThresholds: {
        errorRate: 0.03, // 3%
        responseTime: 2000, // 2 seconds
        throughput: 6 // 6 RPS
      },
      monitoringPoints: [
        'Memory usage over time',
        'Resource leak detection',
        'Performance degradation',
        'System stability trends'
      ]
    });
    
    return patterns;
  }

  generateDebuggingReport(route: string, method: string): string {
    const failurePatterns = this.analyzeFailurePatterns(route, method);
    const errorCorrelations = this.correlateErrors(route, method);
    const context: DebuggingContext = {
      route,
      method,
      recentFailures: failurePatterns.reduce((sum, p) => sum + p.frequency, 0),
      performanceMetrics: this.performanceMonitor.getMetricsForRoute(route, method, 60 * 60 * 1000),
      errorHistory: failurePatterns.map(p => `${p.statusCode}: ${p.errorMessage}`),
      environment: 'development', // This would be determined from context
      requestPatterns: []
    };
    
    const suggestions = this.generateDebuggingSuggestions(context);
    const loadTestingPatterns = this.generateLoadTestingPatterns(route, method);
    
    let report = `Debugging Report for ${method} ${route}\n`;
    report += `=====================================\n\n`;
    
    // Failure Analysis
    if (failurePatterns.length > 0) {
      report += `Failure Analysis:\n`;
      report += `Total failures: ${context.recentFailures}\n\n`;
      
      failurePatterns.forEach(pattern => {
        report += `- ${pattern.errorType.toUpperCase()} (${pattern.statusCode}): ${pattern.frequency} occurrences\n`;
        report += `  Last occurrence: ${new Date(pattern.lastOccurrence).toISOString()}\n`;
        report += `  Potential causes: ${pattern.potentialCauses.join(', ')}\n`;
        report += `  Debugging steps: ${pattern.debuggingSteps.join(', ')}\n\n`;
      });
    } else {
      report += `No failures detected in the last 24 hours.\n\n`;
    }
    
    // Error Correlations
    if (errorCorrelations.length > 0) {
      report += `Error Correlations:\n`;
      errorCorrelations.forEach(correlation => {
        report += `- Primary error: ${correlation.primaryError}\n`;
        report += `  Root cause suggestion: ${correlation.suggestedRootCause}\n`;
        report += `  Confidence: ${(correlation.confidence * 100).toFixed(1)}%\n`;
        if (correlation.correlatedErrors.length > 0) {
          report += `  Correlated errors:\n`;
          correlation.correlatedErrors.forEach(ce => {
            report += `    • ${ce.error} (strength: ${(ce.correlationStrength * 100).toFixed(1)}%)\n`;
          });
        }
        report += `\n`;
      });
    }
    
    // Debugging Suggestions
    if (suggestions.length > 0) {
      report += `Debugging Suggestions:\n`;
      suggestions.forEach(suggestion => {
        report += `- ${suggestion.priority.toUpperCase()}: ${suggestion.title}\n`;
        report += `  ${suggestion.description}\n`;
        report += `  Action: ${suggestion.action}\n`;
        report += `  Confidence: ${(suggestion.confidence * 100).toFixed(1)}%\n\n`;
      });
    }
    
    // Load Testing Patterns
    report += `Load Testing Patterns:\n`;
    loadTestingPatterns.forEach(pattern => {
      report += `- ${pattern.pattern.replace('-', ' ').toUpperCase()}\n`;
      report += `  Concurrency: ${pattern.parameters.concurrency}, Duration: ${pattern.parameters.duration}s\n`;
      report += `  Target: ${pattern.parameters.targetRPS} RPS, Max Response: ${pattern.parameters.maxResponseTime}ms\n`;
      report += `  Expected: ${pattern.expectedBehavior}\n\n`;
    });
    
    return report;
  }
}
