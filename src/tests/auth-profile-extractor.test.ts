// Tests for Authentication Profile Extractor

import { describe, it, expect, beforeEach } from 'vitest';
import { AuthProfileExtractorImpl } from '../components/auth-profile-extractor.js';
import { OpenAPISpec } from '../types/openapi.js';
import { RouteInfo, AuthProfile } from '../types/index.js';

describe('AuthProfileExtractor', () => {
  let extractor: AuthProfileExtractorImpl;

  beforeEach(() => {
    extractor = new AuthProfileExtractorImpl();
  });

  describe('extractAuthProfiles', () => {
    it('should extract API key authentication', () => {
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
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(1);
      expect(profiles[0].id).toBe('ApiKeyAuth');
      expect(profiles[0].type).toBe('apiKey');
      expect(profiles[0].config.apiKeyHeader).toBe('X-API-Key');
      expect(profiles[0].config.apiKey).toBe('your-api-key');
    });

    it('should extract Bearer token authentication', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            BearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
              description: 'Bearer token authentication'
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(1);
      expect(profiles[0].id).toBe('BearerAuth');
      expect(profiles[0].type).toBe('bearer');
      expect(profiles[0].config.token).toBe('your-bearer-token');
    });

    it('should extract Basic authentication', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            BasicAuth: {
              type: 'http',
              scheme: 'basic',
              description: 'Basic authentication'
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(1);
      expect(profiles[0].id).toBe('BasicAuth');
      expect(profiles[0].type).toBe('basic');
      expect(profiles[0].config.username).toBe('username');
      expect(profiles[0].config.password).toBe('password');
    });

    it('should extract OAuth2 authentication', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            OAuth2: {
              type: 'oauth2',
              description: 'OAuth2 authentication',
              flows: {
                clientCredentials: {
                  tokenUrl: 'https://example.com/oauth/token',
                  scopes: {
                    'read': 'Read access',
                    'write': 'Write access',
                    'admin': 'Admin access'
                  }
                }
              }
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(1);
      expect(profiles[0].id).toBe('OAuth2');
      expect(profiles[0].type).toBe('oauth2');
      expect(profiles[0].config.clientId).toBe('your-client-id');
      expect(profiles[0].config.clientSecret).toBe('your-client-secret');
      expect(profiles[0].config.tokenUrl).toBe('https://example.com/oauth/token');
      expect(profiles[0].config.scopes).toEqual(['read', 'write', 'admin']);
    });

    it('should extract multiple authentication schemes', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            ApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            },
            BearerAuth: {
              type: 'http',
              scheme: 'bearer'
            },
            OAuth2: {
              type: 'oauth2',
              flows: {
                authorizationCode: {
                  authorizationUrl: 'https://example.com/oauth/authorize',
                  tokenUrl: 'https://example.com/oauth/token',
                  scopes: {
                    'read': 'Read access'
                  }
                }
              }
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(3);
      expect(profiles.map(p => p.type)).toEqual(['apiKey', 'bearer', 'oauth2']);
    });

    it('should handle specs without security schemes', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {}
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(0);
    });
  });

  describe('linkSecurityToEndpoints', () => {
    it('should link global security to all endpoints', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        security: [{ ApiKeyAuth: [] }],
        components: {
          securitySchemes: {
            ApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            }
          }
        }
      };

      const routes: RouteInfo[] = [
        {
          path: '/users',
          method: 'GET',
          responses: []
        }
      ];

      const linkedRoutes = extractor.linkSecurityToEndpoints(spec, routes);

      expect(linkedRoutes).toHaveLength(1);
      expect(linkedRoutes[0].security).toEqual([{ ApiKeyAuth: [] }]);
    });

    it('should prioritize operation-level security over global security', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        security: [{ ApiKeyAuth: [] }],
        components: {
          securitySchemes: {
            ApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            },
            BearerAuth: {
              type: 'http',
              scheme: 'bearer'
            }
          }
        }
      };

      const routes: RouteInfo[] = [
        {
          path: '/users',
          method: 'GET',
          security: [{ BearerAuth: [] }],
          responses: []
        }
      ];

      const linkedRoutes = extractor.linkSecurityToEndpoints(spec, routes);

      expect(linkedRoutes).toHaveLength(1);
      expect(linkedRoutes[0].security).toEqual([{ BearerAuth: [] }]);
    });
  });

  describe('generateCredentialTemplates', () => {
    it('should generate API key templates', () => {
      const authProfile: AuthProfile = {
        id: 'ApiKeyAuth',
        name: 'API Key Auth',
        type: 'apiKey',
        config: {
          apiKey: 'test-key',
          apiKeyHeader: 'X-API-Key'
        }
      };

      const templates = extractor.generateCredentialTemplates(authProfile);

      expect(templates.apiKey).toHaveLength(32);
      expect(templates.headerName).toBe('X-API-Key');
      expect(templates.example).toMatch(/^X-API-Key: [A-Za-z0-9]{32}$/);
    });

    it('should generate Bearer token templates', () => {
      const authProfile: AuthProfile = {
        id: 'BearerAuth',
        name: 'Bearer Auth',
        type: 'bearer',
        config: {
          token: 'test-token'
        }
      };

      const templates = extractor.generateCredentialTemplates(authProfile);

      expect(templates.token).toHaveLength(64);
      expect(templates.example).toMatch(/^Authorization: Bearer [A-Za-z0-9]{64}$/);
    });

    it('should generate Basic auth templates', () => {
      const authProfile: AuthProfile = {
        id: 'BasicAuth',
        name: 'Basic Auth',
        type: 'basic',
        config: {
          username: 'testuser',
          password: 'testpass'
        }
      };

      const templates = extractor.generateCredentialTemplates(authProfile);

      expect(templates.username).toBe('your-username');
      expect(templates.password).toBe('your-password');
      expect(templates.example).toContain('Authorization: Basic');
    });

    it('should generate OAuth2 templates', () => {
      const authProfile: AuthProfile = {
        id: 'OAuth2',
        name: 'OAuth2',
        type: 'oauth2',
        config: {
          clientId: 'test-client',
          clientSecret: 'test-secret',
          tokenUrl: 'https://example.com/token',
          scopes: ['read', 'write']
        }
      };

      const templates = extractor.generateCredentialTemplates(authProfile);

      expect(templates.clientId).toHaveLength(24);
      expect(templates.clientSecret).toHaveLength(48);
      expect(templates.tokenUrl).toBe('https://example.com/token');
      expect(templates.scopes).toBe('read write');
      expect(templates.example).toBe('Authorization: Bearer oauth-access-token');
    });
  });

  describe('validateAuthConfiguration', () => {
    it('should validate API key configuration', () => {
      const validProfile: AuthProfile = {
        id: 'ApiKeyAuth',
        name: 'API Key Auth',
        type: 'apiKey',
        config: {
          apiKey: 'actual-key',
          apiKeyHeader: 'X-API-Key'
        }
      };

      const result = extractor.validateAuthConfiguration(validProfile);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing API key', () => {
      const invalidProfile: AuthProfile = {
        id: 'ApiKeyAuth',
        name: 'API Key Auth',
        type: 'apiKey',
        config: {}
      };

      const result = extractor.validateAuthConfiguration(invalidProfile);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('API key is required');
    });

    it('should warn about placeholder values', () => {
      const placeholderProfile: AuthProfile = {
        id: 'ApiKeyAuth',
        name: 'API Key Auth',
        type: 'apiKey',
        config: {
          apiKey: 'your-api-key'
        }
      };

      const result = extractor.validateAuthConfiguration(placeholderProfile);

      expect(result.warnings.some(w => w.includes('placeholder'))).toBe(true);
    });

    it('should validate Bearer token configuration', () => {
      const validProfile: AuthProfile = {
        id: 'BearerAuth',
        name: 'Bearer Auth',
        type: 'bearer',
        config: {
          token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImp0aSI6IjEyMzQ1Njc4LTEyMzQtMTIzNC0xMjM0LTEyMzQ1Njc4OTAxMiIsImlhdCI6MTUxNjIzOTAyMiwiZXhwIjoxNTE2MjQyNjIyfQ.4Adcj3UFYzPUVaVF43FmMab6RlaQD8A9V8wFzzht-KQ'
        }
      };

      const result = extractor.validateAuthConfiguration(validProfile);

      expect(result.isValid).toBe(true);
      expect(result.suggestions.some(s => s.includes('JWT'))).toBe(true);
    });

    it('should validate OAuth2 configuration', () => {
      const validProfile: AuthProfile = {
        id: 'OAuth2',
        name: 'OAuth2',
        type: 'oauth2',
        config: {
          clientId: 'real-client-id',
          clientSecret: 'real-client-secret',
          tokenUrl: 'https://example.com/token',
          scopes: ['read', 'write']
        }
      };

      const result = extractor.validateAuthConfiguration(validProfile);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing OAuth2 credentials', () => {
      const invalidProfile: AuthProfile = {
        id: 'OAuth2',
        name: 'OAuth2',
        type: 'oauth2',
        config: {
          clientId: undefined,
          clientSecret: undefined
        }
      };

      const result = extractor.validateAuthConfiguration(invalidProfile);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Client ID for OAuth2 is required');
      expect(result.errors).toContain('Client secret for OAuth2 is required');
    });
  });

  describe('getEndpointSecurityInfo', () => {
    it('should get security info for all endpoints', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              security: [{ ApiKeyAuth: [] }],
              responses: { '200': { description: 'Success' } }
            },
            post: {
              security: [{ BearerAuth: ['write'] }],
              responses: { '201': { description: 'Created' } }
            }
          },
          '/public': {
            get: {
              responses: { '200': { description: 'Success' } }
            }
          }
        },
        components: {
          securitySchemes: {
            ApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            },
            BearerAuth: {
              type: 'http',
              scheme: 'bearer'
            }
          }
        }
      };

      const endpointInfo = extractor.getEndpointSecurityInfo(spec);

      expect(endpointInfo).toHaveLength(3);
      
      const getUsersInfo = endpointInfo.find(info => 
        info.endpoint === '/users' && info.method === 'GET'
      );
      expect(getUsersInfo?.requiredAuth).toHaveLength(1);
      expect(getUsersInfo?.requiredAuth[0].type).toBe('apiKey');

      const postUsersInfo = endpointInfo.find(info => 
        info.endpoint === '/users' && info.method === 'POST'
      );
      expect(postUsersInfo?.requiredAuth).toHaveLength(1);
      expect(postUsersInfo?.requiredAuth[0].type).toBe('bearer');
      expect(postUsersInfo?.scopes).toContain('write');

      const publicInfo = endpointInfo.find(info => 
        info.endpoint === '/public' && info.method === 'GET'
      );
      expect(publicInfo?.requiredAuth).toHaveLength(0);
    });
  });

  describe('generateAuthTestScenarios', () => {
    it('should generate test scenarios for API key auth', () => {
      const authProfile: AuthProfile = {
        id: 'ApiKeyAuth',
        name: 'API Key Auth',
        type: 'apiKey',
        config: {
          apiKey: 'test-key',
          apiKeyHeader: 'X-API-Key'
        }
      };

      const scenarios = extractor.generateAuthTestScenarios(authProfile);

      expect(scenarios.length).toBeGreaterThan(1);
      
      const validScenario = scenarios.find(s => s.testType === 'valid');
      expect(validScenario?.expectedResult).toBe('success');
      
      const invalidScenarios = scenarios.filter(s => s.testType === 'invalid');
      expect(invalidScenarios.length).toBeGreaterThan(0);
      expect(invalidScenarios.every(s => s.expectedResult === 'failure')).toBe(true);
    });

    it('should generate test scenarios for Bearer auth', () => {
      const authProfile: AuthProfile = {
        id: 'BearerAuth',
        name: 'Bearer Auth',
        type: 'bearer',
        config: {
          token: 'test-token'
        }
      };

      const scenarios = extractor.generateAuthTestScenarios(authProfile);

      expect(scenarios.length).toBeGreaterThan(1);
      
      const edgeCaseScenarios = scenarios.filter(s => s.testType === 'edge-case');
      expect(edgeCaseScenarios.length).toBeGreaterThan(0);
    });

    it('should generate test scenarios for OAuth2', () => {
      const authProfile: AuthProfile = {
        id: 'OAuth2',
        name: 'OAuth2',
        type: 'oauth2',
        config: {
          clientId: 'test-client',
          clientSecret: 'test-secret',
          scopes: ['read', 'write']
        }
      };

      const scenarios = extractor.generateAuthTestScenarios(authProfile);

      expect(scenarios.length).toBeGreaterThan(2);
      
      const scopeScenario = scenarios.find(s => s.name.includes('Scopes'));
      expect(scopeScenario).toBeDefined();
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle malformed security schemes gracefully', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            MalformedAuth: {
              type: 'unknown-type' as any
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(1);
      expect(profiles[0].type).toBe('bearer'); // Should default to bearer
    });

    it('should generate friendly names from scheme names', () => {
      const spec: OpenAPISpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            myApiKeyAuth: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            },
            user_bearer_token: {
              type: 'http',
              scheme: 'bearer'
            }
          }
        }
      };

      const profiles = extractor.extractAuthProfiles(spec);

      expect(profiles).toHaveLength(2);
      expect(profiles[0].name).toBe('My Api Key Auth');
      expect(profiles[1].name).toBe('User Bearer Token');
    });
  });
});