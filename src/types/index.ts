// Core types and interfaces for the enhanced MCP Postman server

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface RouteInfo {
  path: string;
  method: HttpMethod;
  summary?: string;
  description?: string;
  parameters?: Parameter[];
  requestBody?: RequestBodyInfo;
  responses?: ResponseInfo[];
  security?: SecurityRequirement[];
  tags?: string[];
}

export interface Parameter {
  name: string;
  in: 'query' | 'header' | 'path' | 'cookie';
  required?: boolean;
  schema: SchemaDefinition;
  description?: string;
  example?: unknown;
}

export interface RequestBodyInfo {
  required?: boolean;
  content: Record<string, MediaTypeInfo>;
  description?: string;
}

export interface MediaTypeInfo {
  schema: SchemaDefinition;
  example?: unknown;
  examples?: Record<string, ExampleInfo>;
}

export interface ExampleInfo {
  summary?: string;
  description?: string;
  value: unknown;
}

export interface ResponseInfo {
  status: number;
  description: string;
  headers?: Record<string, HeaderInfo>;
  content?: Record<string, MediaTypeInfo>;
}

export interface HeaderInfo {
  description?: string;
  required?: boolean;
  schema: SchemaDefinition;
}

export interface SchemaDefinition {
  type?: string;
  format?: string;
  properties?: Record<string, SchemaDefinition>;
  items?: SchemaDefinition;
  required?: string[];
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
  example?: unknown;
  description?: string;
  nullable?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  xml?: { name?: string };
}

export interface SecurityRequirement {
  [key: string]: string[];
}

export interface Environment {
  id: string;
  name: string;
  baseUrl: string;
  variables: Record<string, string>;
  description?: string;
}

export interface AuthProfile {
  id: string;
  name: string;
  type: 'apiKey' | 'bearer' | 'basic' | 'oauth2';
  config: AuthConfig;
  description?: string;
}

export interface AuthConfig {
  // API Key auth
  apiKey?: string;
  apiKeyHeader?: string;

  // Bearer token auth
  token?: string;

  // Basic auth
  username?: string;
  password?: string;

  // OAuth2
  clientId?: string;
  clientSecret?: string;
  tokenUrl?: string;
  scopes?: string[];
}

export interface RequestTemplate {
  id: string;
  name: string;
  route: RouteInfo;
  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
  body?: unknown;
  environment?: string;
  authProfile?: string;
  timeout?: number;
  followRedirects?: boolean;
  validateResponse?: boolean;
}