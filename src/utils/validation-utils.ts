// Validation utility functions for the enhanced MCP Postman server

import { DataType, ValidationRule } from '../types/validation.js';

/**
 * Check if a value is of a specific data type
 */
export function isType(value: unknown, expectedType: DataType): boolean {
  switch (expectedType) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && !isNaN(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'array':
      return Array.isArray(value);
    default:
      return false;
  }
}

/**
 * Validate string length constraints
 */
export function validateStringLength(
  value: string,
  minLength?: number,
  maxLength?: number
): { valid: boolean; error?: string } {
  if (minLength !== undefined && value.length < minLength) {
    return {
      valid: false,
      error: `String must be at least ${minLength} characters long`
    };
  }
  
  if (maxLength !== undefined && value.length > maxLength) {
    return {
      valid: false,
      error: `String must be no more than ${maxLength} characters long`
    };
  }
  
  return { valid: true };
}

/**
 * Validate numeric range constraints
 */
export function validateNumericRange(
  value: number,
  minValue?: number,
  maxValue?: number
): { valid: boolean; error?: string } {
  if (minValue !== undefined && value < minValue) {
    return {
      valid: false,
      error: `Value must be at least ${minValue}`
    };
  }
  
  if (maxValue !== undefined && value > maxValue) {
    return {
      valid: false,
      error: `Value must be no more than ${maxValue}`
    };
  }
  
  return { valid: true };
}

/**
 * Validate enum values
 */
export function validateEnum(
  value: unknown,
  enumValues: unknown[]
): { valid: boolean; error?: string } {
  if (!enumValues.includes(value)) {
    return {
      valid: false,
      error: `Value must be one of: ${enumValues.join(', ')}`
    };
  }
  
  return { valid: true };
}

/**
 * Validate regex pattern
 */
export function validatePattern(
  value: string,
  pattern: string
): { valid: boolean; error?: string } {
  try {
    const regex = new RegExp(pattern);
    if (!regex.test(value)) {
      return {
        valid: false,
        error: `Value does not match required pattern: ${pattern}`
      };
    }
    
    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: `Invalid regex pattern: ${pattern}`
    };
  }
}

/**
 * Validate email format
 */
export function validateEmail(email: string): { valid: boolean; error?: string } {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
  if (!emailRegex.test(email)) {
    return {
      valid: false,
      error: 'Invalid email format'
    };
  }
  
  return { valid: true };
}

/**
 * Validate URL format
 */
export function validateUrl(url: string): { valid: boolean; error?: string } {
  try {
    new URL(url);
    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: 'Invalid URL format'
    };
  }
}

/**
 * Validate required fields
 */
export function validateRequired(
  value: unknown,
  fieldName: string
): { valid: boolean; error?: string } {
  if (value === undefined || value === null || value === '') {
    return {
      valid: false,
      error: `${fieldName} is required`
    };
  }
  
  return { valid: true };
}

/**
 * Validate nested object
 */
export function validateNestedObject(
  value: unknown,
  rules: ValidationRule[]
): { valid: boolean; errors: string[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      valid: false,
      errors: ['Value must be an object']
    };
  }
  
  const errors: string[] = [];
  const obj = value as Record<string, unknown>;
  
  for (const rule of rules) {
    const fieldValue = obj[rule.field];
    const validationResult = validateField(fieldValue, rule);
    
    if (!validationResult.valid) {
      errors.push(validationResult.error!);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate array
 */
export function validateArray(
  value: unknown,
  itemRule?: ValidationRule
): { valid: boolean; errors: string[] } {
  if (!Array.isArray(value)) {
    return {
      valid: false,
      errors: ['Value must be an array']
    };
  }
  
  if (!itemRule) {
    return { valid: true, errors: [] };
  }
  
  const errors: string[] = [];
  
  for (let i = 0; i < value.length; i++) {
    const itemValidation = validateField(value[i], itemRule);
    if (!itemValidation.valid) {
      errors.push(`Item ${i}: ${itemValidation.error}`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate a single field against a validation rule
 */
export function validateField(
  value: unknown,
  rule: ValidationRule
): { valid: boolean; error?: string } {
  // Check required first
  if (rule.type === 'required') {
    const requiredValidation = validateRequired(value, rule.field);
    if (!requiredValidation.valid) {
      return requiredValidation;
    }
  }
  
  // Skip further validation if value is undefined/null and not required
  if (value === undefined || value === null) {
    return { valid: true };
  }
  
  // Type validation
  if (rule.expectedType && !isType(value, rule.expectedType)) {
    return {
      valid: false,
      error: `Expected ${rule.expectedType}, got ${typeof value}`
    };
  }
  
  // Type-specific validations
  switch (rule.type) {
    case 'length':
      if (typeof value === 'string') {
        return validateStringLength(value, rule.minLength, rule.maxLength);
      }
      if (Array.isArray(value)) {
        return validateNumericRange(value.length, rule.minLength, rule.maxLength);
      }
      break;
      
    case 'range':
      if (typeof value === 'number') {
        return validateNumericRange(value, rule.minValue, rule.maxValue);
      }
      break;
      
    case 'pattern':
      if (typeof value === 'string' && rule.pattern) {
        return validatePattern(value, rule.pattern);
      }
      break;
      
    case 'enum':
      if (rule.enumValues) {
        return validateEnum(value, rule.enumValues);
      }
      break;
      
    case 'format':
      if (typeof value === 'string' && rule.format) {
        switch (rule.format) {
          case 'email':
            return validateEmail(value);
          case 'url':
            return validateUrl(value);
          default:
            // Custom format validation could be added here
            return { valid: true };
        }
      }
      break;
      
    case 'nested':
      if (rule.nestedRules) {
        return validateNestedObject(value, rule.nestedRules);
      }
      break;
      
    case 'array':
      if (rule.arrayRules) {
        return validateArray(value, rule.arrayRules);
      }
      break;
      
    case 'custom':
      if (rule.customValidator) {
        const result = rule.customValidator(value);
        if (typeof result === 'string') {
          return { valid: false, error: result };
        }
        return { valid: result };
      }
      break;
  }
  
  return { valid: true };
}

/**
 * Validate an object against a validation schema
 */
export function validateObject(
  value: unknown,
  schema: { rules: ValidationRule[] }
): { valid: boolean; errors: string[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      valid: false,
      errors: ['Value must be an object']
    };
  }
  
  return validateNestedObject(value, schema.rules);
}

/**
 * Sanitize string input
 */
export function sanitizeString(input: string): string {
  return input
    .trim()
    .replace(/[<>]/g, '') // Remove potential HTML tags
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/data:/gi, ''); // Remove data: protocol
}

/**
 * Sanitize object input recursively
 */
export function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeString(value);
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}
