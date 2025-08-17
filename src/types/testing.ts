// Test configuration and management types

import { RequestTemplate } from './index.js';

export interface TestConfiguration {
  id: string;
  name: string;
  route: string;
  method: string;
  template: RequestTemplate;
  scenarios: TestScenario[];
  metadata: TestMetadata;
}

export interface TestScenario {
  id: string;
  name: string;
  description: string;
  data: unknown;
  expectedStatus: number;
  expectedResponse?: unknown;
  tags: string[];
  enabled: boolean;
}

export interface TestMetadata {
  createdAt: Date;
  lastUsed: Date;
  useCount: number;
  successRate: number;
  averageResponseTime: number;
  lastSuccessfulRun?: Date;
  lastFailedRun?: Date;
}

export interface TestFileInfo {
  filePath: string;
  route: string;
  method: string;
  lastModified: Date;
  testCount: number;
  enabled: boolean;
}

export interface TestValidationRule {
  field: string;
  type: 'required' | 'type' | 'format' | 'range' | 'pattern' | 'custom';
  value?: unknown;
  message?: string;
}

export interface EnhancedRouteInfo {
  path: string;
  method: string;
  summary?: string;
  description?: string;
  framework?: string;
  middleware?: string[];
  validationRules?: TestValidationRule[];
  responseSchema?: import('./index.js').SchemaDefinition;
  rateLimits?: import('./execution.js').RateLimitInfo;
  dependencies?: string[];
  testComplexity?: 'simple' | 'medium' | 'complex';
  parameters?: import('./index.js').Parameter[];
  requestBody?: import('./index.js').RequestBodyInfo;
  responses?: import('./index.js').ResponseInfo[];
  security?: import('./index.js').SecurityRequirement[];
  tags?: string[];
}