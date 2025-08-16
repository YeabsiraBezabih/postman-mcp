// Tests for Environment Generator

import { describe, it, expect, beforeEach } from 'vitest';
import { EnvironmentGeneratorImpl } from '../components/environment-generator.js';
import { OpenAPISpec, ServerObject } from '../types/openapi.js';
import { Environment } from '../types/index.js';

describe('EnvironmentGenerator', () => {
  let generator: EnvironmentGeneratorImpl;

  beforeEach(() => {
    generator = new EnvironmentGeneratorImpl();
  });

  describe('generateEnvironments', () => {
    it('should create default environment when no servers defined', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].id).toBe('default');
      expect(environments[0].name).toBe('Default Environment');
      expect(environments[0].baseUrl).toBe('http://localhost');
    });

    it('should generate environments from server definitions', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://api.example.com/v1',
            description: 'Production server'
          },
          {
            url: 'https://staging-api.example.com/v1',
            description: 'Staging server'
          }
        ]
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(2);
      expect(environments[0].name).toBe('Production Server');
      expect(environments[0].baseUrl).toBe('https://api.example.com/v1');
      expect(environments[1].name).toBe('Staging Server');
      expect(environments[1].baseUrl).toBe('https://staging-api.example.com/v1');
    });

    it('should handle servers with variables', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://{environment}.example.com/{version}',
            description: 'Configurable server',
            variables: {
              environment: {
                default: 'api',
                enum: ['api', 'staging', 'dev']
              },
              version: {
                default: 'v1',
                enum: ['v1', 'v2']
              }
            }
          }
        ]
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].baseUrl).toBe('https://api.example.com/v1');
      expect(environments[0].variables.environment).toBe('api');
      expect(environments[0].variables.version).toBe('v1');
    });

    it('should generate meaningful names from URLs when no description', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://api.example.com'
          },
          {
            url: 'https://staging-api.example.com'
          },
          {
            url: 'https://dev.example.com'
          }
        ]
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(3);
      expect(environments[0].name).toBe('API');
      expect(environments[1].name).toBe('Staging');
      expect(environments[2].name).toBe('Development');
    });
  });

  describe('resolveServerUrl', () => {
    it('should resolve URL with default variable values', () => {
      const server: ServerObject = {
        url: 'https://{environment}.example.com/{version}',
        variables: {
          environment: {
            default: 'api',
            enum: ['api', 'staging']
          },
          version: {
            default: 'v1'
          }
        }
      };

      const resolvedUrl = generator.resolveServerUrl(server);

      expect(resolvedUrl).toBe('https://api.example.com/v1');
    });

    it('should resolve URL with custom variable values', () => {
      const server: ServerObject = {
        url: 'https://{environment}.example.com/{version}',
        variables: {
          environment: {
            default: 'api',
            enum: ['api', 'staging']
          },
          version: {
            default: 'v1'
          }
        }
      };

      const customVariables = {
        environment: 'staging',
        version: 'v2'
      };

      const resolvedUrl = generator.resolveServerUrl(server, customVariables);

      expect(resolvedUrl).toBe('https://staging.example.com/v2');
    });

    it('should handle URLs without variables', () => {
      const server: ServerObject = {
        url: 'https://api.example.com/v1'
      };

      const resolvedUrl = generator.resolveServerUrl(server);

      expect(resolvedUrl).toBe('https://api.example.com/v1');
    });

    it('should normalize URLs by removing trailing slashes', () => {
      const server: ServerObject = {
        url: 'https://api.example.com/v1/'
      };

      const resolvedUrl = generator.resolveServerUrl(server);

      expect(resolvedUrl).toBe('https://api.example.com/v1');
    });
  });

  describe('extractServerVariables', () => {
    it('should extract variables with default values', () => {
      const server: ServerObject = {
        url: 'https://{environment}.example.com/{version}',
        variables: {
          environment: {
            default: 'api',
            description: 'Environment name',
            enum: ['api', 'staging']
          },
          version: {
            default: 'v1',
            description: 'API version'
          }
        }
      };

      const variables = generator.extractServerVariables(server);

      expect(variables).toEqual({
        environment: 'api',
        version: 'v1'
      });
    });

    it('should return empty object when no variables', () => {
      const server: ServerObject = {
        url: 'https://api.example.com'
      };

      const variables = generator.extractServerVariables(server);

      expect(variables).toEqual({});
    });
  });

  describe('generateEnvironmentName', () => {
    it('should use description when available', () => {
      const server: ServerObject = {
        url: 'https://api.example.com',
        description: 'Production API Server'
      };

      const name = generator.generateEnvironmentName(server, 0);

      expect(name).toBe('Production API Server');
    });

    it('should generate name from URL when no description', () => {
      const server: ServerObject = {
        url: 'https://staging-api.example.com'
      };

      const name = generator.generateEnvironmentName(server, 0);

      expect(name).toBe('Staging');
    });

    it('should use fallback name when URL parsing fails', () => {
      const server: ServerObject = {
        url: 'invalid-url'
      };

      const name = generator.generateEnvironmentName(server, 2);

      expect(name).toBe('Environment 3');
    });

    it('should sanitize names with special characters', () => {
      const server: ServerObject = {
        url: 'https://api.example.com',
        description: 'Production API (v2.0) - Main Server!'
      };

      const name = generator.generateEnvironmentName(server, 0);

      expect(name).toBe('Production API V2 0 - Main Server');
    });
  });

  describe('validateEnvironment', () => {
    it('should validate correct environment', () => {
      const environment: Environment = {
        id: 'prod',
        name: 'Production',
        baseUrl: 'https://api.example.com',
        variables: {
          apiKey: 'test-key'
        }
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing required fields', () => {
      const environment: Environment = {
        id: 'test',
        name: '',
        baseUrl: '',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Environment name is required');
      expect(result.errors).toContain('Base URL is required');
    });

    it('should detect invalid URL format', () => {
      const environment: Environment = {
        id: 'test',
        name: 'Test',
        baseUrl: 'not-a-valid-url',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Base URL is not a valid URL');
    });

    it('should warn about localhost usage', () => {
      const environment: Environment = {
        id: 'local',
        name: 'Local',
        baseUrl: 'http://localhost:3000',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.warnings.some(w => w.includes('localhost'))).toBe(true);
    });

    it('should warn about HTTP usage for non-localhost', () => {
      const environment: Environment = {
        id: 'insecure',
        name: 'Insecure',
        baseUrl: 'http://api.example.com',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.warnings.some(w => w.includes('HTTP instead of HTTPS'))).toBe(true);
    });

    it('should suggest removing trailing slash', () => {
      const environment: Environment = {
        id: 'test',
        name: 'Test',
        baseUrl: 'https://api.example.com/',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.suggestions.some(s => s.includes('trailing slash'))).toBe(true);
    });

    it('should warn about unresolved variables', () => {
      const environment: Environment = {
        id: 'test',
        name: 'Test',
        baseUrl: 'https://{environment}.example.com',
        variables: {}
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.warnings.some(w => w.includes('unresolved variables'))).toBe(true);
    });

    it('should warn about empty variable values', () => {
      const environment: Environment = {
        id: 'test',
        name: 'Test',
        baseUrl: 'https://api.example.com',
        variables: {
          apiKey: '',
          version: 'v1'
        }
      };

      const result = generator.validateEnvironment(environment);

      expect(result.isValid).toBe(true);
      expect(result.warnings.some(w => w.includes("Variable 'apiKey' has no value"))).toBe(true);
    });
  });

  describe('generateEnvironmentTemplates', () => {
    it('should generate templates with variable definitions', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://{environment}.example.com/{version}',
            description: 'Configurable server',
            variables: {
              environment: {
                default: 'api',
                description: 'Environment name',
                enum: ['api', 'staging', 'dev']
              },
              version: {
                default: 'v1',
                description: 'API version'
              }
            }
          }
        ]
      };

      const templates = generator.generateEnvironmentTemplates(spec);

      expect(templates).toHaveLength(1);
      expect(templates[0].name).toBe('Configurable Server');
      expect(templates[0].baseUrl).toBe('https://{environment}.example.com/{version}');
      expect(templates[0].variables.environment).toBeDefined();
      expect(templates[0].variables.environment.value).toBe('api');
      expect(templates[0].variables.environment.enum).toEqual(['api', 'staging', 'dev']);
      expect(templates[0].variables.version).toBeDefined();
      expect(templates[0].variables.version.value).toBe('v1');
    });

    it('should create default template when no servers', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const templates = generator.generateEnvironmentTemplates(spec);

      expect(templates).toHaveLength(1);
      expect(templates[0].name).toBe('Default Environment');
      expect(templates[0].baseUrl).toBe('http://localhost');
      expect(templates[0].variables).toEqual({});
    });
  });

  describe('generateEnvironmentVariations', () => {
    it('should generate staging and dev variations for production environment', () => {
      const baseEnvironment: Environment = {
        id: 'prod',
        name: 'Production',
        baseUrl: 'https://api.example.com',
        variables: {
          timeout: '30000'
        }
      };

      const variations = generator.generateEnvironmentVariations(baseEnvironment);

      expect(variations.length).toBeGreaterThan(1);
      
      const stagingEnv = variations.find(env => env.name.includes('Staging'));
      expect(stagingEnv).toBeDefined();
      expect(stagingEnv?.baseUrl).toBe('https://staging-api.example.com');
      
      const devEnv = variations.find(env => env.name.includes('Development'));
      expect(devEnv).toBeDefined();
      expect(devEnv?.baseUrl).toBe('https://dev-api.example.com');
    });

    it('should not generate variations for non-production URLs', () => {
      const baseEnvironment: Environment = {
        id: 'local',
        name: 'Local',
        baseUrl: 'http://localhost:3000',
        variables: {}
      };

      const variations = generator.generateEnvironmentVariations(baseEnvironment);

      expect(variations).toHaveLength(1);
      expect(variations[0]).toBe(baseEnvironment);
    });
  });

  describe('mergeEnvironments', () => {
    it('should merge user overrides with generated environments', () => {
      const generated: Environment[] = [
        {
          id: 'prod',
          name: 'Production',
          baseUrl: 'https://api.example.com',
          variables: { timeout: '30000' }
        }
      ];

      const overrides: Partial<Environment>[] = [
        {
          id: 'prod',
          variables: { timeout: '60000', apiKey: 'custom-key' }
        },
        {
          id: 'custom',
          name: 'Custom Environment',
          baseUrl: 'https://custom.example.com',
          variables: { custom: 'value' }
        }
      ];

      const merged = generator.mergeEnvironments(generated, overrides);

      expect(merged).toHaveLength(2);
      
      const prodEnv = merged.find(env => env.id === 'prod');
      expect(prodEnv?.variables.timeout).toBe('60000');
      expect(prodEnv?.variables.apiKey).toBe('custom-key');
      
      const customEnv = merged.find(env => env.id === 'custom');
      expect(customEnv).toBeDefined();
      expect(customEnv?.name).toBe('Custom Environment');
    });

    it('should ignore incomplete overrides', () => {
      const generated: Environment[] = [
        {
          id: 'prod',
          name: 'Production',
          baseUrl: 'https://api.example.com',
          variables: {}
        }
      ];

      const overrides: Partial<Environment>[] = [
        {
          id: 'incomplete'
          // Missing name and baseUrl
        }
      ];

      const merged = generator.mergeEnvironments(generated, overrides);

      expect(merged).toHaveLength(1);
      expect(merged[0].id).toBe('prod');
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle servers with complex variable patterns', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://{subdomain}.{domain}.{tld}/{path}',
            variables: {
              subdomain: { default: 'api' },
              domain: { default: 'example' },
              tld: { default: 'com' },
              path: { default: 'v1' }
            }
          }
        ]
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].baseUrl).toBe('https://api.example.com/v1');
    });

    it('should handle malformed URLs gracefully', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'not-a-valid-url-{variable}',
            variables: {
              variable: { default: 'value' }
            }
          }
        ]
      };

      const environments = generator.generateEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].baseUrl).toBe('https://not-a-valid-url-value');
    });

    it('should infer variable types correctly', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        servers: [
          {
            url: 'https://api.example.com',
            variables: {
              port: { default: '8080' },
              secure: { default: 'true' },
              baseUrl: { default: 'https://api.example.com' },
              name: { default: 'api-server' }
            }
          }
        ]
      };

      const templates = generator.generateEnvironmentTemplates(spec);

      expect(templates[0].variables.port.type).toBe('number');
      expect(templates[0].variables.secure.type).toBe('boolean');
      expect(templates[0].variables.baseUrl.type).toBe('url');
      expect(templates[0].variables.name.type).toBe('string');
    });
  });
});