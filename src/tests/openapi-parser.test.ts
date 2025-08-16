// Tests for OpenAPI Parser

import { describe, it, expect, beforeEach } from 'vitest';
import { OpenAPIParserImpl } from '../components/openapi-parser.js';
import { OpenAPISpec } from '../types/openapi.js';

describe('OpenAPIParser', () => {
  let parser: OpenAPIParserImpl;

  beforeEach(() => {
    parser = new OpenAPIParserImpl();
  });

  describe('parseSpec', () => {
    it('should parse valid JSON OpenAPI spec', async () => {
      const spec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'Get users',
              responses: {
                '200': {
                  description: 'Success',
                  content: {
                    'application/json': {
                      schema: { type: 'array', items: { type: 'object' } }
                    }
                  }
                }
              }
            }
          }
        }
      };

      const result = await parser.parseSpec(JSON.stringify(spec), 'json');

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.routes).toHaveLength(1);
      expect(result.routes[0].path).toBe('/users');
      expect(result.routes[0].method).toBe('GET');
    });

    it('should parse valid YAML OpenAPI spec', async () => {
      const yamlSpec = `
openapi: 3.0.0
info:
  title: Test API
  version: 1.0.0
paths:
  /users:
    post:
      summary: Create user
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                name:
                  type: string
                email:
                  type: string
                  format: email
      responses:
        '201':
          description: Created
`;

      const result = await parser.parseSpec(yamlSpec, 'yaml');

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.routes).toHaveLength(1);
      expect(result.routes[0].method).toBe('POST');
      expect(result.routes[0].requestBody).toBeDefined();
    });

    it('should handle invalid JSON', async () => {
      const invalidJson = '{ invalid json }';

      const result = await parser.parseSpec(invalidJson, 'json');

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].type).toBe('syntax');
    });

    it('should handle invalid YAML', async () => {
      const invalidYaml = `
openapi: 3.0.0
info:
  title: Test API
  version: 1.0.0
paths:
  /users:
    get:
      summary: Get users
      responses:
        200:
          description: Success
        - invalid yaml structure
`;

      const result = await parser.parseSpec(invalidYaml, 'yaml');

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].type).toBe('syntax');
    });

    it('should validate required OpenAPI fields', async () => {
      const incompleteSpec = {
        info: { title: 'Test API', version: '1.0.0' }
        // Missing openapi and paths
      };

      const result = await parser.parseSpec(JSON.stringify(incompleteSpec), 'json');

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.some(e => e.message.includes('openapi'))).toBe(true);
      expect(result.errors.some(e => e.message.includes('paths'))).toBe(true);
    });

    it('should reject unsupported OpenAPI versions', async () => {
      const oldSpec = {
        openapi: '2.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const result = await parser.parseSpec(JSON.stringify(oldSpec), 'json');

      expect(result.success).toBe(false);
      expect(result.errors.some(e => e.message.includes('3.x'))).toBe(true);
    });
  });

  describe('extractRoutes', () => {
    it('should extract routes from all HTTP methods', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: { summary: 'Get users', responses: { '200': { description: 'Success' } } },
            post: { summary: 'Create user', responses: { '201': { description: 'Created' } } },
            put: { summary: 'Update user', responses: { '200': { description: 'Updated' } } },
            patch: { summary: 'Patch user', responses: { '200': { description: 'Patched' } } },
            delete: { summary: 'Delete user', responses: { '204': { description: 'Deleted' } } }
          }
        }
      };

      const routes = parser.extractRoutes(spec);

      expect(routes).toHaveLength(5);
      expect(routes.map(r => r.method)).toEqual(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
    });

    it('should extract parameters correctly', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users/{id}': {
            parameters: [
              {
                name: 'id',
                in: 'path',
                required: true,
                schema: { type: 'string' }
              }
            ],
            get: {
              parameters: [
                {
                  name: 'include',
                  in: 'query',
                  schema: { type: 'string' }
                }
              ],
              responses: { '200': { description: 'Success' } }
            }
          }
        }
      };

      const routes = parser.extractRoutes(spec);

      expect(routes).toHaveLength(1);
      expect(routes[0].parameters).toHaveLength(2);
      expect(routes[0].parameters?.[0].name).toBe('id');
      expect(routes[0].parameters?.[0].in).toBe('path');
      expect(routes[0].parameters?.[0].required).toBe(true);
      expect(routes[0].parameters?.[1].name).toBe('include');
      expect(routes[0].parameters?.[1].in).toBe('query');
    });

    it('should extract request body information', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            post: {
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                        email: { type: 'string', format: 'email' }
                      }
                    }
                  }
                }
              },
              responses: { '201': { description: 'Created' } }
            }
          }
        }
      };

      const routes = parser.extractRoutes(spec);

      expect(routes).toHaveLength(1);
      expect(routes[0].requestBody).toBeDefined();
      expect(routes[0].requestBody?.required).toBe(true);
      expect(routes[0].requestBody?.content['application/json']).toBeDefined();
    });
  });

  describe('createEnvironments', () => {
    it('should create environments from servers', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [
          {
            url: 'https://api.example.com/v1',
            description: 'Production server'
          },
          {
            url: 'https://staging-api.example.com/v1',
            description: 'Staging server'
          }
        ],
        paths: {}
      };

      const environments = parser.createEnvironments(spec);

      expect(environments).toHaveLength(2);
      expect(environments[0].name).toBe('Production server');
      expect(environments[0].baseUrl).toBe('https://api.example.com/v1');
      expect(environments[1].name).toBe('Staging server');
      expect(environments[1].baseUrl).toBe('https://staging-api.example.com/v1');
    });

    it('should handle server variables', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [
          {
            url: 'https://{environment}.example.com/{version}',
            description: 'Configurable server',
            variables: {
              environment: {
                default: 'api',
                enum: ['api', 'staging']
              },
              version: {
                default: 'v1'
              }
            }
          }
        ],
        paths: {}
      };

      const environments = parser.createEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].baseUrl).toBe('https://api.example.com/v1');
      expect(environments[0].variables.environment).toBe('api');
      expect(environments[0].variables.version).toBe('v1');
    });

    it('should create default environment when no servers defined', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const environments = parser.createEnvironments(spec);

      expect(environments).toHaveLength(1);
      expect(environments[0].name).toBe('Default Environment');
      expect(environments[0].baseUrl).toBe('http://localhost');
    });
  });

  describe('createAuthProfiles', () => {
    it('should create auth profiles from security schemes', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            ApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key',
              description: 'API Key authentication'
            },
            BearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
              description: 'Bearer token authentication'
            },
            OAuth2: {
              type: 'oauth2',
              description: 'OAuth2 authentication',
              flows: {
                clientCredentials: {
                  tokenUrl: 'https://example.com/oauth/token',
                  scopes: {
                    'read': 'Read access',
                    'write': 'Write access'
                  }
                }
              }
            }
          }
        }
      };

      const authProfiles = parser.createAuthProfiles(spec);

      expect(authProfiles).toHaveLength(3);
      
      const apiKeyProfile = authProfiles.find(p => p.id === 'ApiKeyAuth');
      expect(apiKeyProfile?.type).toBe('apiKey');
      expect(apiKeyProfile?.config.apiKey).toBe('your-api-key');
      expect(apiKeyProfile?.config.apiKeyHeader).toBe('X-API-Key');

      const bearerProfile = authProfiles.find(p => p.id === 'BearerAuth');
      expect(bearerProfile?.type).toBe('bearer');
      expect(bearerProfile?.config.token).toBe('your-bearer-token');

      const oauthProfile = authProfiles.find(p => p.id === 'OAuth2');
      expect(oauthProfile?.type).toBe('oauth2');
      expect(oauthProfile?.config.clientId).toBe('your-client-id');
      expect(oauthProfile?.config.tokenUrl).toBe('https://example.com/oauth/token');
    });
  });

  describe('generateTemplates', () => {
    it('should generate request templates with proper URLs and headers', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {
          '/users/{id}': {
            get: {
              summary: 'Get user by ID',
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { type: 'string' }
                }
              ],
              responses: {
                '200': {
                  description: 'Success',
                  content: {
                    'application/json': {
                      schema: { type: 'object' }
                    }
                  }
                }
              }
            }
          }
        }
      };

      const templates = parser.generateTemplates(spec);

      expect(templates).toHaveLength(1);
      expect(templates[0].url).toBe('https://api.example.com/users/{{id}}');
      expect(templates[0].method).toBe('GET');
      expect(templates[0].headers.Accept).toBe('application/json');
    });

    it('should generate request body from schema', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {
          '/users': {
            post: {
              summary: 'Create user',
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        name: { type: 'string', example: 'John Doe' },
                        email: { type: 'string', format: 'email' },
                        age: { type: 'integer', minimum: 18 }
                      }
                    }
                  }
                }
              },
              responses: { '201': { description: 'Created' } }
            }
          }
        }
      };

      const templates = parser.generateTemplates(spec);

      expect(templates).toHaveLength(1);
      expect(templates[0].body).toBeDefined();
      expect(templates[0].headers['Content-Type']).toBe('application/json');
      
      const body = templates[0].body as any;
      expect(body.name).toBe('John Doe');
      expect(body.email).toBe('user@example.com');
      expect(body.age).toBe(18);
    });
  });

  describe('validateSpec', () => {
    it('should validate required fields', () => {
      const invalidSpec = {
        info: { title: 'Test API', version: '1.0.0' }
      };

      const errors = parser.validateSpec(invalidSpec);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some(e => e.message.includes('openapi'))).toBe(true);
      expect(errors.some(e => e.message.includes('paths'))).toBe(true);
    });

    it('should validate OpenAPI version', () => {
      const spec = {
        openapi: '2.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const errors = parser.validateSpec(spec);

      expect(errors.some(e => e.message.includes('3.x'))).toBe(true);
    });

    it('should pass validation for valid spec', () => {
      const spec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const errors = parser.validateSpec(spec);

      expect(errors).toHaveLength(0);
    });
  });
});