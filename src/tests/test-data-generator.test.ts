// Tests for Test Data Generator

import { describe, it, expect, beforeEach } from 'vitest';
import { TestDataGenerator, TestDataOptions } from '../components/test-data-generator.js';
import { SchemaDefinition, Parameter } from '../types/index.js';

describe('TestDataGenerator', () => {
  let generator: TestDataGenerator;

  beforeEach(() => {
    generator = new TestDataGenerator();
  });

  describe('generateValidData', () => {
    it('should generate string data', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        minLength: 5,
        maxLength: 10
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('string');
      expect((data as string).length).toBeGreaterThanOrEqual(5);
      expect((data as string).length).toBeLessThanOrEqual(10);
    });

    it('should generate email format strings', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        format: 'email'
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('string');
      expect(data).toMatch(/^[^@]+@[^@]+\.[^@]+$/);
    });

    it('should generate UUID format strings', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        format: 'uuid'
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('string');
      expect(data).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    });

    it('should generate date format strings', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        format: 'date'
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('string');
      expect(data).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('should generate date-time format strings', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        format: 'date-time'
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('string');
      expect(data).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it('should generate integer data within range', () => {
      const schema: SchemaDefinition = {
        type: 'integer',
        minimum: 10,
        maximum: 20
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('number');
      expect(Number.isInteger(data as number)).toBe(true);
      expect(data).toBeGreaterThanOrEqual(10);
      expect(data).toBeLessThanOrEqual(20);
    });

    it('should generate number data within range', () => {
      const schema: SchemaDefinition = {
        type: 'number',
        minimum: 1.5,
        maximum: 5.5
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('number');
      expect(data).toBeGreaterThanOrEqual(1.5);
      expect(data).toBeLessThanOrEqual(5.5);
    });

    it('should generate boolean data', () => {
      const schema: SchemaDefinition = {
        type: 'boolean'
      };

      const data = generator.generateValidData(schema);

      expect(typeof data).toBe('boolean');
    });

    it('should generate array data', () => {
      const schema: SchemaDefinition = {
        type: 'array',
        items: {
          type: 'string'
        },
        minItems: 2,
        maxItems: 5
      };

      const data = generator.generateValidData(schema);

      expect(Array.isArray(data)).toBe(true);
      expect((data as unknown[]).length).toBeGreaterThanOrEqual(2);
      expect((data as unknown[]).length).toBeLessThanOrEqual(5);
      expect((data as unknown[]).every(item => typeof item === 'string')).toBe(true);
    });

    it('should generate object data', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'integer', minimum: 0 },
          email: { type: 'string', format: 'email' }
        },
        required: ['name', 'email']
      };

      const data = generator.generateValidData(schema, { includeOptional: true });

      expect(typeof data).toBe('object');
      expect(data).not.toBeNull();
      
      const obj = data as Record<string, unknown>;
      expect(typeof obj.name).toBe('string');
      expect(typeof obj.age).toBe('number');
      expect(typeof obj.email).toBe('string');
      expect(obj.email).toMatch(/^[^@]+@[^@]+\.[^@]+$/);
    });

    it('should use example values when available', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        example: 'test-example'
      };

      const data = generator.generateValidData(schema, { useExamples: true });

      expect(data).toBe('test-example');
    });

    it('should handle enum values', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        enum: ['red', 'green', 'blue']
      };

      const data = generator.generateValidData(schema);

      expect(['red', 'green', 'blue']).toContain(data);
    });
  });

  describe('generateParameterData', () => {
    it('should generate data for required parameters', () => {
      const parameters: Parameter[] = [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' }
        },
        {
          name: 'limit',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 100 }
        }
      ];

      const data = generator.generateParameterData(parameters);

      expect(data.id).toBeDefined();
      expect(typeof data.id).toBe('string');
      expect(data.limit).toBeUndefined(); // Optional parameter not included by default
    });

    it('should include optional parameters when requested', () => {
      const parameters: Parameter[] = [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' }
        },
        {
          name: 'limit',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 100 }
        }
      ];

      const data = generator.generateParameterData(parameters, { includeOptional: true });

      expect(data.id).toBeDefined();
      expect(data.limit).toBeDefined();
      expect(typeof data.limit).toBe('number');
    });

    it('should use parameter examples when available', () => {
      const parameters: Parameter[] = [
        {
          name: 'userId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          example: 'user-123'
        }
      ];

      const data = generator.generateParameterData(parameters, { useExamples: true });

      expect(data.userId).toBe('user-123');
    });
  });

  describe('generateContentTypeData', () => {
    it('should generate JSON data', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' }
        }
      };

      const data = generator.generateContentTypeData('application/json', schema);

      expect(typeof data).toBe('object');
      expect(data).not.toBeNull();
    });

    it('should generate form-urlencoded data', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'integer' }
        },
        required: ['name', 'age']
      };

      const data = generator.generateContentTypeData('application/x-www-form-urlencoded', schema);

      expect(typeof data).toBe('string');
      expect(data).toContain('name=');
      expect(data).toContain('age=');
    });

    it('should generate multipart form data', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          file: { type: 'string', format: 'binary' }
        },
        required: ['name', 'file']
      };

      const data = generator.generateContentTypeData('multipart/form-data', schema);

      expect(typeof data).toBe('object');
      expect(data).not.toBeNull();
      
      const obj = data as Record<string, unknown>;
      expect(obj.name).toBeDefined();
      expect(obj.file).toBeDefined();
      expect(typeof obj.file).toBe('object');
    });

    it('should generate plain text data', () => {
      const schema: SchemaDefinition = {
        type: 'string'
      };

      const data = generator.generateContentTypeData('text/plain', schema);

      expect(typeof data).toBe('string');
    });

    it('should generate XML data', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          value: { type: 'integer' }
        },
        required: ['name', 'value']
      };

      const data = generator.generateContentTypeData('application/xml', schema);

      expect(typeof data).toBe('string');
      expect(data).toContain('<root>');
      expect(data).toContain('</root>');
      expect(data).toContain('<name>');
      expect(data).toContain('<value>');
    });
  });

  describe('generateTestScenarios', () => {
    it('should generate valid and invalid scenarios', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        minLength: 3,
        maxLength: 10
      };

      const scenarios = generator.generateTestScenarios(schema);

      expect(scenarios.length).toBeGreaterThan(1);
      
      const validScenarios = scenarios.filter(s => s.isValid);
      const invalidScenarios = scenarios.filter(s => !s.isValid);
      
      expect(validScenarios.length).toBeGreaterThan(0);
      expect(invalidScenarios.length).toBeGreaterThan(0);
    });

    it('should generate edge case scenarios when requested', () => {
      const schema: SchemaDefinition = {
        type: 'string',
        minLength: 5,
        maxLength: 20
      };

      const scenarios = generator.generateTestScenarios(schema, { generateEdgeCases: true });

      const edgeCaseScenarios = scenarios.filter(s => s.tags.includes('edge-case'));
      expect(edgeCaseScenarios.length).toBeGreaterThan(0);
      
      // Should have minimum length edge case
      const minLengthScenario = edgeCaseScenarios.find(s => s.name === 'Minimum Length');
      expect(minLengthScenario).toBeDefined();
      expect((minLengthScenario?.data as string).length).toBe(5);
    });

    it('should generate constraint violation scenarios', () => {
      const schema: SchemaDefinition = {
        type: 'integer',
        minimum: 10,
        maximum: 100
      };

      const scenarios = generator.generateTestScenarios(schema);

      const constraintViolations = scenarios.filter(s => 
        s.tags.includes('constraint-violation')
      );
      
      expect(constraintViolations.length).toBeGreaterThan(0);
      
      const belowMin = constraintViolations.find(s => s.name === 'Below Minimum');
      expect(belowMin).toBeDefined();
      expect(belowMin?.data).toBe(9);
      
      const aboveMax = constraintViolations.find(s => s.name === 'Above Maximum');
      expect(aboveMax).toBeDefined();
      expect(aboveMax?.data).toBe(101);
    });

    it('should generate scenarios for complex objects', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1 },
          age: { type: 'integer', minimum: 0, maximum: 150 },
          email: { type: 'string', format: 'email' }
        },
        required: ['name', 'email']
      };

      const scenarios = generator.generateTestScenarios(schema, { 
        generateEdgeCases: true,
        includeOptional: true 
      });

      expect(scenarios.length).toBeGreaterThan(3);
      
      const validScenario = scenarios.find(s => s.name === 'Valid Data');
      expect(validScenario).toBeDefined();
      expect(validScenario?.isValid).toBe(true);
      
      const obj = validScenario?.data as Record<string, unknown>;
      expect(obj.name).toBeDefined();
      expect(obj.email).toBeDefined();
      expect(obj.age).toBeDefined();
    });

    it('should handle array schemas', () => {
      const schema: SchemaDefinition = {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 5
      };

      const scenarios = generator.generateTestScenarios(schema, { generateEdgeCases: true });

      const validScenario = scenarios.find(s => s.name === 'Valid Data');
      expect(validScenario).toBeDefined();
      expect(Array.isArray(validScenario?.data)).toBe(true);
      
      const emptyArrayScenario = scenarios.find(s => s.name === 'Empty Array');
      expect(emptyArrayScenario).toBeDefined();
      expect(emptyArrayScenario?.isValid).toBe(false); // minItems is 1
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle schemas without type', () => {
      const schema: SchemaDefinition = {};

      const data = generator.generateValidData(schema);

      expect(data).toBeNull();
    });

    it('should handle null schemas gracefully', () => {
      const schema: SchemaDefinition = { type: 'null' };

      const data = generator.generateValidData(schema);

      expect(data).toBeNull();
    });

    it('should generate realistic data for common patterns', () => {
      const userSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          firstName: { type: 'string' },
          lastName: { type: 'string' },
          email: { type: 'string', format: 'email' },
          age: { type: 'integer', minimum: 18, maximum: 100 },
          isActive: { type: 'boolean' }
        },
        required: ['firstName', 'lastName', 'email']
      };

      const data = generator.generateValidData(userSchema, { includeOptional: true });

      const user = data as Record<string, unknown>;
      expect(typeof user.firstName).toBe('string');
      expect(typeof user.lastName).toBe('string');
      expect(typeof user.email).toBe('string');
      expect(user.email).toMatch(/^[^@]+@[^@]+\.[^@]+$/);
      expect(typeof user.age).toBe('number');
      expect(user.age).toBeGreaterThanOrEqual(18);
      expect(user.age).toBeLessThanOrEqual(100);
      expect(typeof user.isActive).toBe('boolean');
    });
  });
});