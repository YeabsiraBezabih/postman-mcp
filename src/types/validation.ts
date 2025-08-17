// Comprehensive input validation and security types for the enhanced MCP Postman server

export type ValidationRuleType = 
  | 'required'           // Field is required
  | 'type'               // Data type validation
  | 'length'             // String/array length validation
  | 'range'              // Numeric range validation
  | 'pattern'            // Regex pattern validation
  | 'enum'               // Enumeration validation
  | 'format'             // Format validation (email, URL, etc.)
  | 'custom'             // Custom validation function
  | 'nested'             // Nested object validation
  | 'array'              // Array validation
  | 'security'           // Security-specific validation
  | 'sanitization';      // Input sanitization

export type DataType = 
  | 'string' 
  | 'number' 
  | 'boolean' 
  | 'object' 
  | 'array' 
  | 'null' 
  | 'undefined';

export type SecurityValidationType = 
  | 'sql_injection'      // SQL injection prevention
  | 'xss'                // Cross-site scripting prevention
  | 'path_traversal'     // Path traversal prevention
  | 'command_injection'  // Command injection prevention
  | 'file_upload'        // File upload validation
  | 'auth_bypass'        // Authentication bypass prevention
  | 'rate_limit'         // Rate limiting validation
  | 'input_size'         // Input size validation
  | 'content_type'       // Content type validation
  | 'encoding';          // Character encoding validation

export interface ValidationRule {
  type: ValidationRuleType;
  field: string;
  message: string;
  severity: 'warning' | 'error' | 'critical';
  
  // Type-specific validation properties
  expectedType?: DataType;
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  pattern?: string;
  enumValues?: unknown[];
  format?: string;
  customValidator?: (value: unknown) => boolean | string;
  
  // Security validation properties
  securityType?: SecurityValidationType;
  allowNull?: boolean;
  allowEmpty?: boolean;
  sanitize?: boolean;
  maxSize?: number; // For file uploads
  
  // Nested validation
  nestedRules?: ValidationRule[];
  arrayRules?: ValidationRule;
  
  // Metadata
  description?: string;
  examples?: unknown[];
  documentationUrl?: string;
}

export interface ValidationSchema {
  name: string;
  version: string;
  description?: string;
  rules: ValidationRule[];
  requiredFields: string[];
  optionalFields: string[];
  securityFields: string[];
  sanitizationRules: SanitizationRule[];
  examples: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface SanitizationRule {
  field: string;
  type: 'html' | 'sql' | 'path' | 'command' | 'encoding' | 'custom';
  action: 'escape' | 'remove' | 'encode' | 'normalize' | 'custom';
  pattern?: string;
  replacement?: string;
  customSanitizer?: (value: string) => string;
  preserveLength?: boolean;
  maxLength?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: InputValidationError[];
  warnings: ValidationWarning[];
  sanitizedData?: Record<string, unknown>;
  metadata: {
    validationTime: number;
    rulesApplied: number;
    sanitizationApplied: boolean;
    securityChecks: number;
  };
}

export interface InputValidationError {
  field: string;
  rule: ValidationRuleType;
  message: string;
  severity: 'error' | 'critical';
  value?: unknown;
  expected?: unknown;
  path?: string;
  suggestions?: string[];
}

export interface ValidationWarning {
  field: string;
  rule: ValidationRuleType;
  message: string;
  severity: 'warning';
  value?: unknown;
  suggestion?: string;
}

// Security validation interfaces
export interface SecurityValidationConfig {
  enableSqlInjectionProtection: boolean;
  enableXssProtection: boolean;
  enablePathTraversalProtection: boolean;
  enableCommandInjectionProtection: boolean;
  enableFileUploadValidation: boolean;
  enableAuthBypassProtection: boolean;
  enableRateLimitValidation: boolean;
  enableInputSizeValidation: boolean;
  enableContentTypeValidation: boolean;
  enableEncodingValidation: boolean;
  
  // Thresholds and limits
  maxInputSize: number; // in bytes
  maxFileSize: number; // in bytes
  allowedFileTypes: string[];
  blockedPatterns: (string | RegExp)[];
  rateLimitThreshold: number;
  
  // Sanitization settings
  enableHtmlSanitization: boolean;
  enableSqlSanitization: boolean;
  enablePathSanitization: boolean;
  enableCommandSanitization: boolean;
  
  // Logging and monitoring
  logSecurityViolations: boolean;
  alertOnSecurityViolations: boolean;
  blockOnSecurityViolations: boolean;
}

export interface SecurityValidationResult {
  secure: boolean;
  violations: SecurityViolation[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  blocked: boolean;
  sanitized: boolean;
  recommendations: string[];
}

export interface SecurityViolation {
  type: SecurityValidationType;
  field: string;
  value: string;
  risk: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  impact: string;
  remediation: string;
  blocked: boolean;
}

// Input sanitization interfaces
export interface SanitizationResult {
  original: unknown;
  sanitized: unknown;
  changes: SanitizationChange[];
  sanitizationApplied: boolean;
  metadata: {
    sanitizationTime: number;
    rulesApplied: number;
    charactersRemoved: number;
    charactersEscaped: number;
  };
}

export interface SanitizationChange {
  field: string;
  originalValue: string;
  sanitizedValue: string;
  changeType: 'escape' | 'remove' | 'encode' | 'normalize';
  rule: SanitizationRule;
  description: string;
}

// Rate limiting validation
export interface RateLimitValidation {
  endpoint: string;
  userId?: string;
  ipAddress?: string;
  requestCount: number;
  timeWindow: number; // in milliseconds
  limit: number;
  exceeded: boolean;
  resetTime: Date;
  remainingRequests: number;
  suggestions: string[];
}

// Content type validation
export interface ContentTypeValidation {
  expectedTypes: string[];
  actualType: string;
  valid: boolean;
  charset?: string;
  encoding?: string;
  boundary?: string;
  suggestions: string[];
}

// File upload validation
export interface FileUploadValidation {
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  content: Buffer;
  
  // Validation results
  sizeValid: boolean;
  typeValid: boolean;
  contentValid: boolean;
  securityValid: boolean;
  
  // Security checks
  containsExecutable: boolean;
  containsScripts: boolean;
  containsMacros: boolean;
  virusScanResult?: 'clean' | 'infected' | 'unknown';
  
  // Recommendations
  allowed: boolean;
  reason?: string;
  suggestions: string[];
}

// Validation context
export interface ValidationContext {
  endpoint: string;
  method: string;
  userId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Date;
  environment: string;
  authProfile?: string;
  requestId: string;
  
  // Rate limiting context
  rateLimitInfo?: RateLimitValidation;
  
  // Security context
  securityLevel: 'low' | 'medium' | 'high';
  trustedSource: boolean;
  previousViolations: number;
  
  // Performance context
  validationTimeout: number;
  enableCaching: boolean;
}

// Validation configuration
export interface ValidationConfig {
  // General validation settings
  enableValidation: boolean;
  strictMode: boolean;
  allowUnknownFields: boolean;
  enableWarnings: boolean;
  
  // Security settings
  security: SecurityValidationConfig;
  
  // Performance settings
  enableCaching: boolean;
  cacheSize: number;
  validationTimeout: number;
  
  // Logging settings
  logValidationErrors: boolean;
  logSecurityViolations: boolean;
  logPerformanceMetrics: boolean;
  
  // Custom settings
  customValidators: Record<string, (value: unknown) => boolean | string>;
  customSanitizers: Record<string, (value: string) => string>;
  customRules: ValidationRule[];
}
