import { describe, it, expect, beforeEach } from 'vitest';
import * as httpUtils from '../utils/http-utils.js';
import * as validationUtils from '../utils/validation-utils.js';
import * as fileUtils from '../utils/file-utils.js';
import * as securityUtils from '../utils/security-utils.js';
import * as performanceUtils from '../utils/performance-utils.js';
import * as workflowUtils from '../utils/workflow-utils.js';

describe('HTTP Utilities', () => {
  describe('parseUrl', () => {
    it('should parse valid URLs correctly', () => {
      const url = 'https://api.example.com:8080/path?query=value#fragment';
      const parsed = httpUtils.parseUrl(url);
      
      expect(parsed.protocol).toBe('https:');
      expect(parsed.hostname).toBe('api.example.com');
      expect(parsed.port).toBe('8080');
      expect(parsed.pathname).toBe('/path');
      expect(parsed.search).toBe('?query=value');
      expect(parsed.hash).toBe('#fragment');
    });

    it('should handle malformed URLs gracefully', () => {
      const malformedUrl = 'not-a-valid-url';
      const parsed = httpUtils.parseUrl(malformedUrl);
      
      expect(parsed.protocol).toBe('');
      expect(parsed.hostname).toBe('');
      expect(parsed.pathname).toBe(malformedUrl);
    });
  });

  describe('buildUrl', () => {
    it('should build URL from components', () => {
      const components = {
        protocol: 'https:',
        hostname: 'api.example.com',
        port: 8080,
        pathname: '/test',
        search: '?param=value',
        hash: '#section'
      };
      
      const url = httpUtils.buildUrl(components);
      expect(url).toBe('https://api.example.com:8080/test?param=value#section');
    });

    it('should use default values for missing components', () => {
      const components = {
        hostname: 'api.example.com'
      };
      
      const url = httpUtils.buildUrl(components);
      expect(url).toBe('https://api.example.com/');
    });
  });

  describe('normalizeHeaders', () => {
    it('should convert header keys to lowercase', () => {
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer token',
        'User-Agent': 'Test/1.0'
      };
      
      const normalized = httpUtils.normalizeHeaders(headers);
      
      expect(normalized['content-type']).toBe('application/json');
      expect(normalized['authorization']).toBe('Bearer token');
      expect(normalized['user-agent']).toBe('Test/1.0');
    });
  });

  describe('isValidHttpMethod', () => {
    it('should validate HTTP methods correctly', () => {
      expect(httpUtils.isValidHttpMethod('GET')).toBe(true);
      expect(httpUtils.isValidHttpMethod('POST')).toBe(true);
      expect(httpUtils.isValidHttpMethod('PUT')).toBe(true);
      expect(httpUtils.isValidHttpMethod('DELETE')).toBe(true);
      expect(httpUtils.isValidHttpMethod('INVALID')).toBe(false);
      expect(httpUtils.isValidHttpMethod('get')).toBe(true); // Case insensitive
    });
  });

  describe('getStatusCodeCategory', () => {
    it('should categorize status codes correctly', () => {
      expect(httpUtils.getStatusCodeCategory(200)).toBe('success');
      expect(httpUtils.getStatusCodeCategory(301)).toBe('redirect');
      expect(httpUtils.getStatusCodeCategory(400)).toBe('client-error');
      expect(httpUtils.getStatusCodeCategory(500)).toBe('server-error');
      expect(httpUtils.getStatusCodeCategory(999)).toBe('unknown');
    });
  });

  describe('isRetryableStatusCode', () => {
    it('should identify retryable status codes', () => {
      expect(httpUtils.isRetryableStatusCode(408)).toBe(true);
      expect(httpUtils.isRetryableStatusCode(429)).toBe(true);
      expect(httpUtils.isRetryableStatusCode(500)).toBe(true);
      expect(httpUtils.isRetryableStatusCode(200)).toBe(false);
      expect(httpUtils.isRetryableStatusCode(400)).toBe(false);
    });
  });
});

describe('Validation Utilities', () => {
  describe('isType', () => {
    it('should validate data types correctly', () => {
      expect(validationUtils.isType('string', 'string')).toBe(true);
      expect(validationUtils.isType(123, 'number')).toBe(true);
      expect(validationUtils.isType(true, 'boolean')).toBe(true);
      expect(validationUtils.isType({}, 'object')).toBe(true);
      expect(validationUtils.isType([], 'array')).toBe(true);
      
      expect(validationUtils.isType('string', 'number')).toBe(false);
      expect(validationUtils.isType(NaN, 'number')).toBe(false);
    });
  });

  describe('validateStringLength', () => {
    it('should validate string length constraints', () => {
      expect(validationUtils.validateStringLength('test', 3, 5).valid).toBe(true);
      expect(validationUtils.validateStringLength('test', 5, 10).valid).toBe(false);
      expect(validationUtils.validateStringLength('test', 1, 3).valid).toBe(false);
    });
  });

  describe('validateNumericRange', () => {
    it('should validate numeric range constraints', () => {
      expect(validationUtils.validateNumericRange(5, 1, 10).valid).toBe(true);
      expect(validationUtils.validateNumericRange(15, 1, 10).valid).toBe(false);
      expect(validationUtils.validateNumericRange(0, 1, 10).valid).toBe(false);
    });
  });

  describe('validateEmail', () => {
    it('should validate email format', () => {
      expect(validationUtils.validateEmail('test@example.com').valid).toBe(true);
      expect(validationUtils.validateEmail('invalid-email').valid).toBe(false);
      expect(validationUtils.validateEmail('test@').valid).toBe(false);
    });
  });

  describe('validateUrl', () => {
    it('should validate URL format', () => {
      expect(validationUtils.validateUrl('https://example.com').valid).toBe(true);
      expect(validationUtils.validateUrl('not-a-url').valid).toBe(false);
    });
  });

  describe('validateRequired', () => {
    it('should validate required fields', () => {
      expect(validationUtils.validateRequired('value', 'field').valid).toBe(true);
      expect(validationUtils.validateRequired('', 'field').valid).toBe(false);
      expect(validationUtils.validateRequired(undefined, 'field').valid).toBe(false);
      expect(validationUtils.validateRequired(null, 'field').valid).toBe(false);
    });
  });

  describe('sanitizeString', () => {
    it('should sanitize potentially dangerous content', () => {
      const dangerousInput = '<script>alert("xss")</script>';
      const sanitized = validationUtils.sanitizeString(dangerousInput);
      
      expect(sanitized).not.toContain('<script>');
      expect(sanitized).not.toContain('</script>');
    });
  });
});

describe('File Utilities', () => {
  describe('getFileExtension', () => {
    it('should extract file extensions correctly', () => {
      expect(fileUtils.getFileExtension('test.txt')).toBe('.txt');
      expect(fileUtils.getFileExtension('document.pdf')).toBe('.pdf');
      expect(fileUtils.getFileExtension('no-extension')).toBe('');
      expect(fileUtils.getFileExtension('.hidden')).toBe('');
    });
  });

  describe('hasFileExtension', () => {
    it('should check file extensions correctly', () => {
      expect(fileUtils.hasFileExtension('test.txt', ['.txt', '.pdf'])).toBe(true);
      expect(fileUtils.hasFileExtension('document.pdf', ['.txt', '.pdf'])).toBe(true);
      expect(fileUtils.hasFileExtension('image.jpg', ['.txt', '.pdf'])).toBe(false);
    });
  });

  describe('generateUniqueFilename', () => {
    it('should generate unique filenames', () => {
      const basePath = '/test/path';
      const filename = 'test.txt';
      
      const uniqueName = fileUtils.generateUniqueFilename(basePath, filename);
      expect(uniqueName).toContain('test.txt');
      expect(uniqueName).toContain('/test/path');
    });
  });

  describe('isAbsolutePath', () => {
    it('should identify absolute paths correctly', () => {
      expect(fileUtils.isAbsolutePath('/absolute/path')).toBe(true);
      expect(fileUtils.isAbsolutePath('C:\\absolute\\path')).toBe(true);
      expect(fileUtils.isAbsolutePath('relative/path')).toBe(false);
      expect(fileUtils.isAbsolutePath('./relative/path')).toBe(false);
    });
  });

  describe('normalizePath', () => {
    it('should normalize file paths', () => {
      const normalized = fileUtils.normalizePath('/test/../path/./file.txt');
      expect(normalized).toBe('/path/file.txt');
    });
  });
});

describe('Security Utilities', () => {
  describe('sanitizeHtml', () => {
    it('should sanitize HTML content', () => {
      const input = '<script>alert("xss")</script><p>Safe content</p>';
      const sanitized = securityUtils.sanitizeHtml(input);
      
      expect(sanitized).toContain('&lt;script&gt;');
      expect(sanitized).toContain('&lt;/script&gt;');
      expect(sanitized).toContain('Safe content');
    });
  });

  describe('sanitizeSql', () => {
    it('should sanitize SQL input', () => {
      const input = "'; DROP TABLE users; --";
      const sanitized = securityUtils.sanitizeSql(input);
      
      expect(sanitized).not.toContain('DROP TABLE');
      expect(sanitized).not.toContain('--');
    });
  });

  describe('sanitizeFilePath', () => {
    it('should prevent path traversal attacks', () => {
      const dangerousPath = '../../../etc/passwd';
      const sanitized = securityUtils.sanitizeFilePath(dangerousPath);
      
      expect(sanitized).not.toContain('..');
      expect(sanitized).not.toContain('etc');
    });
  });

  describe('sanitizeEmail', () => {
    it('should validate and sanitize email addresses', () => {
      expect(() => securityUtils.sanitizeEmail('test@example.com')).not.toThrow();
      expect(() => securityUtils.sanitizeEmail('invalid-email')).toThrow();
      expect(() => securityUtils.sanitizeEmail('javascript:alert(1)@example.com')).toThrow();
    });
  });

  describe('containsDangerousContent', () => {
    it('should detect dangerous content patterns', () => {
      expect(securityUtils.containsDangerousContent('<script>alert("xss")</script>')).toBe(true);
      expect(securityUtils.containsDangerousContent('javascript:alert(1)')).toBe(true);
      expect(securityUtils.containsDangerousContent('Safe content')).toBe(false);
    });
  });

  describe('validateSecurityHeaders', () => {
    it('should validate security headers', () => {
      const headers = {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY'
      };
      
      const result = securityUtils.validateSecurityHeaders(headers);
      
      expect(result.valid).toBe(false); // Missing some required headers
      expect(result.missing).toContain('X-XSS-Protection');
      expect(result.missing).toContain('Strict-Transport-Security');
    });
  });

  describe('hashSensitiveData', () => {
    it('should hash sensitive data with bcrypt', async () => {
      const input = 'password123';
      const result = await securityUtils.hashSensitiveData(input);
      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
      expect(result).not.toBe(input);
      expect(result.startsWith('$2b$')).toBe(true); // bcrypt hash format
    });

    it('should hash sensitive data with custom salt rounds', async () => {
      const input = 'password123';
      const result = await securityUtils.hashSensitiveData(input, 12);
      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
    });

    it('should handle hashing errors gracefully', async () => {
      await expect(securityUtils.hashSensitiveData('', -1)).rejects.toThrow();
    });
  });

  describe('verifySensitiveData', () => {
    it('should verify sensitive data against hash', async () => {
      const input = 'password123';
      const hash = await securityUtils.hashSensitiveData(input);
      const result = await securityUtils.verifySensitiveData(input, hash);
      expect(result).toBe(true);
    });

    it('should reject incorrect data during verification', async () => {
      const input = 'password123';
      const hash = await securityUtils.hashSensitiveData(input);
      const result = await securityUtils.verifySensitiveData('wrongpassword', hash);
      expect(result).toBe(false);
    });
  });
});

describe('Performance Utilities', () => {
  describe('calculateResponseTime', () => {
    it('should calculate response time correctly', () => {
      const startTime = 1000;
      const endTime = 1500;
      const responseTime = performanceUtils.calculateResponseTime(startTime, endTime);
      
      expect(responseTime).toBe(500);
    });
  });

  describe('calculateAverageResponseTime', () => {
    it('should calculate average response time', () => {
      const responseTimes = [100, 200, 300, 400];
      const average = performanceUtils.calculateAverageResponseTime(responseTimes);
      
      expect(average).toBe(250);
    });

    it('should handle empty array', () => {
      const average = performanceUtils.calculateAverageResponseTime([]);
      expect(average).toBe(0);
    });
  });

  describe('calculateMedianResponseTime', () => {
    it('should calculate median response time for odd number of values', () => {
      const responseTimes = [100, 200, 300, 400, 500];
      const median = performanceUtils.calculateMedianResponseTime(responseTimes);
      
      expect(median).toBe(300);
    });

    it('should calculate median response time for even number of values', () => {
      const responseTimes = [100, 200, 300, 400];
      const median = performanceUtils.calculateMedianResponseTime(responseTimes);
      
      expect(median).toBe(250);
    });
  });

  describe('calculateSuccessRate', () => {
    it('should calculate success rate percentage', () => {
      const successRate = performanceUtils.calculateSuccessRate(80, 100);
      expect(successRate).toBe(80);
    });

    it('should handle zero total requests', () => {
      const successRate = performanceUtils.calculateSuccessRate(0, 0);
      expect(successRate).toBe(0);
    });
  });

  describe('detectPerformanceAnomalies', () => {
    it('should detect performance anomalies', () => {
      const responseTimes = [100, 105, 110, 200, 115, 120]; // 200 is an anomaly
      const result = performanceUtils.detectPerformanceAnomalies(responseTimes);
      
      expect(result.anomalies).toContain(200);
      expect(result.mean).toBeGreaterThan(0);
      expect(result.stdDev).toBeGreaterThan(0);
    });
  });

  describe('calculatePerformanceScore', () => {
    it('should calculate performance score', () => {
      const metrics = {
        responseTime: 100,
        successRate: 95,
        throughput: 50,
        errorRate: 5
      };
      
      const score = performanceUtils.calculatePerformanceScore(metrics);
      
      expect(score.score).toBeGreaterThan(0);
      expect(score.score).toBeLessThanOrEqual(100);
      expect(score.grade).toMatch(/[A-F]/);
    });
  });

  describe('calculateCpuUsage', () => {
    it('should calculate CPU usage with systeminformation', async () => {
      const result = await performanceUtils.calculateCpuUsage();
      expect(result.usage).toBeGreaterThanOrEqual(0);
      expect(result.usage).toBeLessThanOrEqual(100);
      expect(result.cores).toBeGreaterThan(0);
      expect(typeof result.load).toBe('number');
    });
  });

  describe('getDetailedCpuInfo', () => {
    it('should get detailed CPU information', async () => {
      const result = await performanceUtils.getDetailedCpuInfo();
      expect(result.manufacturer).toBeDefined();
      expect(result.brand).toBeDefined();
      expect(result.cores).toBeGreaterThan(0);
      expect(result.speed).toBeGreaterThan(0);
      expect(result.cache).toBeDefined();
    });
  });

  describe('getCpuLoadAverages', () => {
    it('should get CPU load averages', async () => {
      const result = await performanceUtils.getCpuLoadAverages();
      expect(result.load1).toBeGreaterThanOrEqual(0);
      expect(result.load5).toBeGreaterThanOrEqual(0);
      expect(result.load15).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('Workflow Utilities', () => {
  describe('validateWorkflowDefinition', () => {
    it('should validate valid workflow definition', () => {
      const workflow = {
        id: 'test-workflow',
        name: 'Test Workflow',
        steps: [
          {
            id: 'step1',
            name: 'Step 1',
            type: 'http_request',
            config: {}
          }
        ]
      };
      
      const result = workflowUtils.validateWorkflowDefinition(workflow);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing required fields', () => {
      const invalidWorkflow = {
        id: '',
        name: '',
        steps: []
      };
      
      const result = workflowUtils.validateWorkflowDefinition(invalidWorkflow);
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('calculateExecutionOrder', () => {
    it('should calculate correct execution order', () => {
      const steps = [
        {
          id: 'step1',
          config: {}
        },
        {
          id: 'step2',
          config: { dependencies: ['step1'] }
        },
        {
          id: 'step3',
          config: { dependencies: ['step2'] }
        }
      ];
      
      const executionOrder = workflowUtils.calculateExecutionOrder(steps);
      
      expect(executionOrder).toEqual(['step1', 'step2', 'step3']);
    });
  });

  describe('estimateExecutionTime', () => {
    it('should estimate execution time', () => {
      const steps = [
        {
          id: 'step1',
          type: 'http_request',
          config: {}
        },
        {
          id: 'step2',
          type: 'data_processing',
          config: {}
        }
      ];
      
      const estimate = workflowUtils.estimateExecutionTime(steps);
      
      expect(estimate.totalTime).toBeGreaterThan(0);
      expect(estimate.parallelTime).toBeGreaterThan(0);
      expect(estimate.breakdown).toBeDefined();
    });
  });

  describe('resolveVariableReferences', () => {
    it('should resolve variable references in templates', () => {
      const template = 'Hello {{name}}, your ID is {{id}}';
      const variables = {
        name: 'John',
        id: '12345'
      };
      
      const resolved = workflowUtils.resolveVariableReferences(template, variables);
      
      expect(resolved).toBe('Hello John, your ID is 12345');
    });

    it('should keep unresolved references', () => {
      const template = 'Hello {{name}}, your ID is {{id}}';
      const variables = {
        name: 'John'
      };
      
      const resolved = workflowUtils.resolveVariableReferences(template, variables);
      
      expect(resolved).toBe('Hello John, your ID is {{id}}');
    });
  });

  describe('extractVariableReferences', () => {
    it('should extract variable references from template', () => {
      const template = 'Hello {{name}}, your ID is {{id}} and status is {{status}}';
      const references = workflowUtils.extractVariableReferences(template);
      
      expect(references).toContain('name');
      expect(references).toContain('id');
      expect(references).toContain('status');
      expect(references).toHaveLength(3);
    });
  });
});
