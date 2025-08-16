// Environment generator for OpenAPI server definitions

import { 
  OpenAPISpec, 
  ServerObject, 
  ServerVariableObject 
} from '../types/openapi.js';
import { Environment } from '../types/index.js';

export interface EnvironmentGenerator {
  generateEnvironments(spec: OpenAPISpec): Environment[];
  resolveServerUrl(server: ServerObject, variables?: Record<string, string>): string;
  extractServerVariables(server: ServerObject): Record<string, string>;
  generateEnvironmentName(server: ServerObject, index: number): string;
  validateEnvironment(environment: Environment): EnvironmentValidationResult;
}

export interface EnvironmentValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
}

export interface EnvironmentTemplate {
  name: string;
  description: string;
  baseUrl: string;
  variables: Record<string, EnvironmentVariable>;
}

export interface EnvironmentVariable {
  value: string;
  description?: string;
  type: 'string' | 'number' | 'boolean' | 'url';
  required: boolean;
  enum?: string[];
  example?: string;
}

export class EnvironmentGeneratorImpl implements EnvironmentGenerator {
  
  generateEnvironments(spec: OpenAPISpec): Environment[] {
    const environments: Environment[] = [];

    if (!spec.servers || spec.servers.length === 0) {
      // Create default environment when no servers are defined
      environments.push(this.createDefaultEnvironment());
      return environments;
    }

    spec.servers.forEach((server, index) => {
      const environment = this.createEnvironmentFromServer(server, index);
      environments.push(environment);
    });

    return environments;
  }

  resolveServerUrl(server: ServerObject, variables?: Record<string, string>): string {
    let url = server.url;

    // Use provided variables or default values
    const varsToUse = variables || this.extractServerVariables(server);

    // Replace variables in URL
    if (server.variables) {
      for (const [varName, varDef] of Object.entries(server.variables)) {
        const value = varsToUse[varName] || varDef.default;
        url = url.replace(`{${varName}}`, value);
      }
    }

    return this.normalizeUrl(url);
  }

  extractServerVariables(server: ServerObject): Record<string, string> {
    const variables: Record<string, string> = {};

    if (server.variables) {
      for (const [name, variable] of Object.entries(server.variables)) {
        variables[name] = variable.default;
      }
    }

    return variables;
  }

  generateEnvironmentName(server: ServerObject, index: number): string {
    // Try to generate a meaningful name from description
    if (server.description) {
      return this.sanitizeEnvironmentName(server.description);
    }

    // Try to generate name from URL
    const urlName = this.generateNameFromUrl(server.url);
    if (urlName) {
      return urlName;
    }

    // Fallback to generic name
    return `Environment ${index + 1}`;
  }

  validateEnvironment(environment: Environment): EnvironmentValidationResult {
    const result: EnvironmentValidationResult = {
      isValid: true,
      errors: [],
      warnings: [],
      suggestions: []
    };

    // Validate required fields
    if (!environment.name || environment.name.trim() === '') {
      result.errors.push('Environment name is required');
    }

    if (!environment.baseUrl || environment.baseUrl.trim() === '') {
      result.errors.push('Base URL is required');
    } else {
      // Validate URL format
      try {
        new URL(environment.baseUrl);
      } catch {
        result.errors.push('Base URL is not a valid URL');
      }
    }

    // Check for common issues
    if (environment.baseUrl) {
      if (environment.baseUrl.includes('localhost')) {
        result.warnings.push('Environment uses localhost - may not be accessible from all locations');
      }

      if (environment.baseUrl.startsWith('http://') && !environment.baseUrl.includes('localhost')) {
        result.warnings.push('Environment uses HTTP instead of HTTPS - consider security implications');
      }

      if (environment.baseUrl.endsWith('/')) {
        result.suggestions.push('Consider removing trailing slash from base URL for consistency');
      }

      // Check for unresolved variables
      if (environment.baseUrl.includes('{') && environment.baseUrl.includes('}')) {
        result.warnings.push('Base URL contains unresolved variables');
      }
    }

    // Validate variables
    if (environment.variables) {
      for (const [varName, varValue] of Object.entries(environment.variables)) {
        if (varValue === '' || varValue === undefined) {
          result.warnings.push(`Variable '${varName}' has no value`);
        }
      }
    }

    result.isValid = result.errors.length === 0;
    return result;
  }

  /**
   * Generate environment templates with variable definitions
   */
  generateEnvironmentTemplates(spec: OpenAPISpec): EnvironmentTemplate[] {
    const templates: EnvironmentTemplate[] = [];

    if (!spec.servers || spec.servers.length === 0) {
      templates.push({
        name: 'Default Environment',
        description: 'Default environment configuration',
        baseUrl: 'http://localhost',
        variables: {}
      });
      return templates;
    }

    spec.servers.forEach((server, index) => {
      const template: EnvironmentTemplate = {
        name: this.generateEnvironmentName(server, index),
        description: server.description || `Environment for ${server.url}`,
        baseUrl: server.url,
        variables: this.extractEnvironmentVariables(server)
      };

      templates.push(template);
    });

    return templates;
  }

  /**
   * Create environment variations for different deployment stages
   */
  generateEnvironmentVariations(baseEnvironment: Environment): Environment[] {
    const variations: Environment[] = [baseEnvironment];

    // Generate common variations if the base URL suggests it
    const baseUrl = baseEnvironment.baseUrl;

    if (baseUrl.includes('api.') || baseUrl.includes('prod')) {
      // Generate staging variation
      const stagingUrl = baseUrl
        .replace('api.', 'staging-api.')
        .replace('prod', 'staging')
        .replace('production', 'staging');

      if (stagingUrl !== baseUrl) {
        variations.push({
          ...baseEnvironment,
          id: `${baseEnvironment.id}-staging`,
          name: `${baseEnvironment.name} (Staging)`,
          baseUrl: stagingUrl,
          description: `Staging environment for ${baseEnvironment.name}`
        });
      }

      // Generate development variation
      const devUrl = baseUrl
        .replace('api.', 'dev-api.')
        .replace('prod', 'dev')
        .replace('production', 'development')
        .replace('staging', 'dev');

      if (devUrl !== baseUrl && devUrl !== stagingUrl) {
        variations.push({
          ...baseEnvironment,
          id: `${baseEnvironment.id}-dev`,
          name: `${baseEnvironment.name} (Development)`,
          baseUrl: devUrl,
          description: `Development environment for ${baseEnvironment.name}`
        });
      }
    }

    return variations;
  }

  /**
   * Merge environments with user-provided overrides
   */
  mergeEnvironments(
    generated: Environment[], 
    userOverrides: Partial<Environment>[]
  ): Environment[] {
    const merged: Environment[] = [...generated];

    for (const override of userOverrides) {
      const existingIndex = merged.findIndex(env => env.id === override.id);
      
      if (existingIndex >= 0) {
        // Merge with existing environment
        merged[existingIndex] = {
          ...merged[existingIndex],
          ...override,
          variables: {
            ...merged[existingIndex].variables,
            ...override.variables
          }
        };
      } else if (override.id && override.name && override.baseUrl) {
        // Add new environment
        merged.push(override as Environment);
      }
    }

    return merged;
  }

  // Private helper methods

  private createDefaultEnvironment(): Environment {
    return {
      id: 'default',
      name: 'Default Environment',
      baseUrl: 'http://localhost',
      variables: {},
      description: 'Default environment when no servers are specified'
    };
  }

  private createEnvironmentFromServer(server: ServerObject, index: number): Environment {
    const id = this.generateEnvironmentId(server, index);
    const name = this.generateEnvironmentName(server, index);
    const baseUrl = this.resolveServerUrl(server);
    const variables = this.extractServerVariables(server);

    return {
      id,
      name,
      baseUrl,
      variables,
      description: server.description
    };
  }

  private generateEnvironmentId(server: ServerObject, index: number): string {
    // Try to generate ID from description
    if (server.description) {
      const id = server.description
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
      
      if (id.length > 0) {
        return id;
      }
    }

    // Try to generate ID from URL
    try {
      const url = new URL(server.url.replace(/\{[^}]+\}/g, 'placeholder'));
      const hostname = url.hostname.replace(/\./g, '-');
      return hostname;
    } catch {
      // Fallback to index-based ID
      return `env-${index}`;
    }
  }

  private sanitizeEnvironmentName(name: string): string {
    return name
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, l => l.toUpperCase());
  }

  private generateNameFromUrl(url: string): string | null {
    try {
      // Remove variables for parsing
      const cleanUrl = url.replace(/\{[^}]+\}/g, 'placeholder');
      const urlObj = new URL(cleanUrl);
      
      let name = urlObj.hostname;
      
      // Extract meaningful parts
      if (name.includes('.')) {
        const parts = name.split('.');
        const subdomain = parts[0];
        
        // Look for environment indicators
        if (subdomain.includes('staging')) {
          name = 'Staging';
        } else if (subdomain.includes('dev')) {
          name = 'Development';
        } else if (subdomain.includes('prod')) {
          name = 'Production';
        } else if (subdomain.includes('api')) {
          name = 'API';
        } else {
          // Use the full subdomain, capitalized
          name = subdomain.charAt(0).toUpperCase() + subdomain.slice(1);
        }
      }

      return name;
    } catch {
      return null;
    }
  }

  private normalizeUrl(url: string): string {
    // Remove trailing slash
    url = url.replace(/\/$/, '');
    
    // Ensure protocol is present
    if (!url.match(/^https?:\/\//)) {
      // Default to https for non-localhost URLs
      if (url.includes('localhost') || url.includes('127.0.0.1')) {
        url = `http://${url}`;
      } else {
        url = `https://${url}`;
      }
    }

    return url;
  }

  private extractEnvironmentVariables(server: ServerObject): Record<string, EnvironmentVariable> {
    const variables: Record<string, EnvironmentVariable> = {};

    if (server.variables) {
      for (const [name, variable] of Object.entries(server.variables)) {
        variables[name] = {
          value: variable.default,
          description: variable.description,
          type: this.inferVariableType(variable),
          required: true,
          enum: variable.enum,
          example: variable.default
        };
      }
    }

    return variables;
  }

  private inferVariableType(variable: ServerVariableObject): EnvironmentVariable['type'] {
    // Try to infer type from default value
    const defaultValue = variable.default;

    if (defaultValue.match(/^https?:\/\//)) {
      return 'url';
    }

    if (defaultValue.match(/^\d+$/)) {
      return 'number';
    }

    if (defaultValue === 'true' || defaultValue === 'false') {
      return 'boolean';
    }

    return 'string';
  }
}