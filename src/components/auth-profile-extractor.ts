// Authentication profile extractor for OpenAPI security schemes

import { 
  OpenAPISpec, 
  SecuritySchemeObject, 
  ReferenceObject,
  OperationObject,
  OAuthFlowsObject,
  OAuthFlowObject
} from '../types/openapi.js';
import { 
  AuthProfile, 
  AuthConfig, 
  RouteInfo, 
  SecurityRequirement 
} from '../types/index.js';

export interface AuthProfileExtractor {
  extractAuthProfiles(spec: OpenAPISpec): AuthProfile[];
  linkSecurityToEndpoints(spec: OpenAPISpec, routes: RouteInfo[]): RouteInfo[];
  generateCredentialTemplates(authProfile: AuthProfile): Record<string, string>;
  validateAuthConfiguration(authProfile: AuthProfile): AuthValidationResult;
}

export interface AuthValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
}

export interface EndpointSecurityInfo {
  endpoint: string;
  method: string;
  requiredAuth: AuthProfile[];
  optionalAuth: AuthProfile[];
  scopes: string[];
}

export class AuthProfileExtractorImpl implements AuthProfileExtractor {
  
  extractAuthProfiles(spec: OpenAPISpec): AuthProfile[] {
    const authProfiles: AuthProfile[] = [];

    if (!spec.components?.securitySchemes) {
      return authProfiles;
    }

    for (const [schemeName, scheme] of Object.entries(spec.components.securitySchemes)) {
      if (this.isReferenceObject(scheme)) {
        // In a full implementation, we would resolve the reference
        continue;
      }

      const securityScheme = scheme as SecuritySchemeObject;
      const authProfile = this.createAuthProfile(schemeName, securityScheme);
      
      if (authProfile) {
        authProfiles.push(authProfile);
      }
    }

    return authProfiles;
  }

  linkSecurityToEndpoints(spec: OpenAPISpec, routes: RouteInfo[]): RouteInfo[] {
    const authProfiles = this.extractAuthProfiles(spec);
    const authProfileMap = new Map(authProfiles.map(profile => [profile.id, profile]));

    return routes.map(route => {
      const enhancedRoute = { ...route };
      
      // Get security requirements for this route
      const security = route.security || spec.security || [];
      
      if (security.length > 0) {
        enhancedRoute.security = this.processSecurityRequirements(security, authProfileMap);
      }

      return enhancedRoute;
    });
  }

  generateCredentialTemplates(authProfile: AuthProfile): Record<string, string> {
    const templates: Record<string, string> = {};

    switch (authProfile.type) {
      case 'apiKey':
        templates.apiKey = 'your-api-key-here';
        if (authProfile.config.apiKeyHeader) {
          templates.headerName = authProfile.config.apiKeyHeader;
        }
        templates.example = `${authProfile.config.apiKeyHeader || 'X-API-Key'}: your-api-key-here`;
        break;

      case 'bearer':
        templates.token = 'your-bearer-token-here';
        templates.example = 'Authorization: Bearer your-bearer-token-here';
        break;

      case 'basic':
        templates.username = 'your-username';
        templates.password = 'your-password';
        templates.example = 'Authorization: Basic ' + Buffer.from('your-username:your-password').toString('base64');
        break;

      case 'oauth2':
        templates.clientId = 'your-client-id';
        templates.clientSecret = 'your-client-secret';
        if (authProfile.config.tokenUrl) {
          templates.tokenUrl = authProfile.config.tokenUrl;
        }
        if (authProfile.config.scopes) {
          templates.scopes = authProfile.config.scopes.join(' ');
        }
        templates.example = 'Authorization: Bearer oauth-access-token';
        break;
    }

    return templates;
  }

  validateAuthConfiguration(authProfile: AuthProfile): AuthValidationResult {
    const result: AuthValidationResult = {
      isValid: true,
      errors: [],
      warnings: [],
      suggestions: []
    };

    // Validate based on auth type
    switch (authProfile.type) {
      case 'apiKey':
        this.validateApiKeyAuth(authProfile, result);
        break;
      case 'bearer':
        this.validateBearerAuth(authProfile, result);
        break;
      case 'basic':
        this.validateBasicAuth(authProfile, result);
        break;
      case 'oauth2':
        this.validateOAuth2Auth(authProfile, result);
        break;
    }

    result.isValid = result.errors.length === 0;
    return result;
  }

  /**
   * Get security information for all endpoints
   */
  getEndpointSecurityInfo(spec: OpenAPISpec): EndpointSecurityInfo[] {
    const authProfiles = this.extractAuthProfiles(spec);
    const authProfileMap = new Map(authProfiles.map(profile => [profile.id, profile]));
    const endpointInfo: EndpointSecurityInfo[] = [];

    for (const [path, pathItem] of Object.entries(spec.paths)) {
      if (!pathItem || typeof pathItem !== 'object') continue;

      const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;
      
      for (const method of methods) {
        const operation = pathItem[method] as OperationObject | undefined;
        if (!operation) continue;

        const security = operation.security || spec.security || [];
        const info: EndpointSecurityInfo = {
          endpoint: path,
          method: method.toUpperCase(),
          requiredAuth: [],
          optionalAuth: [],
          scopes: []
        };

        // Process security requirements
        for (const securityReq of security) {
          for (const [schemeName, scopes] of Object.entries(securityReq)) {
            const authProfile = authProfileMap.get(schemeName);
            if (authProfile) {
              info.requiredAuth.push(authProfile);
              info.scopes.push(...scopes);
            }
          }
        }

        endpointInfo.push(info);
      }
    }

    return endpointInfo;
  }

  /**
   * Generate authentication test scenarios
   */
  generateAuthTestScenarios(authProfile: AuthProfile): Array<{
    name: string;
    description: string;
    config: AuthConfig;
    expectedResult: 'success' | 'failure';
    testType: 'valid' | 'invalid' | 'edge-case';
  }> {
    const scenarios = [];

    // Valid authentication scenario
    scenarios.push({
      name: 'Valid Authentication',
      description: 'Test with valid credentials',
      config: { ...authProfile.config },
      expectedResult: 'success' as const,
      testType: 'valid' as const
    });

    // Invalid authentication scenarios
    switch (authProfile.type) {
      case 'apiKey':
        scenarios.push({
          name: 'Invalid API Key',
          description: 'Test with invalid API key',
          config: { ...authProfile.config, apiKey: 'invalid-key' },
          expectedResult: 'failure' as const,
          testType: 'invalid' as const
        });
        
        scenarios.push({
          name: 'Missing API Key',
          description: 'Test without API key',
          config: { ...authProfile.config, apiKey: '' },
          expectedResult: 'failure' as const,
          testType: 'invalid' as const
        });
        break;

      case 'bearer':
        scenarios.push({
          name: 'Invalid Bearer Token',
          description: 'Test with invalid bearer token',
          config: { ...authProfile.config, token: 'invalid-token' },
          expectedResult: 'failure' as const,
          testType: 'invalid' as const
        });
        
        scenarios.push({
          name: 'Expired Token',
          description: 'Test with expired token format',
          config: { ...authProfile.config, token: 'expired.jwt.token' },
          expectedResult: 'failure' as const,
          testType: 'edge-case' as const
        });
        break;

      case 'basic':
        scenarios.push({
          name: 'Invalid Credentials',
          description: 'Test with wrong username/password',
          config: { ...authProfile.config, username: 'wrong', password: 'wrong' },
          expectedResult: 'failure' as const,
          testType: 'invalid' as const
        });
        
        scenarios.push({
          name: 'Empty Password',
          description: 'Test with empty password',
          config: { ...authProfile.config, password: '' },
          expectedResult: 'failure' as const,
          testType: 'edge-case' as const
        });
        break;

      case 'oauth2':
        scenarios.push({
          name: 'Invalid Client Credentials',
          description: 'Test with invalid client ID/secret',
          config: { ...authProfile.config, clientId: 'invalid', clientSecret: 'invalid' },
          expectedResult: 'failure' as const,
          testType: 'invalid' as const
        });
        
        scenarios.push({
          name: 'Insufficient Scopes',
          description: 'Test with insufficient OAuth2 scopes',
          config: { ...authProfile.config, scopes: ['read'] }, // Assuming write is needed
          expectedResult: 'failure' as const,
          testType: 'edge-case' as const
        });
        break;
    }

    return scenarios;
  }

  // Private helper methods

  private createAuthProfile(schemeName: string, scheme: SecuritySchemeObject): AuthProfile | null {
    try {
      const authProfile: AuthProfile = {
        id: schemeName,
        name: scheme.description || this.generateFriendlyName(schemeName),
        type: this.mapSecurityType(scheme.type, scheme.scheme),
        config: this.createAuthConfig(scheme),
        description: scheme.description
      };

      return authProfile;
    } catch (error) {
      console.warn(`Failed to create auth profile for ${schemeName}:`, error);
      return null;
    }
  }

  private mapSecurityType(type: string, scheme?: string): AuthProfile['type'] {
    switch (type) {
      case 'apiKey':
        return 'apiKey';
      case 'http':
        if (scheme === 'bearer') return 'bearer';
        if (scheme === 'basic') return 'basic';
        return 'bearer'; // Default to bearer for http
      case 'oauth2':
        return 'oauth2';
      default:
        return 'bearer'; // Default fallback
    }
  }

  private createAuthConfig(scheme: SecuritySchemeObject): AuthConfig {
    const config: AuthConfig = {};

    switch (scheme.type) {
      case 'apiKey':
        config.apiKey = 'your-api-key';
        config.apiKeyHeader = scheme.in === 'header' ? scheme.name : undefined;
        break;

      case 'http':
        if (scheme.scheme === 'bearer') {
          config.token = 'your-bearer-token';
        } else if (scheme.scheme === 'basic') {
          config.username = 'username';
          config.password = 'password';
        }
        break;

      case 'oauth2':
        config.clientId = 'your-client-id';
        config.clientSecret = 'your-client-secret';
        
        if (scheme.flows) {
          const flows = scheme.flows;
          
          // Extract token URL from any available flow
          if (flows.clientCredentials?.tokenUrl) {
            config.tokenUrl = flows.clientCredentials.tokenUrl;
          } else if (flows.password?.tokenUrl) {
            config.tokenUrl = flows.password.tokenUrl;
          } else if (flows.authorizationCode?.tokenUrl) {
            config.tokenUrl = flows.authorizationCode.tokenUrl;
          }
          
          // Extract scopes
          const scopes = this.extractOAuthScopes(flows);
          if (scopes.length > 0) {
            config.scopes = scopes;
          }
        }
        break;
    }

    return config;
  }

  private extractOAuthScopes(flows: OAuthFlowsObject): string[] {
    const allScopes = new Set<string>();

    const flowTypes: (keyof OAuthFlowsObject)[] = ['implicit', 'password', 'clientCredentials', 'authorizationCode'];
    
    for (const flowType of flowTypes) {
      const flow = flows[flowType];
      if (flow?.scopes) {
        Object.keys(flow.scopes).forEach(scope => allScopes.add(scope));
      }
    }

    return Array.from(allScopes);
  }

  private processSecurityRequirements(
    security: SecurityRequirement[], 
    authProfileMap: Map<string, AuthProfile>
  ): SecurityRequirement[] {
    // For now, return as-is. In a full implementation, we might enhance this
    // with additional metadata or validation
    return security;
  }

  private generateFriendlyName(schemeName: string): string {
    // Convert camelCase or snake_case to friendly names
    return schemeName
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase())
      .trim();
  }

  private validateApiKeyAuth(authProfile: AuthProfile, result: AuthValidationResult): void {
    if (!authProfile.config.apiKey) {
      result.errors.push('API key is required');
    }

    if (!authProfile.config.apiKeyHeader) {
      result.warnings.push('API key header name not specified, using default');
      result.suggestions.push('Specify the header name for the API key (e.g., X-API-Key)');
    }

    if (authProfile.config.apiKey === 'your-api-key') {
      result.warnings.push('Using placeholder API key value');
      result.suggestions.push('Replace with actual API key for testing');
    }
  }

  private validateBearerAuth(authProfile: AuthProfile, result: AuthValidationResult): void {
    if (!authProfile.config.token) {
      result.errors.push('Bearer token is required');
    }

    if (authProfile.config.token === 'your-bearer-token') {
      result.warnings.push('Using placeholder bearer token value');
      result.suggestions.push('Replace with actual bearer token for testing');
    }

    // Check if token looks like a JWT
    if (authProfile.config.token && authProfile.config.token.split('.').length === 3) {
      result.suggestions.push('Token appears to be a JWT - ensure it has not expired');
    }
  }

  private validateBasicAuth(authProfile: AuthProfile, result: AuthValidationResult): void {
    if (!authProfile.config.username) {
      result.errors.push('Username is required for basic authentication');
    }

    if (!authProfile.config.password) {
      result.errors.push('Password is required for basic authentication');
    }

    if (authProfile.config.username === 'username' || authProfile.config.password === 'password') {
      result.warnings.push('Using placeholder credentials');
      result.suggestions.push('Replace with actual username and password for testing');
    }
  }

  private validateOAuth2Auth(authProfile: AuthProfile, result: AuthValidationResult): void {
    if (!authProfile.config.clientId) {
      result.errors.push('Client ID is required for OAuth2');
    }

    if (!authProfile.config.clientSecret) {
      result.errors.push('Client secret is required for OAuth2');
    }

    if (!authProfile.config.tokenUrl) {
      result.warnings.push('Token URL not specified');
      result.suggestions.push('Specify the OAuth2 token endpoint URL');
    }

    if (!authProfile.config.scopes || authProfile.config.scopes.length === 0) {
      result.warnings.push('No OAuth2 scopes specified');
      result.suggestions.push('Specify required scopes for API access');
    }

    if (authProfile.config.clientId === 'your-client-id') {
      result.warnings.push('Using placeholder OAuth2 credentials');
      result.suggestions.push('Replace with actual OAuth2 client credentials');
    }
  }

  private isReferenceObject(obj: unknown): obj is ReferenceObject {
    return typeof obj === 'object' && obj !== null && '$ref' in obj;
  }
}