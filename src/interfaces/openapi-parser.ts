// OpenAPI Parser interface

import { 
  OpenAPISpec, 
  ParseResult, 
  ParseError 
} from '../types/openapi.js';
import { 
  RouteInfo, 
  RequestTemplate, 
  Environment, 
  AuthProfile 
} from '../types/index.js';

export interface OpenAPIParser {
  /**
   * Parse OpenAPI specification from YAML or JSON content
   */
  parseSpec(content: string, format: 'yaml' | 'json'): Promise<ParseResult>;

  /**
   * Extract route information from parsed OpenAPI spec
   */
  extractRoutes(spec: OpenAPISpec): RouteInfo[];

  /**
   * Generate request templates from OpenAPI spec
   */
  generateTemplates(spec: OpenAPISpec): RequestTemplate[];

  /**
   * Create environment configurations from server definitions
   */
  createEnvironments(spec: OpenAPISpec): Environment[];

  /**
   * Create authentication profiles from security schemes
   */
  createAuthProfiles(spec: OpenAPISpec): AuthProfile[];

  /**
   * Validate OpenAPI specification against schema
   */
  validateSpec(spec: unknown): ParseError[];

  /**
   * Resolve $ref references in the specification
   */
  resolveReferences(spec: OpenAPISpec): OpenAPISpec;
}