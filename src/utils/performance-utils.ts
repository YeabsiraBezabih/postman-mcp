// Performance utility functions for the enhanced MCP Postman server
import si from 'systeminformation';

/**
 * Calculate response time in milliseconds
 */
export function calculateResponseTime(startTime: number, endTime: number): number {
  return endTime - startTime;
}

/**
 * Calculate average response time from an array of response times
 */
export function calculateAverageResponseTime(responseTimes: number[]): number {
  if (responseTimes.length === 0) return 0;
  
  const sum = responseTimes.reduce((acc, time) => acc + time, 0);
  return sum / responseTimes.length;
}

/**
 * Calculate median response time from an array of response times
 */
export function calculateMedianResponseTime(responseTimes: number[]): number {
  if (responseTimes.length === 0) return 0;
  
  const sorted = [...responseTimes].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  
  return sorted[middle];
}

/**
 * Calculate percentile response time
 */
export function calculatePercentileResponseTime(
  responseTimes: number[],
  percentile: number
): number {
  if (responseTimes.length === 0) return 0;
  
  const sorted = [...responseTimes].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  
  return sorted[Math.max(0, index)];
}

/**
 * Calculate throughput (requests per second)
 */
export function calculateThroughput(
  requestCount: number,
  timeWindowMs: number
): number {
  if (timeWindowMs <= 0) return 0;
  
  const timeWindowSeconds = timeWindowMs / 1000;
  return requestCount / timeWindowSeconds;
}

/**
 * Calculate success rate percentage
 */
export function calculateSuccessRate(
  successfulRequests: number,
  totalRequests: number
): number {
  if (totalRequests === 0) return 0;
  
  return (successfulRequests / totalRequests) * 100;
}

/**
 * Calculate error rate percentage
 */
export function calculateErrorRate(
  failedRequests: number,
  totalRequests: number
): number {
  if (totalRequests === 0) return 0;
  
  return (failedRequests / totalRequests) * 100;
}

/**
 * Calculate memory usage percentage
 */
export function calculateMemoryUsage(): {
  used: number;
  total: number;
  percentage: number;
} {
  if (typeof process !== 'undefined' && process.memoryUsage) {
    const memUsage = process.memoryUsage();
    const used = memUsage.heapUsed;
    const total = memUsage.heapTotal;
    const percentage = (used / total) * 100;
    
    return {
      used: Math.round(used / 1024 / 1024), // MB
      total: Math.round(total / 1024 / 1024), // MB
      percentage: Math.round(percentage * 100) / 100
    };
  }
  
  return { used: 0, total: 0, percentage: 0 };
}

/**
 * Calculate CPU usage percentage using systeminformation library
 */
export async function calculateCpuUsage(): Promise<{
  usage: number;
  load: number;
  cores: number;
  temperature?: number;
  speed?: number;
}> {
  try {
    const cpu = await si.cpu();
    const currentLoad = await si.currentLoad();
    
    return {
      usage: Math.round(currentLoad.currentLoad),
      load: Math.round(currentLoad.currentLoad),
      cores: cpu.cores,
      temperature: undefined, // CPU temperature not always available
      speed: cpu.speed
    };
  } catch (error) {
    // Fallback to process.cpuUsage if systeminformation fails
    const startUsage = process.cpuUsage();
    
    // Simulate some work to measure CPU
    for (let i = 0; i < 1000000; i++) {
      Math.random(); // Simulate CPU work
    }
    
    const endUsage = process.cpuUsage(startUsage);
    const totalUsage = endUsage.user + endUsage.system;
    const fallbackUsage = Math.min(100, Math.round((totalUsage / 1000000) * 100));
    
    return {
      usage: fallbackUsage,
      load: fallbackUsage,
      cores: require('os').cpus().length,
      temperature: undefined,
      speed: undefined
    };
  }
}

/**
 * Get detailed CPU information using systeminformation library
 */
export async function getDetailedCpuInfo(): Promise<{
  manufacturer: string;
  brand: string;
  physicalCores: number;
  cores: number;
  speed: number;
  speedMax: number;
  cache: {
    l1d: number;
    l1i: number;
    l2: number;
    l3: number;
  };
}> {
  try {
    const cpu = await si.cpu();
    return {
      manufacturer: cpu.manufacturer,
      brand: cpu.brand,
      physicalCores: cpu.physicalCores,
      cores: cpu.cores,
      speed: cpu.speed,
      speedMax: cpu.speedMax,
      cache: {
        l1d: cpu.cache.l1d,
        l1i: cpu.cache.l1i,
        l2: cpu.cache.l2,
        l3: cpu.cache.l3
      }
    };
  } catch (error) {
    throw new Error(`Failed to get CPU information: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get CPU load averages (1, 5, and 15 minute averages)
 */
export async function getCpuLoadAverages(): Promise<{
  load1: number;
  load5: number;
  load15: number;
}> {
  try {
    const currentLoad = await si.currentLoad();
    return {
      load1: Math.round(currentLoad.avgLoad * 100) / 100,
      load5: Math.round(currentLoad.avgLoad * 100) / 100,
      load15: Math.round(currentLoad.avgLoad * 100) / 100
    };
  } catch (error) {
    // Fallback values if systeminformation fails
    return {
      load1: 0,
      load5: 0,
      load15: 0
    };
  }
}

/**
 * Calculate request rate (requests per minute)
 */
export function calculateRequestRate(
  requestCount: number,
  timeWindowMs: number
): number {
  if (timeWindowMs <= 0) return 0;
  
  const timeWindowMinutes = timeWindowMs / (1000 * 60);
  return requestCount / timeWindowMinutes;
}

/**
 * Calculate average payload size
 */
export function calculateAveragePayloadSize(payloadSizes: number[]): number {
  if (payloadSizes.length === 0) return 0;
  
  const sum = payloadSizes.reduce((acc, size) => acc + size, 0);
  return sum / payloadSizes.length;
}

/**
 * Calculate bandwidth usage (bytes per second)
 */
export function calculateBandwidthUsage(
  totalBytes: number,
  timeWindowMs: number
): number {
  if (timeWindowMs <= 0) return 0;
  
  const timeWindowSeconds = timeWindowMs / 1000;
  return totalBytes / timeWindowSeconds;
}

/**
 * Detect performance anomalies using statistical analysis
 */
export function detectPerformanceAnomalies(
  responseTimes: number[],
  threshold: number = 2.0
): {
  anomalies: number[];
  mean: number;
  stdDev: number;
  threshold: number;
} {
  if (responseTimes.length < 3) {
    return { anomalies: [], mean: 0, stdDev: 0, threshold };
  }
  
  const mean = calculateAverageResponseTime(responseTimes);
  const variance = responseTimes.reduce((acc, time) => {
    return acc + Math.pow(time - mean, 2);
  }, 0) / responseTimes.length;
  
  const stdDev = Math.sqrt(variance);
  const upperThreshold = mean + (threshold * stdDev);
  const lowerThreshold = mean - (threshold * stdDev);
  
  const anomalies = responseTimes.filter(time => 
    time > upperThreshold || time < lowerThreshold
  );
  
  return {
    anomalies,
    mean: Math.round(mean * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    threshold
  };
}

/**
 * Calculate performance trends over time
 */
export function calculatePerformanceTrends(
  dataPoints: Array<{ timestamp: number; value: number }>,
  _timeWindowMs: number // Parameter intentionally unused - kept for future implementation
): {
  trend: 'improving' | 'degrading' | 'stable';
  slope: number;
  changePercentage: number;
} {
  if (dataPoints.length < 2) {
    return { trend: 'stable', slope: 0, changePercentage: 0 };
  }
  
  // Sort by timestamp
  const sorted = [...dataPoints].sort((a, b) => a.timestamp - b.timestamp);
  
  // Calculate linear regression slope
  const n = sorted.length;
  const sumX = sorted.reduce((acc, point) => acc + point.timestamp, 0);
  const sumY = sorted.reduce((acc, point) => acc + point.value, 0);
  const sumXY = sorted.reduce((acc, point) => acc + (point.timestamp * point.value), 0);
  const sumXX = sorted.reduce((acc, point) => acc + (point.timestamp * point.timestamp), 0);
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  
  // Calculate change percentage
  const firstValue = sorted[0].value;
  const lastValue = sorted[sorted.length - 1].value;
  const changePercentage = ((lastValue - firstValue) / firstValue) * 100;
  
  // Determine trend
  let trend: 'improving' | 'degrading' | 'stable';
  if (Math.abs(changePercentage) < 5) {
    trend = 'stable';
  } else if (changePercentage < 0) {
    trend = 'improving';
  } else {
    trend = 'degrading';
  }
  
  return {
    trend,
    slope: Math.round(slope * 1000000) / 1000000,
    changePercentage: Math.round(changePercentage * 100) / 100
  };
}

/**
 * Calculate performance score based on multiple metrics
 */
export function calculatePerformanceScore(metrics: {
  responseTime: number;
  successRate: number;
  throughput: number;
  errorRate: number;
}): {
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  breakdown: Record<string, number>;
} {
  // Normalize metrics to 0-100 scale
  const responseTimeScore = Math.max(0, 100 - (metrics.responseTime / 10));
  const successRateScore = metrics.successRate;
  const throughputScore = Math.min(100, metrics.throughput / 10);
  const errorRateScore = Math.max(0, 100 - metrics.errorRate);
  
  // Calculate weighted average
  const weights = {
    responseTime: 0.3,
    successRate: 0.3,
    throughput: 0.2,
    errorRate: 0.2
  };
  
  const score = (
    responseTimeScore * weights.responseTime +
    successRateScore * weights.successRate +
    throughputScore * weights.throughput +
    errorRateScore * weights.errorRate
  );
  
  // Determine grade
  let grade: 'A' | 'B' | 'C' | 'D' | 'F';
  if (score >= 90) grade = 'A';
  else if (score >= 80) grade = 'B';
  else if (score >= 70) grade = 'C';
  else if (score >= 60) grade = 'D';
  else grade = 'F';
  
  return {
    score: Math.round(score * 100) / 100,
    grade,
    breakdown: {
      responseTime: Math.round(responseTimeScore * 100) / 100,
      successRate: Math.round(successRateScore * 100) / 100,
      throughput: Math.round(throughputScore * 100) / 100,
      errorRate: Math.round(errorRateScore * 100) / 100
    }
  };
}

/**
 * Format performance metrics for human reading
 */
export function formatPerformanceMetrics(metrics: {
  responseTime: number;
  throughput: number;
  successRate: number;
  errorRate: number;
}): Record<string, string> {
  return {
    responseTime: `${metrics.responseTime.toFixed(2)}ms`,
    throughput: `${metrics.throughput.toFixed(2)} req/s`,
    successRate: `${metrics.successRate.toFixed(1)}%`,
    errorRate: `${metrics.errorRate.toFixed(1)}%`
  };
}

/**
 * Check if performance meets SLA requirements
 */
export function checkSLACompliance(
  metrics: {
    responseTime: number;
    successRate: number;
    throughput: number;
  },
  sla: {
    maxResponseTime: number;
    minSuccessRate: number;
    minThroughput: number;
  }
): {
  compliant: boolean;
  violations: string[];
  score: number;
} {
  const violations: string[] = [];
  
  if (metrics.responseTime > sla.maxResponseTime) {
    violations.push(`Response time ${metrics.responseTime}ms exceeds SLA limit ${sla.maxResponseTime}ms`);
  }
  
  if (metrics.successRate < sla.minSuccessRate) {
    violations.push(`Success rate ${metrics.successRate}% below SLA minimum ${sla.minSuccessRate}%`);
  }
  
  if (metrics.throughput < sla.minThroughput) {
    violations.push(`Throughput ${metrics.throughput} req/s below SLA minimum ${sla.minThroughput} req/s`);
  }
  
  const compliant = violations.length === 0;
  const score = compliant ? 100 : Math.max(0, 100 - (violations.length * 25));
  
  return {
    compliant,
    violations,
    score
  };
}
