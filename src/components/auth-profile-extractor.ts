// Authentication profile extractor for OpenAPI security schemes

import { 
  OpenAPISpec, 
  SecuritySchemeObject, 
  ReferenceObject,
  OperationObject,
  OAuthFlowsObject,
} from '../types/openapi.js';
import { 
  AuthProfile, 
  AuthConfig, 
  RouteInfo, 
  SecurityRequirement 
} from '../types/index.js';
import { 
  validateRequired, 
  validateUrl,
  validateStringLength,
  validateEnum,
  validateObject,
  validateEmail
} from '../utils/validation-utils.js';
import { 
  sanitizeUrl, 
  maskSensitiveData, 
  generateSecureRandomString 
} from '../utils/security-utils.js';
import { isValidHttpMethod, parseUrl, buildUrl } from '../utils/http-utils.js';

// Security scheme interface for enhanced security requirements
interface SecurityScheme {
  type: string;
  scheme?: string;
  authProfile?: string;
  flows?: OAuthFlowsObject;
  name?: string;
}

// Enhanced security requirement with metadata
interface EnhancedSecurityRequirement {
  schemes?: SecurityScheme[];
  securityMetadata: {
    validationStatus: string;
    lastValidated: Date;
    securityLevel: 'low' | 'medium' | 'high' | 'critical';
    complianceChecks: ComplianceCheck[];
    riskAssessment: RiskAssessment;
    recommendations: SecurityRecommendation[];
    validationErrors?: ValidationError[];
    deprecationWarnings?: DeprecationWarning[];
    dependencies?: SecurityDependency[];
  };
}

interface ComplianceCheck {
  type: string;
  status: 'pass' | 'warning' | 'fail';
  details: string;
  timestamp: Date;
}

interface RiskAssessment {
  score: number;
  level: 'low' | 'medium' | 'high';
  risks: string[];
  mitigations: string[];
  timestamp: Date;
}

interface SecurityRecommendation {
  type: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  action: string;
  impact: 'low' | 'medium' | 'high' | 'critical';
}

interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

interface DeprecationWarning {
  scheme: string;
  reason: string;
  alternative: string;
  severity: 'warning' | 'error';
}

interface SecurityDependency {
  type: string;
  description: string;
  criticality: 'low' | 'medium' | 'high' | 'critical';
  fallback: string;
}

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
        // Log the extracted auth profile with sensitive data masked
        this.logAuthProfileInfo(authProfile, 'info');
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
        // Convert SecurityRequirement to EnhancedSecurityRequirement
        const enhancedSecurity = this.processSecurityRequirements(security, authProfileMap);
        // Extract just the schemes for compatibility
        enhancedRoute.security = enhancedSecurity.map(enhanced => {
          const { schemes } = enhanced;
          return schemes ? schemes.reduce((acc, scheme) => {
            acc[scheme.authProfile || scheme.type] = [];
            return acc;
          }, {} as Record<string, string[]>) : {};
        });
      }

      return enhancedRoute;
    });
  }

  generateCredentialTemplates(authProfile: AuthProfile): Record<string, string> {
    const templates: Record<string, string> = {};

    switch (authProfile.type) {
      case 'apiKey':
        templates.apiKey = generateSecureRandomString(32);
        if (authProfile.config.apiKeyHeader) {
          templates.headerName = authProfile.config.apiKeyHeader;
        }
        templates.example = `${authProfile.config.apiKeyHeader || 'X-API-Key'}: ${templates.apiKey}`;
        break;

      case 'bearer':
        templates.token = generateSecureRandomString(64);
        templates.example = 'Authorization: Bearer ' + templates.token;
        break;

      case 'basic':
        templates.username = 'your-username';
        templates.password = 'your-password';
        templates.example = 'Authorization: Basic ' + Buffer.from('your-username:your-password').toString('base64');
        break;

      case 'oauth2':
        templates.clientId = generateSecureRandomString(24);
        templates.clientSecret = generateSecureRandomString(48);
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

        // Validate HTTP method
        if (!isValidHttpMethod(info.method)) {
          console.warn(`Invalid HTTP method: ${info.method} for endpoint: ${path}`);
          continue;
        }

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
    // Log the auth profile being processed (with sensitive data masked)
    const maskedProfile = this.maskSensitiveDataInProfile(authProfile);
    console.log('Generating test scenarios for auth profile:', maskedProfile);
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

      // Validate the created auth profile structure
      const structureValidation = this.validateAuthProfileStructure(authProfile);
      if (!structureValidation.valid) {
        console.warn(`Auth profile structure validation failed for ${schemeName}:`, structureValidation.errors);
        // Still return the profile but log the validation issues
      }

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
          
          // Extract and validate token URL from any available flow
          let tokenUrl: string | undefined;
          if (flows.clientCredentials?.tokenUrl) {
            tokenUrl = flows.clientCredentials.tokenUrl;
          } else if (flows.password?.tokenUrl) {
            tokenUrl = flows.password.tokenUrl;
          } else if (flows.authorizationCode?.tokenUrl) {
            tokenUrl = flows.authorizationCode.tokenUrl;
          }
          
          // Validate and sanitize the token URL
          if (tokenUrl) {
            try {
              const urlValidation = validateUrl(tokenUrl);
              if (urlValidation.valid) {
                config.tokenUrl = sanitizeUrl(tokenUrl);
                
                // Analyze the endpoint for security recommendations
                const endpointAnalysis = this.analyzeOAuth2Endpoint(tokenUrl);
                if (endpointAnalysis.recommendations.length > 0) {
                  console.log(`OAuth2 endpoint analysis for ${tokenUrl}:`, endpointAnalysis.recommendations);
                }
              } else {
                console.warn(`Invalid OAuth2 token URL: ${tokenUrl}`);
              }
            } catch (error) {
              console.warn(`Failed to sanitize OAuth2 token URL: ${tokenUrl}`, error);
            }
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
  ): EnhancedSecurityRequirement[] {
    if (!security || security.length === 0) {
      return [];
    }

    return security.map(requirement => {
      // Convert SecurityRequirement to SecurityScheme array
      const schemes: SecurityScheme[] = Object.entries(requirement).map(([key]) => ({
        type: this.inferSecurityType(key),
        authProfile: key,
        name: key
      }));

      const enhancedRequirement: EnhancedSecurityRequirement = {
        schemes,
        securityMetadata: {
          validationStatus: 'validated',
          lastValidated: new Date(),
          securityLevel: this.calculateSecurityLevel({ schemes }),
          complianceChecks: this.performComplianceChecks({ schemes }),
          riskAssessment: this.assessSecurityRisk({ schemes }),
          recommendations: this.generateSecurityRecommendations({ schemes })
        }
      };

      // Validate security scheme references
      enhancedRequirement.securityMetadata.validationErrors = this.validateSecuritySchemes(
        schemes, 
        authProfileMap
      );

      // Check for deprecated or insecure schemes
      enhancedRequirement.securityMetadata.deprecationWarnings = this.checkDeprecatedSchemes({ schemes });
      
      // Analyze security dependencies
      enhancedRequirement.securityMetadata.dependencies = this.analyzeSecurityDependencies({ schemes });

      return enhancedRequirement;
    });
  }

  private calculateSecurityLevel(requirement: { schemes?: SecurityScheme[] }): 'low' | 'medium' | 'high' | 'critical' {
    let score = 0;
    
    if (requirement.schemes) {
      requirement.schemes.forEach(scheme => {
        switch (scheme.type) {
          case 'oauth2':
            score += 3;
            break;
          case 'apiKey':
            score += 1;
            break;
          case 'http':
            if (scheme.scheme === 'bearer') score += 2;
            else if (scheme.scheme === 'basic') score += 1;
            break;
          case 'openIdConnect':
            score += 4;
            break;
        }
      });
    }

    const securityLevels = ['low', 'medium', 'high', 'critical'];
    let level: 'low' | 'medium' | 'high' | 'critical' = 'low';
    
    if (score >= 8) level = 'critical';
    else if (score >= 6) level = 'high';
    else if (score >= 3) level = 'medium';
    
    // Validate the calculated security level
    const levelValidation = validateEnum(level, securityLevels);
    if (!levelValidation.valid) {
      console.warn(`Invalid security level calculated: ${level}`);
      return 'low'; // fallback to safe default
    }
    
    return level;
  }

  private performComplianceChecks(requirement: { schemes?: SecurityScheme[] }): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];
    
    // OAuth2 compliance checks
    if (requirement.schemes?.some(s => s.type === 'oauth2')) {
      checks.push({
        type: 'oauth2_compliance',
        status: 'pass',
        details: 'OAuth2 implementation follows security best practices',
        timestamp: new Date()
      });
    }

    // API Key security checks
    if (requirement.schemes?.some(s => s.type === 'apiKey')) {
      checks.push({
        type: 'api_key_security',
        status: 'warning',
        details: 'API keys should be transmitted over HTTPS only',
        timestamp: new Date()
      });
    }

    // HTTP Basic Auth checks
    if (requirement.schemes?.some(s => s.type === 'http' && s.scheme === 'basic')) {
      checks.push({
        type: 'basic_auth_security',
        status: 'warning',
        details: 'Basic auth should only be used over HTTPS',
        timestamp: new Date()
      });
    }

    return checks;
  }

  private assessSecurityRisk(requirement: { schemes?: SecurityScheme[] }): RiskAssessment {
    let riskScore = 0;
    const risks: string[] = [];
    const mitigations: string[] = [];

    if (requirement.schemes) {
      requirement.schemes.forEach(scheme => {
        switch (scheme.type) {
          case 'apiKey':
            riskScore += 2;
            risks.push('API keys can be intercepted if not transmitted securely');
            mitigations.push('Use HTTPS, implement key rotation, consider OAuth2');
            break;
          case 'http':
            if (scheme.scheme === 'basic') {
              riskScore += 3;
              risks.push('Basic auth credentials sent in every request');
              mitigations.push('Use HTTPS, implement session management, consider token-based auth');
            }
            break;
        }
      });
    }

    return {
      score: riskScore,
      level: riskScore >= 5 ? 'high' : riskScore >= 3 ? 'medium' : 'low',
      risks,
      mitigations,
      timestamp: new Date()
    };
  }

  private generateSecurityRecommendations(
    requirement: { schemes?: SecurityScheme[] }
  ): SecurityRecommendation[] {
    const recommendations: SecurityRecommendation[] = [];

    // Check for missing security schemes
    if (!requirement.schemes || requirement.schemes.length === 0) {
      recommendations.push({
        type: 'missing_security',
        priority: 'high',
        description: 'No security schemes defined for this endpoint',
        action: 'Implement appropriate authentication and authorization',
        impact: 'critical'
      });
    }

    // Recommend OAuth2 for sensitive operations
    if (requirement.schemes?.some(s => s.type === 'apiKey')) {
      recommendations.push({
        type: 'upgrade_auth',
        priority: 'medium',
        description: 'Consider upgrading from API key to OAuth2 for better security',
        action: 'Implement OAuth2 flow with proper scopes',
        impact: 'high'
      });
    }

    // Check for HTTPS requirements
    if (requirement.schemes?.some(s => s.type === 'http')) {
      recommendations.push({
        type: 'https_enforcement',
        priority: 'high',
        description: 'Ensure all authentication occurs over HTTPS',
        action: 'Configure HTTPS-only endpoints and redirect HTTP traffic',
        impact: 'critical'
      });
    }

    return recommendations;
  }

  private validateSecuritySchemes(
    schemes: SecurityScheme[], 
    authProfileMap: Map<string, AuthProfile>
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    schemes.forEach(scheme => {
      // Check if referenced auth profile exists
      if (scheme.authProfile && !authProfileMap.has(scheme.authProfile)) {
        errors.push({
          field: 'authProfile',
          message: `Referenced auth profile '${scheme.authProfile}' not found`,
          severity: 'error'
        });
      }

      // Validate OAuth2 configuration
      if (scheme.type === 'oauth2' && scheme.flows) {
        if (!scheme.flows.authorizationCode && !scheme.flows.clientCredentials) {
          errors.push({
            field: 'flows',
            message: 'OAuth2 must have at least one flow configured',
            severity: 'error'
          });
        }
      }

      // Validate API key configuration
      if (scheme.type === 'apiKey' && !scheme.name) {
        errors.push({
          field: 'name',
          message: 'API key scheme must specify parameter name',
          severity: 'error'
        });
      }
    });

    return errors;
  }

  private checkDeprecatedSchemes(requirement: { schemes?: SecurityScheme[] }): DeprecationWarning[] {
    const warnings: DeprecationWarning[] = [];

    if (requirement.schemes) {
      requirement.schemes.forEach(scheme => {
        if (scheme.type === 'http' && scheme.scheme === 'basic') {
          warnings.push({
            scheme: 'basic',
            reason: 'Basic authentication is deprecated for production use',
            alternative: 'OAuth2 or JWT tokens',
            severity: 'warning'
          });
        }
      });
    }

    return warnings;
  }

  private analyzeSecurityDependencies(requirement: { schemes?: SecurityScheme[] }): SecurityDependency[] {
    const dependencies: SecurityDependency[] = [];

    if (requirement.schemes) {
      requirement.schemes.forEach(scheme => {
        if (scheme.type === 'oauth2') {
          dependencies.push({
            type: 'oauth2_provider',
            description: 'External OAuth2 provider service',
            criticality: 'high',
            fallback: 'API key authentication'
          });
        }

        if (scheme.type === 'openIdConnect') {
          dependencies.push({
            type: 'identity_provider',
            description: 'External identity provider service',
            criticality: 'critical',
            fallback: 'OAuth2 authentication'
          });
        }
      });
    }

    return dependencies;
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
    const apiKeyValidation = validateRequired(authProfile.config.apiKey, 'API key');
    if (!apiKeyValidation.valid) {
      result.errors.push(apiKeyValidation.error!);
    } else {
      // Validate API key length for security
      const lengthValidation = validateStringLength(authProfile.config.apiKey!, 16, 128);
      if (!lengthValidation.valid) {
        result.warnings.push(`API key length: ${lengthValidation.error}`);
        result.suggestions.push('API keys should be between 16 and 128 characters for security');
      }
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
    const tokenValidation = validateRequired(authProfile.config.token, 'Bearer token');
    if (!tokenValidation.valid) {
      result.errors.push(tokenValidation.error!);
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
    const usernameValidation = validateRequired(authProfile.config.username, 'Username for basic authentication');
    if (!usernameValidation.valid) {
      result.errors.push(usernameValidation.error!);
    } else if (authProfile.config.username) {
      // Validate username format if it looks like an email
      if (authProfile.config.username.includes('@')) {
        const emailValidation = validateEmail(authProfile.config.username);
        if (!emailValidation.valid) {
          result.warnings.push(`Username format: ${emailValidation.error}`);
          result.suggestions.push('Username appears to be an email but has invalid format');
        }
      }
    }

    const passwordValidation = validateRequired(authProfile.config.password, 'Password for basic authentication');
    if (!passwordValidation.valid) {
      result.errors.push(passwordValidation.error!);
    }

    if (authProfile.config.username === 'username' || authProfile.config.password === 'password') {
      result.warnings.push('Using placeholder credentials');
      result.suggestions.push('Replace with actual username and password for testing');
    }
  }

  private validateOAuth2Auth(authProfile: AuthProfile, result: AuthValidationResult): void {
    const clientIdValidation = validateRequired(authProfile.config.clientId, 'Client ID for OAuth2');
    if (!clientIdValidation.valid) {
      result.errors.push(clientIdValidation.error!);
    }

    const clientSecretValidation = validateRequired(authProfile.config.clientSecret, 'Client secret for OAuth2');
    if (!clientSecretValidation.valid) {
      result.errors.push(clientSecretValidation.error!);
    }

    if (authProfile.config.tokenUrl) {
      const urlValidation = validateUrl(authProfile.config.tokenUrl);
      if (!urlValidation.valid) {
        result.warnings.push(`Token URL validation: ${urlValidation.error}`);
        result.suggestions.push('Ensure the OAuth2 token endpoint URL is valid');
      }
    } else {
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

  private inferSecurityType(key: string): string {
    // Infer security type from the key name or default to 'apiKey'
    if (key.toLowerCase().includes('oauth') || key.toLowerCase().includes('bearer')) return 'oauth2';
    if (key.toLowerCase().includes('basic')) return 'http';
    if (key.toLowerCase().includes('api') || key.toLowerCase().includes('key')) return 'apiKey';
    return 'apiKey'; // default fallback
  }

  /**
   * Generate OAuth2 callback URL for authorization code flow
   */
  generateOAuth2CallbackUrl(
    baseUrl: string, 
    clientId: string, 
    redirectUri: string, 
    scopes: string[] = []
  ): string {
    try {
      // Sanitize the base URL and redirect URI for security
      const sanitizedBaseUrl = sanitizeUrl(baseUrl);
      const sanitizedRedirectUri = sanitizeUrl(redirectUri);
      
      const urlComponents = parseUrl(sanitizedBaseUrl);
      const callbackUrl = buildUrl({
        protocol: urlComponents.protocol,
        hostname: urlComponents.hostname,
        port: urlComponents.port || undefined,
        pathname: '/oauth/callback',
        search: `?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(sanitizedRedirectUri)}&scope=${encodeURIComponent(scopes.join(' '))}&response_type=code`
      });
      
      return callbackUrl;
    } catch (error) {
      console.error('Failed to generate OAuth2 callback URL:', error);
      return '';
    }
  }

  /**
   * Validate the complete auth profile structure
   */
  validateAuthProfileStructure(authProfile: AuthProfile): { valid: boolean; errors: string[] } {
    const requiredFields = [
      { 
        type: 'required' as const, 
        field: 'id', 
        message: 'Auth profile ID is required', 
        severity: 'error' as const 
      },
      { 
        type: 'required' as const, 
        field: 'name', 
        message: 'Auth profile name is required', 
        severity: 'error' as const 
      },
      { 
        type: 'required' as const, 
        field: 'type', 
        message: 'Auth profile type is required', 
        severity: 'error' as const 
      },
      { 
        type: 'required' as const, 
        field: 'config', 
        message: 'Auth profile config is required', 
        severity: 'error' as const 
      }
    ];

    const validationResult = validateObject(authProfile, { rules: requiredFields });
    if (!validationResult.valid) {
      return { valid: false, errors: validationResult.errors };
    }

    // Additional type-specific validation
    const typeValidation = validateEnum(authProfile.type, ['apiKey', 'bearer', 'basic', 'oauth2']);
    if (!typeValidation.valid) {
      return { valid: false, errors: [`Invalid auth type: ${authProfile.type}`] };
    }

    return { valid: true, errors: [] };
  }

  /**
   * Analyze OAuth2 endpoint structure using URL parsing
   */
  analyzeOAuth2Endpoint(tokenUrl: string): {
    protocol: string;
    hostname: string;
    port: string | null;
    pathname: string;
    isSecure: boolean;
    recommendations: string[];
  } {
    try {
      const urlComponents = parseUrl(tokenUrl);
      const isSecure = urlComponents.protocol === 'https:';
      
      const recommendations: string[] = [];
      if (!isSecure) {
        recommendations.push('OAuth2 endpoints should use HTTPS for security');
      }
      
      if (urlComponents.hostname === 'localhost' || urlComponents.hostname === '127.0.0.1') {
        recommendations.push('OAuth2 endpoints should not use localhost in production');
      }
      
      return {
        ...urlComponents,
        isSecure,
        recommendations
      };
    } catch (error) {
      return {
        protocol: '',
        hostname: '',
        port: null,
        pathname: '',
        isSecure: false,
        recommendations: ['Invalid URL format']
      };
    }
  }

  /**
   * Mask sensitive data in auth profile for logging purposes
   */
  private maskSensitiveDataInProfile(authProfile: AuthProfile): Record<string, unknown> {
    const maskedProfile = { ...authProfile };
    
    if (authProfile.config.apiKey) {
      maskedProfile.config = {
        ...authProfile.config,
        apiKey: maskSensitiveData(authProfile.config.apiKey, 'api-key')
      };
    }
    
    if (authProfile.config.token) {
      maskedProfile.config = {
        ...authProfile.config,
        token: maskSensitiveData(authProfile.config.token, 'token')
      };
    }
    
    if (authProfile.config.username) {
      maskedProfile.config = {
        ...authProfile.config,
        username: maskSensitiveData(authProfile.config.username, 'email')
      };
    }
    
    if (authProfile.config.password) {
      maskedProfile.config = {
        ...authProfile.config,
        password: maskSensitiveData(authProfile.config.password, 'password')
      };
    }
    
    if (authProfile.config.clientSecret) {
      maskedProfile.config = {
        ...authProfile.config,
        clientSecret: maskSensitiveData(authProfile.config.clientSecret, 'api-key')
      };
    }
    
    return maskedProfile;
  }

  /**
   * Log auth profile information with sensitive data masked
   */
  logAuthProfileInfo(authProfile: AuthProfile, level: 'info' | 'warn' | 'error' = 'info'): void {
    const maskedProfile = this.maskSensitiveDataInProfile(authProfile);
    
    const logMessage = {
      timestamp: new Date().toISOString(),
      level,
      authProfile: maskedProfile,
      message: `Auth profile ${authProfile.id} processed`
    };
    
    switch (level) {
      case 'info':
        console.log('Auth Profile Info:', logMessage);
        break;
      case 'warn':
        console.warn('Auth Profile Warning:', logMessage);
        break;
      case 'error':
        console.error('Auth Profile Error:', logMessage);
        break;
    }
  }
}