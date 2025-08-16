// OpenAPI Parser implementation

import * as yaml from 'yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { 
  OpenAPIParser 
} from '../interfaces/openapi-parser.js';
import { 
  OpenAPISpec, 
  ParseResult, 
  ParseError,
  PathItemObject,
  OperationObject,
  ParameterObject,
  RequestBodyObject,
  ResponseObject,
  SecuritySchemeObject,
  ServerObject,
  ReferenceObject,
  SchemaObject,
  MediaTypeObject
} from '../types/openapi.js';
import { 
  RouteInfo, 
  RequestTemplate, 
  Environment, 
  AuthProfile,
  HttpMethod,
  Parameter,
  RequestBodyInfo,
  ResponseInfo,
  SchemaDefinition,
  AuthConfig
} from '../types/index.js';

export class OpenAPIParserImpl implements OpenAPIParser {
  private ajv: Ajv;

  constructor() {
    this.ajv = new Ajv({ 
      allErrors: true, 
      verbose: true,
      strict: false // Allow additional properties for flexibility
    });
    addFormats(this.ajv);
  }

  async parseSpec(content: string, format: 'yaml' | 'json'): Promise<ParseResult> {
    const result: ParseResult = {
      success: false,
      routes: [],
      templates: [],
      environments: [],
      authProfiles: [],
      errors: [],
      warnings: []
    };

    try {
      // Parse content based on format
      let parsedContent: unknown;
      
      if (format === 'yaml') {
        try {
          parsedContent = yaml.parse(content);
        } catch (error) {
          result.errors.push({
            type: 'syntax',
            message: `YAML parsing error: ${error instanceof Error ? error.message : 'Unknown error'}`,
            line: error instanceof yaml.YAMLParseError ? error.linePos?.[0].line : undefined,
            column: error instanceof yaml.YAMLParseError ? error.linePos?.[0].col : undefined
          });
          return result;
        }
      } else {
        try {
          parsedContent = JSON.parse(content);
        } catch (error) {
          result.errors.push({
            type: 'syntax',
            message: `JSON parsing error: ${error instanceof Error ? error.message : 'Unknown error'}`
          });
          return result;
        }
      }

      // Validate basic structure
      const validationErrors = this.validateSpec(parsedContent);
      if (validationErrors.length > 0) {
        result.errors.push(...validationErrors);
        // Continue with partial parsing if possible
      }

      const spec = parsedContent as OpenAPISpec;
      
      // Resolve references
      const resolvedSpec = this.resolveReferences(spec);
      result.spec = resolvedSpec;

      // Extract components
      try {
        result.routes = this.extractRoutes(resolvedSpec);
        result.templates = this.generateTemplates(resolvedSpec);
        result.environments = this.createEnvironments(resolvedSpec);
        result.authProfiles = this.createAuthProfiles(resolvedSpec);
        
        result.success = result.errors.length === 0;
      } catch (error) {
        result.errors.push({
          type: 'schema',
          message: `Processing error: ${error instanceof Error ? error.message : 'Unknown error'}`
        });
      }

    } catch (error) {
      result.errors.push({
        type: 'syntax',
        message: `Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`
      });
    }

    return result;
  }

  extractRoutes(spec: OpenAPISpec): RouteInfo[] {
    const routes: RouteInfo[] = [];

    for (const [path, pathItem] of Object.entries(spec.paths)) {
      if (!pathItem || typeof pathItem !== 'object') continue;

      const pathItemObj = pathItem as PathItemObject;
      const methods: (keyof PathItemObject)[] = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

      for (const method of methods) {
        const operation = pathItemObj[method] as OperationObject | undefined;
        if (!operation) continue;

        const route: RouteInfo = {
          path,
          method: method.toUpperCase() as HttpMethod,
          summary: operation.summary,
          description: operation.description,
          parameters: this.extractParameters(operation.parameters, pathItemObj.parameters),
          requestBody: this.extractRequestBody(operation.requestBody),
          responses: this.extractResponses(operation.responses),
          security: operation.security || spec.security,
          tags: operation.tags
        };

        routes.push(route);
      }
    }

    return routes;
  }

  generateTemplates(spec: OpenAPISpec): RequestTemplate[] {
    const templates: RequestTemplate[] = [];
    const routes = this.extractRoutes(spec);
    const baseUrl = spec.servers?.[0]?.url || 'http://localhost';

    for (const route of routes) {
      const template: RequestTemplate = {
        id: `${route.method.toLowerCase()}-${route.path.replace(/[^a-zA-Z0-9]/g, '-')}`,
        name: route.summary || `${route.method} ${route.path}`,
        route,
        url: this.buildUrl(baseUrl, route.path, route.parameters),
        method: route.method,
        headers: this.generateHeaders(route),
        body: this.generateRequestBody(route.requestBody),
        timeout: 30000,
        followRedirects: true,
        validateResponse: true
      };

      templates.push(template);
    }

    return templates;
  }

  createEnvironments(spec: OpenAPISpec): Environment[] {
    const environments: Environment[] = [];

    if (spec.servers) {
      spec.servers.forEach((server, index) => {
        const env: Environment = {
          id: `env-${index}`,
          name: server.description || `Environment ${index + 1}`,
          baseUrl: this.resolveServerUrl(server),
          variables: this.extractServerVariables(server),
          description: server.description
        };
        environments.push(env);
      });
    } else {
      // Default environment if no servers defined
      environments.push({
        id: 'default',
        name: 'Default Environment',
        baseUrl: 'http://localhost',
        variables: {}
      });
    }

    return environments;
  }

  createAuthProfiles(spec: OpenAPISpec): AuthProfile[] {
    const authProfiles: AuthProfile[] = [];

    if (spec.components?.securitySchemes) {
      for (const [name, scheme] of Object.entries(spec.components.securitySchemes)) {
        if (this.isReferenceObject(scheme)) continue;

        const securityScheme = scheme as SecuritySchemeObject;
        const profile: AuthProfile = {
          id: name,
          name: securityScheme.description || name,
          type: this.mapSecurityType(securityScheme.type),
          config: this.createAuthConfig(securityScheme),
          description: securityScheme.description
        };

        authProfiles.push(profile);
      }
    }

    return authProfiles;
  }

  validateSpec(spec: unknown): ParseError[] {
    const errors: ParseError[] = [];

    // Basic structure validation
    if (!spec || typeof spec !== 'object') {
      errors.push({
        type: 'validation',
        message: 'Invalid OpenAPI specification: must be an object'
      });
      return errors;
    }

    const specObj = spec as Record<string, unknown>;

    // Check required fields
    if (!specObj.openapi) {
      errors.push({
        type: 'validation',
        message: 'Missing required field: openapi'
      });
    } else if (typeof specObj.openapi !== 'string') {
      errors.push({
        type: 'validation',
        message: 'Field "openapi" must be a string'
      });
    } else if (!specObj.openapi.startsWith('3.')) {
      errors.push({
        type: 'validation',
        message: 'Only OpenAPI 3.x specifications are supported'
      });
    }

    if (!specObj.info) {
      errors.push({
        type: 'validation',
        message: 'Missing required field: info'
      });
    }

    if (!specObj.paths) {
      errors.push({
        type: 'validation',
        message: 'Missing required field: paths'
      });
    }

    return errors;
  }

  resolveReferences(spec: OpenAPISpec): OpenAPISpec {
    // Simple reference resolution - in a full implementation, this would handle $ref
    // For now, we'll return the spec as-is and handle references during processing
    return JSON.parse(JSON.stringify(spec));
  }

  // Helper methods

  private extractParameters(
    operationParams?: (ParameterObject | ReferenceObject)[], 
    pathParams?: (ParameterObject | ReferenceObject)[]
  ): Parameter[] {
    const parameters: Parameter[] = [];
    
    // Combine path-level and operation-level parameters
    const allParams = [...(pathParams || []), ...(operationParams || [])];
    
    for (const param of allParams) {
      if (this.isReferenceObject(param)) continue; // Skip references for now
      
      const paramObj = param as ParameterObject;
      parameters.push({
        name: paramObj.name,
        in: paramObj.in,
        required: paramObj.required || paramObj.in === 'path',
        schema: this.convertSchema(paramObj.schema),
        description: paramObj.description,
        example: paramObj.example
      });
    }

    return parameters;
  }

  private extractRequestBody(requestBody?: RequestBodyObject | ReferenceObject): RequestBodyInfo | undefined {
    if (!requestBody || this.isReferenceObject(requestBody)) return undefined;

    const bodyObj = requestBody as RequestBodyObject;
    const content: Record<string, any> = {};

    for (const [mediaType, mediaObj] of Object.entries(bodyObj.content)) {
      content[mediaType] = {
        schema: this.convertSchema(mediaObj.schema),
        example: mediaObj.example,
        examples: mediaObj.examples
      };
    }

    return {
      required: bodyObj.required,
      content,
      description: bodyObj.description
    };
  }

  private extractResponses(responses: Record<string, ResponseObject | ReferenceObject>): ResponseInfo[] {
    const responseInfos: ResponseInfo[] = [];

    for (const [status, response] of Object.entries(responses)) {
      if (this.isReferenceObject(response)) continue;

      const responseObj = response as ResponseObject;
      const content: Record<string, any> = {};

      if (responseObj.content) {
        for (const [mediaType, mediaObj] of Object.entries(responseObj.content)) {
          content[mediaType] = {
            schema: this.convertSchema(mediaObj.schema),
            example: mediaObj.example,
            examples: mediaObj.examples
          };
        }
      }

      responseInfos.push({
        status: parseInt(status),
        description: responseObj.description,
        content: Object.keys(content).length > 0 ? content : undefined
      });
    }

    return responseInfos;
  }

  private convertSchema(schema?: SchemaObject | ReferenceObject): SchemaDefinition {
    if (!schema || this.isReferenceObject(schema)) {
      return { type: 'string' }; // Default fallback
    }

    const schemaObj = schema as SchemaObject;
    const converted: SchemaDefinition = {
      type: schemaObj.type,
      format: schemaObj.format,
      description: schemaObj.description,
      example: schemaObj.example,
      nullable: schemaObj.nullable,
      readOnly: schemaObj.readOnly,
      writeOnly: schemaObj.writeOnly,
      minimum: schemaObj.minimum,
      maximum: schemaObj.maximum,
      minLength: schemaObj.minLength,
      maxLength: schemaObj.maxLength,
      pattern: schemaObj.pattern,
      enum: schemaObj.enum,
      required: schemaObj.required
    };

    if (schemaObj.properties) {
      converted.properties = {};
      for (const [key, prop] of Object.entries(schemaObj.properties)) {
        converted.properties[key] = this.convertSchema(prop);
      }
    }

    if (schemaObj.items) {
      converted.items = this.convertSchema(schemaObj.items);
    }

    return converted;
  }

  private generateHeaders(route: RouteInfo): Record<string, string> {
    const headers: Record<string, string> = {};

    // Add content-type for requests with body
    if (route.requestBody && route.method !== 'GET' && route.method !== 'HEAD') {
      const contentTypes = Object.keys(route.requestBody.content);
      if (contentTypes.length > 0) {
        headers['Content-Type'] = contentTypes[0];
      }
    }

    // Add accept header
    if (route.responses && route.responses.length > 0) {
      const response = route.responses.find(r => r.status >= 200 && r.status < 300);
      if (response?.content) {
        const acceptTypes = Object.keys(response.content);
        if (acceptTypes.length > 0) {
          headers['Accept'] = acceptTypes.join(', ');
        }
      }
    }

    return headers;
  }

  private generateRequestBody(requestBody?: RequestBodyInfo): unknown {
    if (!requestBody) return undefined;

    const contentTypes = Object.keys(requestBody.content);
    if (contentTypes.length === 0) return undefined;

    const firstContentType = contentTypes[0];
    const mediaType = requestBody.content[firstContentType];

    if (mediaType.example) {
      return mediaType.example;
    }

    // Generate example based on schema
    return this.generateExampleFromSchema(mediaType.schema);
  }

  private generateExampleFromSchema(schema: SchemaDefinition): unknown {
    if (schema.example !== undefined) return schema.example;

    switch (schema.type) {
      case 'string':
        if (schema.enum) return schema.enum[0];
        if (schema.format === 'email') return 'user@example.com';
        if (schema.format === 'date') return '2024-01-01';
        if (schema.format === 'date-time') return '2024-01-01T00:00:00Z';
        return 'string';
      
      case 'number':
      case 'integer':
        if (schema.enum) return schema.enum[0];
        if (schema.minimum !== undefined) return schema.minimum;
        return schema.type === 'integer' ? 1 : 1.0;
      
      case 'boolean':
        return true;
      
      case 'array':
        if (schema.items) {
          return [this.generateExampleFromSchema(schema.items)];
        }
        return [];
      
      case 'object':
        const obj: Record<string, unknown> = {};
        if (schema.properties) {
          for (const [key, prop] of Object.entries(schema.properties)) {
            obj[key] = this.generateExampleFromSchema(prop);
          }
        }
        return obj;
      
      default:
        return null;
    }
  }

  private buildUrl(baseUrl: string, path: string, parameters?: Parameter[]): string {
    let url = baseUrl.replace(/\/$/, '') + path;

    // Replace path parameters with placeholders
    if (parameters) {
      for (const param of parameters) {
        if (param.in === 'path') {
          url = url.replace(`{${param.name}}`, `{{${param.name}}}`);
        }
      }
    }

    return url;
  }

  private resolveServerUrl(server: ServerObject): string {
    let url = server.url;

    if (server.variables) {
      for (const [name, variable] of Object.entries(server.variables)) {
        url = url.replace(`{${name}}`, variable.default);
      }
    }

    return url;
  }

  private extractServerVariables(server: ServerObject): Record<string, string> {
    const variables: Record<string, string> = {};

    if (server.variables) {
      for (const [name, variable] of Object.entries(server.variables)) {
        variables[name] = variable.default;
      }
    }

    return variables;
  }

  private mapSecurityType(type: string): AuthProfile['type'] {
    switch (type) {
      case 'apiKey': return 'apiKey';
      case 'http': return 'bearer'; // Assuming bearer for http
      case 'oauth2': return 'oauth2';
      default: return 'bearer';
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
        if (scheme.flows?.clientCredentials?.tokenUrl) {
          config.tokenUrl = scheme.flows.clientCredentials.tokenUrl;
        }
        break;
    }

    return config;
  }

  private isReferenceObject(obj: unknown): obj is ReferenceObject {
    return typeof obj === 'object' && obj !== null && '$ref' in obj;
  }
}