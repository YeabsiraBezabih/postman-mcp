// Comprehensive input validator for the enhanced MCP Postman server

import {
  ValidationRule,
  ValidationSchema,
  ValidationResult,
  InputValidationError,
  ValidationWarning,
  SecurityValidationResult,
  SecurityViolation,
  SanitizationRule,
  SanitizationResult,
  ValidationContext,
  ValidationConfig,
  RateLimitValidation,
} from '../types/validation.js';
import { v4 as uuidv4 } from 'uuid';

export class ComprehensiveInputValidator {
  private config: ValidationConfig;
  private validationCache: Map<string, ValidationResult> = new Map();
  private securityCache: Map<string, SecurityValidationResult> = new Map();
  private rateLimitStore: Map<string, RateLimitValidation> = new Map();

  constructor(config?: Partial<ValidationConfig>) {
    this.config = {
      enableValidation: true,
      strictMode: true,
      allowUnknownFields: false,
      enableWarnings: true,
      security: {
        enableSqlInjectionProtection: true,
        enableXssProtection: true,
        enablePathTraversalProtection: true,
        enableCommandInjectionProtection: true,
        enableFileUploadValidation: true,
        enableAuthBypassProtection: true,
        enableRateLimitValidation: true,
        enableInputSizeValidation: true,
        enableContentTypeValidation: true,
        enableEncodingValidation: true,
        maxInputSize: 1024 * 1024, // 1MB
        maxFileSize: 10 * 1024 * 1024, // 10MB
        allowedFileTypes: ['txt', 'json', 'yaml', 'xml', 'csv'],
        blockedPatterns: [
          /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
          /javascript:/gi,
          /vbscript:/gi,
          /onload\s*=/gi,
          /onerror\s*=/gi
        ],
        rateLimitThreshold: 100,
        enableHtmlSanitization: true,
        enableSqlSanitization: true,
        enablePathSanitization: true,
        enableCommandSanitization: true,
        logSecurityViolations: true,
        alertOnSecurityViolations: true,
        blockOnSecurityViolations: true
      },
      enableCaching: true,
      cacheSize: 1000,
      validationTimeout: 5000,
      logValidationErrors: true,
      logSecurityViolations: true,
      logPerformanceMetrics: true,
      customValidators: {},
      customSanitizers: {},
      customRules: [],
      ...config
    };
  }

  /**
   * Validate input data against a validation schema
   */
  async validateInput(
    data: unknown,
    schema: ValidationSchema,
    context?: Partial<ValidationContext>
  ): Promise<ValidationResult> {
    const startTime = Date.now();
    
    if (!this.config.enableValidation) {
      return {
        valid: true,
        errors: [],
        warnings: [],
        metadata: {
          validationTime: Date.now() - startTime,
          rulesApplied: 0,
          sanitizationApplied: false,
          securityChecks: 0
        }
      };
    }

    const validationContext: ValidationContext = {
      endpoint: context?.endpoint || 'unknown',
      method: context?.method || 'GET',
      userId: context?.userId,
      sessionId: context?.sessionId,
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
      timestamp: new Date(),
      environment: context?.environment || 'default',
      authProfile: context?.authProfile,
      requestId: context?.requestId || uuidv4(),
      securityLevel: context?.securityLevel || 'medium',
      trustedSource: context?.trustedSource || false,
      previousViolations: context?.previousViolations || 0,
      validationTimeout: this.config.validationTimeout,
      enableCaching: this.config.enableCaching
    };

    // Check cache if enabled
    if (this.config.enableCaching) {
      const cacheKey = this.generateCacheKey(data, schema, validationContext);
      const cachedResult = this.validationCache.get(cacheKey);
      if (cachedResult) {
        return cachedResult;
      }
    }

    try {
      // Apply validation rules
      const errors: InputValidationError[] = [];
      const warnings: ValidationWarning[] = [];
      let rulesApplied = 0;

      // Validate required fields
      for (const field of schema.requiredFields) {
        rulesApplied++;
        const fieldValue = this.getNestedValue(data, field);
        if (fieldValue === undefined || fieldValue === null) {
          errors.push({
            field,
            rule: 'required',
            message: `Field '${field}' is required`,
            severity: 'error',
            value: fieldValue,
            expected: 'non-null value',
            path: field
          });
        }
      }

      // Apply custom validation rules
      for (const rule of [...schema.rules, ...this.config.customRules]) {
        rulesApplied++;
        const ruleResult = await this.applyValidationRule(data, rule, validationContext);
        if (ruleResult.error) {
          errors.push(ruleResult.error);
        }
        if (ruleResult.warning) {
          warnings.push(ruleResult.warning);
        }
      }

      // Apply security validation
      const securityResult = await this.validateSecurity(data, validationContext);
      const securityChecks = securityResult.violations.length;

      // Apply sanitization if needed
      let sanitizedData: Record<string, unknown> | undefined;
      let sanitizationApplied = false;
      if (schema.sanitizationRules.length > 0 || this.config.security.enableHtmlSanitization) {
        const sanitizationResult = await this.sanitizeInput(data, schema.sanitizationRules, validationContext);
        sanitizedData = sanitizationResult.sanitized as Record<string, unknown>;
        sanitizationApplied = sanitizationResult.sanitizationApplied;
      }

      // Determine overall validity
      const valid = errors.length === 0 && !securityResult.blocked;

      const result: ValidationResult = {
        valid,
        errors,
        warnings,
        sanitizedData,
        metadata: {
          validationTime: Date.now() - startTime,
          rulesApplied,
          sanitizationApplied,
          securityChecks
        }
      };

      // Cache result if enabled
      if (this.config.enableCaching) {
        const cacheKey = this.generateCacheKey(data, schema, validationContext);
        this.cacheValidationResult(cacheKey, result);
      }

      // Log validation errors if enabled
      if (this.config.logValidationErrors && errors.length > 0) {
        console.warn(`Validation errors for ${validationContext.endpoint}:`, errors);
      }

      return result;
    } catch (error) {
      return {
        valid: false,
        errors: [{
          field: 'validation_system',
          rule: 'custom',
          message: `Validation system error: ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: 'critical',
          path: 'root'
        }],
        warnings: [],
        metadata: {
          validationTime: Date.now() - startTime,
          rulesApplied: 0,
          sanitizationApplied: false,
          securityChecks: 0
        }
      };
    }
  }

  /**
   * Apply a single validation rule
   */
  private async applyValidationRule(
    data: unknown,
    rule: ValidationRule,
    context: ValidationContext
  ): Promise<{ error?: InputValidationError; warning?: ValidationWarning }> {
    const fieldValue = this.getNestedValue(data, rule.field);
    
    try {
      switch (rule.type) {
        case 'type':
          return this.validateType(fieldValue, rule, context);
        case 'length':
          return this.validateLength(fieldValue, rule, context);
        case 'range':
          return this.validateRange(fieldValue, rule, context);
        case 'pattern':
          return this.validatePattern(fieldValue, rule, context);
        case 'enum':
          return this.validateEnum(fieldValue, rule, context);
        case 'format':
          return this.validateFormat(fieldValue, rule, context);
        case 'custom':
          return await this.validateCustom(fieldValue, rule, context);
        case 'nested':
          return await this.validateNested(fieldValue, rule, context);
        case 'array':
          return await this.validateArray(fieldValue, rule, context);
        case 'security':
          return this.validateSecurityField(fieldValue, rule, context);
        case 'sanitization':
          return this.validateSanitization(fieldValue, rule, context);
        default:
          return {};
      }
    } catch (error) {
      return {
        error: {
          field: rule.field,
          rule: rule.type,
          message: `Validation rule '${rule.type}' failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: 'error',
          value: fieldValue,
          path: rule.field
        }
      };
    }
  }

  /**
   * Validate data type
   */
  private validateType(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (rule.expectedType === undefined) return {};

    const actualType = this.getDataType(value);
    if (actualType !== rule.expectedType) {
      return {
        error: {
          field: rule.field,
          rule: 'type',
          message: `Expected type '${rule.expectedType}', got '${actualType}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: rule.expectedType,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate string/array length
   */
  private validateLength(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (rule.minLength === undefined && rule.maxLength === undefined) return {};

    let length: number;
    if (typeof value === 'string') {
      length = value.length;
    } else if (Array.isArray(value)) {
      length = value.length;
    } else {
      return {
        error: {
          field: rule.field,
          rule: 'length',
          message: `Cannot validate length for type '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    if (rule.minLength !== undefined && length < rule.minLength) {
      return {
        error: {
          field: rule.field,
          rule: 'length',
          message: `Minimum length is ${rule.minLength}, got ${length}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: `>= ${rule.minLength}`,
          path: rule.field
        }
      };
    }

    if (rule.maxLength !== undefined && length > rule.maxLength) {
      return {
        error: {
          field: rule.field,
          rule: 'length',
          message: `Maximum length is ${rule.maxLength}, got ${length}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: `<= ${rule.maxLength}`,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate numeric range
   */
  private validateRange(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext 
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (rule.minValue === undefined && rule.maxValue === undefined) return {};

    if (typeof value !== 'number') {
      return {
        error: {
          field: rule.field,
          rule: 'range',
          message: `Expected number, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    if (rule.minValue !== undefined && value < rule.minValue) {
      return {
        error: {
          field: rule.field,
          rule: 'range',
          message: `Minimum value is ${rule.minValue}, got ${value}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: `>= ${rule.minValue}`,
          path: rule.field
        }
      };
    }

    if (rule.maxValue !== undefined && value > rule.maxValue) {
      return {
        error: {
          field: rule.field,
          rule: 'range',
          message: `Maximum value is ${rule.maxValue}, got ${value}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: `<= ${rule.maxValue}`,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate regex pattern
   */
  private validatePattern(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (!rule.pattern) return {};

    if (typeof value !== 'string') {
      return {
        error: {
          field: rule.field,
          rule: 'pattern',
          message: `Expected string for pattern validation, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    try {
      const regex = new RegExp(rule.pattern);
      if (!regex.test(value)) {
        return {
          error: {
            field: rule.field,
            rule: 'pattern',
            message: `Value does not match pattern '${rule.pattern}'`,
            severity: rule.severity === 'warning' ? 'error' : rule.severity,
            value,
            expected: rule.pattern,
            path: rule.field
          }
        };
      }
    } catch (error) {
      return {
        error: {
          field: rule.field,
          rule: 'pattern',
          message: `Invalid regex pattern '${rule.pattern}': ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate enum values
   */
  private validateEnum(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (!rule.enumValues || rule.enumValues.length === 0) return {};

    if (!rule.enumValues.includes(value)) {
      return {
        error: {
          field: rule.field,
          rule: 'enum',
          message: `Value must be one of: ${rule.enumValues.join(', ')}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: rule.enumValues,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate format (email, URL, etc.)
   */
  private validateFormat(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (!rule.format) return {};

    if (typeof value !== 'string') {
      return {
        error: {
          field: rule.field,
          rule: 'format',
          message: `Expected string for format validation, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    let isValid = false;
    switch (rule.format) {
      case 'email':
        isValid = this.isValidEmail(value);
        break;
      case 'url':
        isValid = this.isValidUrl(value);
        break;
      case 'uuid':
        isValid = this.isValidUuid(value);
        break;
      case 'date':
        isValid = this.isValidDate(value);
        break;
      case 'ip':
        isValid = this.isValidIp(value);
        break;
      default:
        return {
          error: {
            field: rule.field,
            rule: 'format',
            message: `Unknown format '${rule.format}'`,
            severity: rule.severity === 'warning' ? 'error' : rule.severity,
            value,
            path: rule.field
          }
        };
    }

    if (!isValid) {
      return {
        error: {
          field: rule.field,
          rule: 'format',
          message: `Invalid ${rule.format} format`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          expected: rule.format,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate custom validation function
   */
  private async validateCustom(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): Promise<{ error?: InputValidationError; warning?: ValidationWarning }> {
    if (!rule.customValidator) return {};

    try {
      const result = rule.customValidator(value);
      if (typeof result === 'boolean') {
        if (!result) {
          return {
            error: {
              field: rule.field,
              rule: 'custom',
              message: `Custom validation failed for field '${rule.field}'`,
              severity: rule.severity === 'warning' ? 'error' : rule.severity,
              value,
              path: rule.field
            }
          };
        }
      } else if (typeof result === 'string') {
        return {
          error: {
            field: rule.field,
            rule: 'custom',
            message: result,
            severity: rule.severity === 'warning' ? 'error' : rule.severity,
            value,
            path: rule.field
          }
        };
      }
    } catch (error) {
      return {
        error: {
          field: rule.field,
          rule: 'custom',
          message: `Custom validation error: ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    return {};
  }

  /**
   * Validate nested object
   */
  private async validateNested(
    value: unknown,
    rule: ValidationRule,
    context: ValidationContext
  ): Promise<{ error?: InputValidationError; warning?: ValidationWarning }> {
    if (!rule.nestedRules || rule.nestedRules.length === 0) return {};

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return {
        error: {
          field: rule.field,
          rule: 'nested',
          message: `Expected object for nested validation, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    // Apply nested validation rules
    for (const nestedRule of rule.nestedRules) {
      const nestedResult = await this.applyValidationRule(value, nestedRule, context);
      if (nestedResult.error) {
        nestedResult.error.field = `${rule.field}.${nestedResult.error.field}`;
        nestedResult.error.path = `${rule.field}.${nestedResult.error.path}`;
        return nestedResult;
      }
    }

    return {};
  }

  /**
   * Validate array
   */
  private async validateArray(
    value: unknown,
    rule: ValidationRule,
    context: ValidationContext
  ): Promise<{ error?: InputValidationError; warning?: ValidationWarning }> {
    if (!rule.arrayRules) return Promise.resolve({});

    if (!Array.isArray(value)) {
      return Promise.resolve({
        error: {
          field: rule.field,
          rule: 'array',
          message: `Expected array, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      });
    }

    // Validate each array element
    for (let i = 0; i < value.length; i++) {
      const elementResult = await this.applyValidationRule(value[i], rule.arrayRules, context);
      if (elementResult.error) {
        elementResult.error.field = `${rule.field}[${i}]`;
        elementResult.error.path = `${rule.field}[${i}]`;
        return Promise.resolve(elementResult);
      }
    }

    return Promise.resolve({});
  }

  /**
   * Validate security-specific rules
   */
  private validateSecurityField(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (!rule.securityType) return {};

    if (typeof value !== 'string') {
      return {
        error: {
          field: rule.field,
          rule: 'security',
          message: `Expected string for security validation, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity,
          value,
          path: rule.field
        }
      };
    }

    // Apply security validation based on type
    switch (rule.securityType) {
      case 'sql_injection':
        if (this.containsSqlInjection(value)) {
          return {
            error: {
              field: rule.field,
              rule: 'security',
              message: 'Potential SQL injection detected',
              severity: 'critical',
              value,
              path: rule.field,
              suggestions: ['Use parameterized queries', 'Sanitize input data']
            }
          };
        }
        break;
      case 'xss':
        if (this.containsXss(value)) {
          return {
            error: {
              field: rule.field,
              rule: 'security',
              message: 'Potential XSS attack detected',
              severity: 'critical',
              value,
              path: rule.field,
              suggestions: ['HTML encode output', 'Use CSP headers']
            }
          };
        }
        break;
      case 'path_traversal':
        if (this.containsPathTraversal(value)) {
          return {
            error: {
              field: rule.field,
              rule: 'security',
              message: 'Potential path traversal attack detected',
              severity: 'critical',
              value,
              path: rule.field,
              suggestions: ['Validate file paths', 'Use path normalization']
            }
          };
        }
        break;
    }

    return {};
  }

  /**
   * Validate sanitization requirements
   */
  private validateSanitization(
    value: unknown,
    rule: ValidationRule,
    _context: ValidationContext
  ): { error?: InputValidationError; warning?: ValidationWarning } {
    if (!rule.sanitize) return {};

    if (typeof value !== 'string') {
      return {
        error: {
          field: rule.field,
          rule: 'sanitization',
          message: `Expected string for sanitization, got '${this.getDataType(value)}'`,
          severity: rule.severity === 'warning' ? 'error' : rule.severity ,
          value,
          path: rule.field
        }
      };
    }

    // Check if value needs sanitization
    if (this.needsSanitization(value)) {
      return {
        warning: {
          field: rule.field,
          rule: 'sanitization',
          message: 'Value contains potentially unsafe content and should be sanitized',
          severity: 'warning',
          value,
          suggestion: 'Apply appropriate sanitization before use'
        }
      };
    }

    return {};
  }

  /**
   * Perform comprehensive security validation
   */
  private async validateSecurity(
    data: unknown,
    context: ValidationContext
  ): Promise<SecurityValidationResult> {
    const violations: SecurityViolation[] = [];
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    // Check input size
    if (this.config.security.enableInputSizeValidation) {
      const inputSize = this.calculateInputSize(data);
      if (inputSize > this.config.security.maxInputSize) {
        violations.push({
          type: 'input_size',
          field: 'root',
          value: `Size: ${inputSize} bytes`,
          risk: 'high',
          description: 'Input size exceeds maximum allowed limit',
          impact: 'Potential DoS attack or resource exhaustion',
          remediation: 'Implement input size limits and validation',
          blocked: this.config.security.blockOnSecurityViolations
        });
        riskLevel = this.escalateRisk(riskLevel, 'high');
      }
    }

    // Check for blocked patterns
    if (this.config.security.blockedPatterns.length > 0) {
      const patternViolations = this.checkBlockedPatterns(data);
      violations.push(...patternViolations);
      if (patternViolations.some(v => v.risk === 'critical')) {
        riskLevel = 'critical';
      }
    }

    // Check rate limiting
    if (this.config.security.enableRateLimitValidation) {
      const rateLimitViolation = this.checkRateLimit(context);
      if (rateLimitViolation) {
        violations.push(rateLimitViolation);
        riskLevel = this.escalateRisk(riskLevel, rateLimitViolation.risk);
      }
    }

    // Determine if request should be blocked
    const blocked = violations.some(v => v.blocked);
    const sanitized = violations.some(v => v.risk === 'low');

    // Generate recommendations
    const recommendations = this.generateSecurityRecommendations(violations);

    // Log violations if enabled
    if (this.config.security.logSecurityViolations && violations.length > 0) {
      console.warn(`Security violations detected for ${context.endpoint}:`, violations);
    }

    return {
      secure: violations.length === 0,
      violations,
      riskLevel,
      blocked,
      sanitized,
      recommendations
    };
  }

  /**
   * Sanitize input data
   */
  private async sanitizeInput(
    data: unknown,
    rules: SanitizationRule[],
    _context: ValidationContext
  ): Promise<SanitizationResult> {
    const startTime = Date.now();
    const changes: any[] = [];
    let charactersRemoved = 0;
    let charactersEscaped = 0;
    let rulesApplied = 0;

    const sanitized = this.deepClone(data);

    for (const rule of rules) {
      rulesApplied++;
      const fieldValue = this.getNestedValue(sanitized, rule.field);
      
      if (typeof fieldValue === 'string') {
        const originalValue = fieldValue;
        let sanitizedValue = fieldValue;

        switch (rule.type) {
          case 'html':
            if (this.config.security.enableHtmlSanitization) {
              sanitizedValue = this.sanitizeHtml(fieldValue);
            }
            break;
          case 'sql':
            if (this.config.security.enableSqlSanitization) {
              sanitizedValue = this.sanitizeSql(fieldValue);
            }
            break;
          case 'path':
            if (this.config.security.enablePathSanitization) {
              sanitizedValue = this.sanitizePath(fieldValue);
            }
            break;
          case 'command':
            if (this.config.security.enableCommandSanitization) {
              sanitizedValue = this.sanitizeCommand(fieldValue);
            }
            break;
          case 'encoding':
            sanitizedValue = this.normalizeEncoding(fieldValue);
            break;
          case 'custom':
            if (rule.customSanitizer) {
              sanitizedValue = rule.customSanitizer(fieldValue);
            }
            break;
        }

        if (sanitizedValue !== originalValue) {
          this.setNestedValue(sanitized, rule.field, sanitizedValue);
          
          changes.push({
            field: rule.field,
            originalValue,
            sanitizedValue,
            changeType: rule.action,
            rule,
            description: `Sanitized ${rule.type} content`
          });

          charactersRemoved += originalValue.length - sanitizedValue.length;
          charactersEscaped += this.countEscapedCharacters(originalValue, sanitizedValue);
        }
      }
    }

    return {
      original: data,
      changes,
      sanitized: changes.length > 0 ? data : undefined,
      sanitizationApplied: changes.length > 0,
      metadata: {
        sanitizationTime: Date.now() - startTime,
        rulesApplied,
        charactersRemoved,
        charactersEscaped
      }
    };
  }

  // Helper methods
  private getDataType(value: unknown): string {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (Array.isArray(value)) return 'array';
    return typeof value;
  }

  private getNestedValue(obj: unknown, path: string): unknown {
    const keys = path.split('.');
    let current: any = obj;
    
    for (const key of keys) {
      if (current === null || current === undefined || typeof current !== 'object') {
        return undefined;
      }
      current = current[key];
    }
    
    return current;
  }

  private setNestedValue(obj: any, path: string, value: unknown): void {
    const keys = path.split('.');
    let current = obj;
    
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (current[key] === undefined || current[key] === null) {
        current[key] = {};
      }
      current = current[key];
    }
    
    current[keys[keys.length - 1]] = value;
  }

  private generateCacheKey(data: unknown, schema: ValidationSchema, context: ValidationContext): string {
    return `${schema.name}-${context.endpoint}-${context.method}-${JSON.stringify(data)}`;
  }

  private cacheValidationResult(key: string, result: ValidationResult): void {
    if (this.validationCache.size >= this.config.cacheSize) {
      const firstKey = this.validationCache.keys().next().value;
      if (firstKey) {
        this.validationCache.delete(firstKey);
      }
    }
    this.validationCache.set(key, result);
  }

  // Security validation methods
  private containsSqlInjection(value: string): boolean {
    const sqlPatterns = [
      /(\b(select|insert|update|delete|drop|create|alter|exec|execute|union|script)\b)/i,
      /(--|#|\/\*|\*\/)/,
      /(\b(and|or)\b\s+\d+\s*[=<>])/i
    ];
    return sqlPatterns.some(pattern => pattern.test(value));
  }

  private containsXss(value: string): boolean {
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /vbscript:/gi,
      /onload\s*=/gi,
      /onerror\s*=/gi,
      /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi
    ];
    return xssPatterns.some(pattern => pattern.test(value));
  }

  private containsPathTraversal(value: string): boolean {
    const pathPatterns = [
      /\.\.\//,
      /\.\.\\/,
      /\/etc\/passwd/,
      /\/windows\/system32/
    ];
    return pathPatterns.some(pattern => pattern.test(value));
  }

  private checkBlockedPatterns(data: unknown): SecurityViolation[] {
    const violations: SecurityViolation[] = [];
    
    const checkValue = (value: unknown, path: string) => {
      if (typeof value === 'string') {
        for (const pattern of this.config.security.blockedPatterns) {
          if (pattern instanceof RegExp && pattern.test(value)) {
            violations.push({
              type: 'xss',
              field: path,
              value: value.substring(0, 100) + (value.length > 100 ? '...' : ''),
              risk: 'critical',
              description: 'Blocked pattern detected in input',
              impact: 'Potential security attack',
              remediation: 'Block this input and investigate source',
              blocked: true
            });
          }
        }
      } else if (typeof value === 'object' && value !== null) {
        for (const [key, val] of Object.entries(value)) {
          checkValue(val, path ? `${path}.${key}` : key);
        }
      }
    };
    
    checkValue(data, '');
    return violations;
  }

  private checkRateLimit(context: ValidationContext): SecurityViolation | null {
    const key = `${context.ipAddress || 'unknown'}-${context.endpoint}`;
    const now = Date.now();
    const timeWindow = 60 * 1000; // 1 minute
    
    let rateLimit = this.rateLimitStore.get(key);
    if (!rateLimit) {
      rateLimit = {
        endpoint: context.endpoint,
        ipAddress: context.ipAddress,
        requestCount: 0,
        timeWindow,
        limit: this.config.security.rateLimitThreshold,
        exceeded: false,
        resetTime: new Date(now + timeWindow),
        remainingRequests: this.config.security.rateLimitThreshold,
        suggestions: []
      };
    }
    
    // Reset if time window has passed
    if (now > rateLimit.resetTime.getTime()) {
      rateLimit.requestCount = 0;
      rateLimit.resetTime = new Date(now + timeWindow);
      rateLimit.remainingRequests = rateLimit.limit;
      rateLimit.exceeded = false;
    }
    
    rateLimit.requestCount++;
    rateLimit.remainingRequests = Math.max(0, rateLimit.limit - rateLimit.requestCount);
    
    if (rateLimit.requestCount > rateLimit.limit) {
      rateLimit.exceeded = true;
      this.rateLimitStore.set(key, rateLimit);
      
      return {
        type: 'rate_limit',
        field: 'endpoint',
        value: `${rateLimit.requestCount} requests`,
        risk: 'medium',
        description: 'Rate limit exceeded',
        impact: 'Potential DoS attack or abuse',
        remediation: 'Implement rate limiting and monitoring',
        blocked: this.config.security.blockOnSecurityViolations
      };
    }
    
    this.rateLimitStore.set(key, rateLimit);
    return null;
  }

  private calculateInputSize(data: unknown): number {
    return JSON.stringify(data).length;
  }

  private escalateRisk(current: 'low' | 'medium' | 'high' | 'critical', newRisk: 'low' | 'medium' | 'high' | 'critical'): 'low' | 'medium' | 'high' | 'critical' {
    const levels = ['low', 'medium', 'high', 'critical'];
    const currentIndex = levels.indexOf(current);
    const newIndex = levels.indexOf(newRisk);
    return levels[Math.max(currentIndex, newIndex)] as 'low' | 'medium' | 'high' | 'critical';
  }

  private generateSecurityRecommendations(violations: SecurityViolation[]): string[] {
    const recommendations: string[] = [];
    
    if (violations.some(v => v.type === 'sql_injection')) {
      recommendations.push('Use parameterized queries or prepared statements');
    }
    
    if (violations.some(v => v.type === 'xss')) {
      recommendations.push('Implement proper output encoding and CSP headers');
    }
    
    if (violations.some(v => v.type === 'path_traversal')) {
      recommendations.push('Validate and normalize file paths before use');
    }
    
    if (violations.some(v => v.type === 'rate_limit')) {
      recommendations.push('Implement rate limiting and monitoring');
    }
    
    if (violations.length > 0) {
      recommendations.push('Review security configuration and input validation');
    }
    
    return recommendations;
  }

  // Format validation methods
  private isValidEmail(value: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  }

  private isValidUrl(value: string): boolean {
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }

  private isValidUuid(value: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  }

  private isValidDate(value: string): boolean {
    const date = new Date(value);
    return !isNaN(date.getTime());
  }

  private isValidIp(value: string): boolean {
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
    return ipv4Regex.test(value) || ipv6Regex.test(value);
  }

  // Sanitization methods
  private sanitizeHtml(value: string): string {
    return value
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');
  }

  private sanitizeSql(value: string): string {
    return value
      .replace(/'/g, "''")
      .replace(/--/g, '&#x2D;&#x2D;')
      .replace(/\/\*/g, '&#x2F;&#x2A;')
      .replace(/\*\//g, '&#x2A;&#x2F;');
  }

  private sanitizePath(value: string): string {
    return value
      .replace(/\.\./g, '')
      .replace(/[<>:"|?*]/g, '_')
      .replace(/\/{2,}/g, '/');
  }

  private sanitizeCommand(value: string): string {
    return value
      .replace(/[;&|`$()]/g, '')
      .replace(/\$\{/g, '')
      .replace(/\}/g, '');
  }

  private normalizeEncoding(value: string): string {
    return value.normalize('NFC');
  }

  private needsSanitization(value: string): boolean {
    return this.containsSqlInjection(value) || 
           this.containsXss(value) || 
           this.containsPathTraversal(value);
  }

  private countEscapedCharacters(original: string, sanitized: string): number {
    let count = 0;
    for (let i = 0; i < Math.min(original.length, sanitized.length); i++) {
      if (original[i] !== sanitized[i]) {
        count++;
      }
    }
    return count;
  }

  private deepClone<T>(obj: T): T {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }
    
    if (obj instanceof Date) {
      return new Date(obj.getTime()) as T;
    }
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.deepClone(item)) as T;
    }
    
    const cloned = {} as T;
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        cloned[key] = this.deepClone(obj[key]);
      }
    }
    
    return cloned;
  }
}

// Export the class
export default ComprehensiveInputValidator;
