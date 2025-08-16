// Intelligent test data generator for OpenAPI schemas

import { SchemaDefinition, Parameter } from '../types/index.js';
import { SchemaObject } from '../types/openapi.js';

export interface TestDataOptions {
  includeOptional?: boolean;
  generateEdgeCases?: boolean;
  useExamples?: boolean;
  locale?: string;
}

export interface TestDataScenario {
  name: string;
  description: string;
  data: unknown;
  isValid: boolean;
  tags: string[];
}

export class TestDataGenerator {
  private static readonly EMAIL_DOMAINS = ['example.com', 'test.org', 'demo.net'];
  private static readonly FIRST_NAMES = ['John', 'Jane', 'Alice', 'Bob', 'Charlie', 'Diana'];
  private static readonly LAST_NAMES = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia'];
  private static readonly COMPANIES = ['Acme Corp', 'Tech Solutions', 'Global Industries', 'Innovation Labs'];

  /**
   * Generate test data for a schema with multiple scenarios
   */
  generateTestScenarios(schema: SchemaDefinition, options: TestDataOptions = {}): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    // Valid data scenario
    scenarios.push({
      name: 'Valid Data',
      description: 'Standard valid data that meets all schema requirements',
      data: this.generateValidData(schema, options),
      isValid: true,
      tags: ['valid', 'standard']
    });

    if (options.generateEdgeCases) {
      // Edge case scenarios
      scenarios.push(...this.generateEdgeCaseScenarios(schema, options));
    }

    // Invalid data scenarios for testing error handling
    scenarios.push(...this.generateInvalidScenarios(schema, options));

    return scenarios;
  }

  /**
   * Generate valid test data for a schema
   */
  generateValidData(schema: SchemaDefinition, options: TestDataOptions = {}): unknown {
    if (options.useExamples && schema.example !== undefined) {
      return schema.example;
    }

    return this.generateDataForType(schema, options, true);
  }

  /**
   * Generate test data for request parameters
   */
  generateParameterData(parameters: Parameter[], options: TestDataOptions = {}): Record<string, unknown> {
    const data: Record<string, unknown> = {};

    for (const param of parameters) {
      if (param.required || options.includeOptional) {
        if (options.useExamples && param.example !== undefined) {
          data[param.name] = param.example;
        } else {
          data[param.name] = this.generateDataForType(param.schema, options, true);
        }
      }
    }

    return data;
  }

  /**
   * Generate test data for different content types
   */
  generateContentTypeData(
    contentType: string, 
    schema: SchemaDefinition, 
    options: TestDataOptions = {}
  ): unknown {
    const baseData = this.generateValidData(schema, options);

    switch (contentType) {
      case 'application/json':
        return baseData;
      
      case 'application/x-www-form-urlencoded':
        return this.convertToFormData(baseData);
      
      case 'multipart/form-data':
        return this.convertToMultipartData(baseData, schema);
      
      case 'text/plain':
        return this.convertToText(baseData);
      
      case 'application/xml':
        return this.convertToXML(baseData, schema);
      
      default:
        return baseData;
    }
  }

  private generateDataForType(
    schema: SchemaDefinition, 
    options: TestDataOptions, 
    isValid: boolean
  ): unknown {
    // Handle enum values
    if (schema.enum && schema.enum.length > 0) {
      return isValid ? schema.enum[0] : this.generateInvalidEnum(schema.enum);
    }

    switch (schema.type) {
      case 'string':
        return this.generateStringData(schema, options, isValid);
      
      case 'number':
      case 'integer':
        return this.generateNumberData(schema, options, isValid);
      
      case 'boolean':
        return isValid ? true : 'not-a-boolean';
      
      case 'array':
        return this.generateArrayData(schema, options, isValid);
      
      case 'object':
        return this.generateObjectData(schema, options, isValid);
      
      case 'null':
        return null;
      
      default:
        return isValid ? null : 'invalid-type';
    }
  }

  private generateStringData(
    schema: SchemaDefinition, 
    options: TestDataOptions, 
    isValid: boolean
  ): string {
    if (!isValid) {
      return this.generateInvalidString(schema);
    }

    // Handle specific formats
    switch (schema.format) {
      case 'email':
        return this.generateEmail();
      
      case 'uri':
      case 'url':
        return 'https://example.com/api/resource';
      
      case 'date':
        return new Date().toISOString().split('T')[0];
      
      case 'date-time':
        return new Date().toISOString();
      
      case 'time':
        return '14:30:00';
      
      case 'uuid':
        return this.generateUUID();
      
      case 'password':
        return 'SecurePassword123!';
      
      case 'byte':
        return Buffer.from('test data').toString('base64');
      
      case 'binary':
        return 'binary-data-placeholder';
      
      default:
        return this.generateGenericString(schema);
    }
  }

  private generateNumberData(
    schema: SchemaDefinition, 
    options: TestDataOptions, 
    isValid: boolean
  ): number {
    if (!isValid) {
      return schema.type === 'integer' ? 3.14 : NaN;
    }

    let value: number;

    if (schema.minimum !== undefined && schema.maximum !== undefined) {
      // Generate value within range
      const range = schema.maximum - schema.minimum;
      value = schema.minimum + (Math.random() * range);
    } else if (schema.minimum !== undefined) {
      value = schema.minimum + Math.random() * 100;
    } else if (schema.maximum !== undefined) {
      value = schema.maximum - Math.random() * 100;
    } else {
      value = Math.random() * 1000;
    }

    return schema.type === 'integer' ? Math.floor(value) : value;
  }

  private generateArrayData(
    schema: SchemaDefinition, 
    options: TestDataOptions, 
    isValid: boolean
  ): unknown[] {
    if (!isValid) {
      return 'not-an-array' as any;
    }

    const minItems = schema.minItems || 1;
    const maxItems = schema.maxItems || Math.max(minItems + 2, 3);
    const itemCount = Math.floor(Math.random() * (maxItems - minItems + 1)) + minItems;

    const items: unknown[] = [];
    
    if (schema.items) {
      for (let i = 0; i < itemCount; i++) {
        items.push(this.generateDataForType(schema.items, options, true));
      }
    }

    return items;
  }

  private generateObjectData(
    schema: SchemaDefinition, 
    options: TestDataOptions, 
    isValid: boolean
  ): Record<string, unknown> {
    if (!isValid) {
      return 'not-an-object' as any;
    }

    const obj: Record<string, unknown> = {};

    if (schema.properties) {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        const isRequired = schema.required?.includes(key) || false;
        
        if (isRequired || options.includeOptional) {
          obj[key] = this.generateDataForType(propSchema, options, true);
        }
      }
    }

    return obj;
  }

  private generateEdgeCaseScenarios(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    switch (schema.type) {
      case 'string':
        scenarios.push(...this.generateStringEdgeCases(schema, options));
        break;
      
      case 'number':
      case 'integer':
        scenarios.push(...this.generateNumberEdgeCases(schema, options));
        break;
      
      case 'array':
        scenarios.push(...this.generateArrayEdgeCases(schema, options));
        break;
      
      case 'object':
        scenarios.push(...this.generateObjectEdgeCases(schema, options));
        break;
    }

    return scenarios;
  }

  private generateInvalidScenarios(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    // Type mismatch scenarios
    scenarios.push({
      name: 'Type Mismatch',
      description: `Invalid type for ${schema.type} field`,
      data: this.generateDataForType(schema, options, false),
      isValid: false,
      tags: ['invalid', 'type-mismatch']
    });

    // Constraint violation scenarios
    if (schema.type === 'string') {
      if (schema.minLength) {
        scenarios.push({
          name: 'Too Short',
          description: 'String shorter than minimum length',
          data: 'x'.repeat(Math.max(0, schema.minLength - 1)),
          isValid: false,
          tags: ['invalid', 'constraint-violation', 'length']
        });
      }

      if (schema.maxLength) {
        scenarios.push({
          name: 'Too Long',
          description: 'String longer than maximum length',
          data: 'x'.repeat(schema.maxLength + 10),
          isValid: false,
          tags: ['invalid', 'constraint-violation', 'length']
        });
      }
    }

    if (schema.type === 'number' || schema.type === 'integer') {
      if (schema.minimum !== undefined) {
        scenarios.push({
          name: 'Below Minimum',
          description: 'Number below minimum value',
          data: schema.minimum - 1,
          isValid: false,
          tags: ['invalid', 'constraint-violation', 'range']
        });
      }

      if (schema.maximum !== undefined) {
        scenarios.push({
          name: 'Above Maximum',
          description: 'Number above maximum value',
          data: schema.maximum + 1,
          isValid: false,
          tags: ['invalid', 'constraint-violation', 'range']
        });
      }
    }

    return scenarios;
  }

  private generateStringEdgeCases(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    if (schema.minLength !== undefined) {
      scenarios.push({
        name: 'Minimum Length',
        description: 'String at minimum allowed length',
        data: 'x'.repeat(schema.minLength),
        isValid: true,
        tags: ['valid', 'edge-case', 'boundary']
      });
    }

    if (schema.maxLength !== undefined) {
      scenarios.push({
        name: 'Maximum Length',
        description: 'String at maximum allowed length',
        data: 'x'.repeat(schema.maxLength),
        isValid: true,
        tags: ['valid', 'edge-case', 'boundary']
      });
    }

    // Empty string
    scenarios.push({
      name: 'Empty String',
      description: 'Empty string value',
      data: '',
      isValid: (schema.minLength || 0) === 0,
      tags: ['edge-case', 'empty']
    });

    // Special characters
    scenarios.push({
      name: 'Special Characters',
      description: 'String with special characters',
      data: '!@#$%^&*()_+-=[]{}|;:,.<>?',
      isValid: true,
      tags: ['valid', 'edge-case', 'special-chars']
    });

    return scenarios;
  }

  private generateNumberEdgeCases(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    if (schema.minimum !== undefined) {
      scenarios.push({
        name: 'Minimum Value',
        description: 'Number at minimum allowed value',
        data: schema.minimum,
        isValid: true,
        tags: ['valid', 'edge-case', 'boundary']
      });
    }

    if (schema.maximum !== undefined) {
      scenarios.push({
        name: 'Maximum Value',
        description: 'Number at maximum allowed value',
        data: schema.maximum,
        isValid: true,
        tags: ['valid', 'edge-case', 'boundary']
      });
    }

    // Zero
    scenarios.push({
      name: 'Zero',
      description: 'Zero value',
      data: 0,
      isValid: (schema.minimum === undefined || schema.minimum <= 0) && 
               (schema.maximum === undefined || schema.maximum >= 0),
      tags: ['edge-case', 'zero']
    });

    return scenarios;
  }

  private generateArrayEdgeCases(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    // Empty array
    scenarios.push({
      name: 'Empty Array',
      description: 'Empty array',
      data: [],
      isValid: (schema.minItems || 0) === 0,
      tags: ['edge-case', 'empty']
    });

    if (schema.minItems !== undefined && schema.minItems > 0) {
      const items = [];
      for (let i = 0; i < schema.minItems; i++) {
        items.push(schema.items ? this.generateDataForType(schema.items, options, true) : null);
      }
      scenarios.push({
        name: 'Minimum Items',
        description: 'Array with minimum number of items',
        data: items,
        isValid: true,
        tags: ['valid', 'edge-case', 'boundary']
      });
    }

    return scenarios;
  }

  private generateObjectEdgeCases(
    schema: SchemaDefinition, 
    options: TestDataOptions
  ): TestDataScenario[] {
    const scenarios: TestDataScenario[] = [];

    // Empty object
    scenarios.push({
      name: 'Empty Object',
      description: 'Empty object with no properties',
      data: {},
      isValid: !schema.required || schema.required.length === 0,
      tags: ['edge-case', 'empty']
    });

    // Only required fields
    if (schema.required && schema.required.length > 0 && schema.properties) {
      const obj: Record<string, unknown> = {};
      for (const requiredField of schema.required) {
        if (schema.properties[requiredField]) {
          obj[requiredField] = this.generateDataForType(schema.properties[requiredField], options, true);
        }
      }
      scenarios.push({
        name: 'Required Fields Only',
        description: 'Object with only required fields',
        data: obj,
        isValid: true,
        tags: ['valid', 'edge-case', 'minimal']
      });
    }

    return scenarios;
  }

  // Helper methods for generating specific data types

  private generateEmail(): string {
    const firstName = TestDataGenerator.FIRST_NAMES[Math.floor(Math.random() * TestDataGenerator.FIRST_NAMES.length)];
    const lastName = TestDataGenerator.LAST_NAMES[Math.floor(Math.random() * TestDataGenerator.LAST_NAMES.length)];
    const domain = TestDataGenerator.EMAIL_DOMAINS[Math.floor(Math.random() * TestDataGenerator.EMAIL_DOMAINS.length)];
    return `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${domain}`;
  }

  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  private generateGenericString(schema: SchemaDefinition): string {
    const minLength = schema.minLength || 1;
    const maxLength = schema.maxLength || Math.max(minLength + 10, 20);
    const length = Math.floor(Math.random() * (maxLength - minLength + 1)) + minLength;
    
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  private generateInvalidString(schema: SchemaDefinition): unknown {
    // Return non-string types for invalid scenarios
    const invalidTypes = [123, true, [], {}];
    return invalidTypes[Math.floor(Math.random() * invalidTypes.length)];
  }

  private generateInvalidEnum(enumValues: unknown[]): unknown {
    // Generate a value that's not in the enum
    const invalidValues = ['invalid-enum-value', 999, true, null];
    for (const invalid of invalidValues) {
      if (!enumValues.includes(invalid)) {
        return invalid;
      }
    }
    return 'definitely-not-in-enum';
  }

  private convertToFormData(data: unknown): string {
    if (typeof data !== 'object' || data === null) {
      return String(data);
    }

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    }
    return params.toString();
  }

  private convertToMultipartData(data: unknown, schema: SchemaDefinition): Record<string, unknown> {
    // For multipart data, we'll return the data as-is but add file upload placeholders
    if (typeof data === 'object' && data !== null) {
      const result = { ...data as Record<string, unknown> };
      
      // Add file upload fields if schema suggests binary data
      if (schema.properties) {
        for (const [key, prop] of Object.entries(schema.properties)) {
          if (prop.type === 'string' && (prop.format === 'binary' || prop.format === 'byte')) {
            result[key] = {
              filename: 'test-file.txt',
              contentType: 'text/plain',
              data: 'file-content-placeholder'
            };
          }
        }
      }
      
      return result;
    }
    
    return { data };
  }

  private convertToText(data: unknown): string {
    if (typeof data === 'string') return data;
    return JSON.stringify(data);
  }

  private convertToXML(data: unknown, schema: SchemaDefinition): string {
    // Simple XML conversion - in a real implementation, this would be more sophisticated
    if (typeof data === 'object' && data !== null) {
      const rootName = schema.xml?.name || 'root';
      let xml = `<${rootName}>`;
      
      for (const [key, value] of Object.entries(data)) {
        if (value !== undefined && value !== null) {
          xml += `<${key}>${this.escapeXML(String(value))}</${key}>`;
        }
      }
      
      xml += `</${rootName}>`;
      return xml;
    }
    
    return `<root>${this.escapeXML(String(data))}</root>`;
  }

  private escapeXML(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}