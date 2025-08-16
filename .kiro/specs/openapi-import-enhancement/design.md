# Design Document

## Overview

The enhanced MCP Postman-for-AI server will transform from a basic HTTP testing tool into an intelligent API testing companion that can import OpenAPI specifications, create persistent test configurations, handle enterprise-level testing scenarios, and provide comprehensive debugging assistance. The system will focus primarily on OpenAPI import with optional codebase analysis capabilities, creating a seamless workflow where AI agents can understand, test, and debug backend APIs through natural language interactions.

## Architecture

### Core Components

```mermaid
graph TB
    AI[AI Agent] --> MCP[MCP Server]
    MCP --> Parser[OpenAPI Parser]
    MCP --> CodeAnalyzer[Codebase Analyzer - Optional]
    MCP --> TestManager[Test Manager]
    MCP --> FileManager[JSON File Manager]
    MCP --> Logger[Request Logger]
    MCP --> RateLimit[Rate Limiter]
    MCP --> Executor[Request Executor]
    
    Parser --> Storage[(SQLite DB)]
    CodeAnalyzer -.-> Storage
    TestManager --> FileSystem[postman-mcp/]
    FileManager --> FileSystem
    Logger --> FileSystem
    
    Executor --> RateLimit
    Executor --> External[External APIs]
```

### Enhanced Data Flow

1. **Import Phase**: AI agent provides OpenAPI spec to the system
2. **Route Discovery**: System extracts API routes, schemas, and auth requirements from OpenAPI
3. **Test Generation**: Creates intelligent test templates with realistic data based on schemas
4. **Execution Phase**: Executes requests with rate limiting and retry logic
5. **Logging Phase**: Captures detailed request/response logs in JSON format
6. **Learning Phase**: AI agent analyzes logs to improve future testing
7. **Optional**: Codebase analysis can supplement OpenAPI data when available

## Components and Interfaces

### OpenAPI Parser Enhancement

```typescript
interface OpenAPIParser {
  parseSpec(content: string, format: 'yaml' | 'json'): ParseResult;
  extractRoutes(spec: OpenAPISpec): RouteInfo[];
  generateTemplates(spec: OpenAPISpec): RequestTemplate[];
  createEnvironments(spec: OpenAPISpec): Environment[];
  createAuthProfiles(spec: OpenAPISpec): AuthProfile[];
}

interface ParseResult {
  success: boolean;
  routes: RouteInfo[];
  templates: RequestTemplate[];
  environments: Environment[];
  authProfiles: AuthProfile[];
  errors: ParseError[];
  warnings: string[];
}
```

### Codebase Analyzer (Optional Component)

```typescript
interface CodebaseAnalyzer {
  analyzeProject(projectPath: string): CodeAnalysisResult;
  extractRoutes(files: string[]): RouteInfo[];
  extractSchemas(files: string[]): SchemaDefinition[];
  extractAuthPatterns(files: string[]): AuthPattern[];
  detectFramework(files: string[]): Framework;
}

interface CodeAnalysisResult {
  framework: Framework;
  routes: RouteInfo[];
  schemas: SchemaDefinition[];
  authPatterns: AuthPattern[];
  dependencies: string[];
}

// Note: This component will be implemented as a future enhancement
// Initial focus will be on OpenAPI import functionality
```

### JSON File Manager (New Component)

```typescript
interface JSONFileManager {
  createTestFile(route: RouteInfo, template: RequestTemplate): string;
  updateTestFile(filePath: string, updates: Partial<RequestTemplate>): void;
  loadTestFile(filePath: string): RequestTemplate;
  listTestFiles(): TestFileInfo[];
  organizeByEndpoint(): Map<string, TestFileInfo[]>;
}

interface TestFileInfo {
  filePath: string;
  route: string;
  method: HttpMethod;
  lastModified: Date;
  testCount: number;
}
```

### Request Logger (Enhanced)

```typescript
interface RequestLogger {
  logRequest(request: LoggedRequest): string;
  logResponse(response: LoggedResponse, requestId: string): void;
  queryLogs(filters: LogFilter): LogEntry[];
  analyzePatterms(route: string): PatternAnalysis;
  getSuccessPatterns(route: string): SuccessPattern[];
  getFailurePatterns(route: string): FailurePattern[];
}

interface LoggedRequest {
  id: string;
  timestamp: number;
  route: string;
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  environment: string;
  authProfile?: string;
}

interface LoggedResponse {
  requestId: string;
  timestamp: number;
  status: number;
  headers: Record<string, string>;
  body: unknown;
  durationMs: number;
  error?: string;
}

interface PatternAnalysis {
  successRate: number;
  averageResponseTime: number;
  commonErrors: ErrorPattern[];
  performanceTrends: PerformanceTrend[];
}
```

### Rate Limiter (New Component)

```typescript
interface RateLimiter {
  checkLimit(endpoint: string): Promise<boolean>;
  waitForAvailability(endpoint: string): Promise<void>;
  updateLimits(headers: Record<string, string>): void;
  getRetryDelay(attempt: number): number;
}

interface RateLimitConfig {
  requestsPerSecond: number;
  requestsPerMinute: number;
  burstLimit: number;
  backoffStrategy: 'exponential' | 'linear' | 'fixed';
}
```

### Enhanced Request Executor

```typescript
interface EnhancedRequestExecutor {
  executeRequest(template: RequestTemplate, options: ExecutionOptions): Promise<ExecutionResult>;
  executeParallel(templates: RequestTemplate[], concurrency: number): Promise<ExecutionResult[]>;
  executeWorkflow(workflow: RequestWorkflow): Promise<WorkflowResult>;
  retryWithBackoff(template: RequestTemplate, maxRetries: number): Promise<ExecutionResult>;
}

interface ExecutionOptions {
  environment?: string;
  authProfile?: string;
  timeout?: number;
  retries?: number;
  followRedirects?: boolean;
  validateResponse?: boolean;
}

interface RequestWorkflow {
  steps: WorkflowStep[];
  dataExtraction: DataExtractionRule[];
  errorHandling: ErrorHandlingRule[];
}

interface WorkflowStep {
  template: RequestTemplate;
  dependsOn?: string[];
  dataMapping?: DataMapping[];
  continueOnError?: boolean;
}
```

## Data Models

### Enhanced Route Information

```typescript
interface EnhancedRouteInfo extends RouteInfo {
  framework?: string;
  middleware?: string[];
  validationRules?: ValidationRule[];
  responseSchema?: SchemaDefinition;
  rateLimits?: RateLimitInfo;
  dependencies?: string[];
  testComplexity?: 'simple' | 'medium' | 'complex';
}

interface RateLimitInfo {
  requestsPerSecond?: number;
  requestsPerMinute?: number;
  burstAllowed?: number;
  headers?: string[];
}
```

### Test Configuration Files

```typescript
interface TestConfiguration {
  id: string;
  name: string;
  route: string;
  method: HttpMethod;
  template: RequestTemplate;
  scenarios: TestScenario[];
  metadata: TestMetadata;
}

interface TestScenario {
  name: string;
  description: string;
  data: unknown;
  expectedStatus: number;
  expectedResponse?: unknown;
  tags: string[];
}

interface TestMetadata {
  createdAt: Date;
  lastUsed: Date;
  useCount: number;
  successRate: number;
  averageResponseTime: number;
}
```

## Error Handling

### Comprehensive Error Management

```typescript
interface ErrorHandler {
  handleParseError(error: ParseError): ErrorResponse;
  handleExecutionError(error: ExecutionError): ErrorResponse;
  handleRateLimitError(error: RateLimitError): ErrorResponse;
  handleNetworkError(error: NetworkError): ErrorResponse;
  suggestFixes(error: Error, context: ErrorContext): FixSuggestion[];
}

interface FixSuggestion {
  type: 'code' | 'config' | 'data' | 'auth';
  description: string;
  action: string;
  confidence: number;
}
```

### Graceful Degradation

- **OpenAPI Parse Failures**: Provide detailed error messages and partial import when possible
- **Network Issues**: Implement exponential backoff with jitter
- **Rate Limiting**: Automatic throttling and queue management
- **Authentication Failures**: Clear error messages with auth debugging steps
- **Missing OpenAPI**: Fall back to manual route registration (codebase analysis available as future enhancement)

## Testing Strategy

### Unit Testing

- **OpenAPI Parser**: Test with various spec formats and edge cases
- **Codebase Analyzer**: Test with different frameworks (Express, FastAPI, Spring Boot)
- **Rate Limiter**: Test backoff strategies and concurrent request handling
- **JSON File Manager**: Test file operations and data persistence

### Integration Testing

- **End-to-End Workflows**: Test complete OpenAPI import → testing → logging cycles
- **OpenAPI Spec Variations**: Test with different OpenAPI versions and formats
- **Enterprise Scenarios**: Test rate limiting, parallel requests, and complex auth

### Performance Testing

- **Concurrent Request Handling**: Test with high concurrency loads
- **Large OpenAPI Specs**: Test parsing performance with complex specifications
- **Log File Management**: Test with large volumes of request/response logs

## File System Organization

### postman-mcp Directory Structure

```
postman-mcp/
├── tests/
│   ├── users/
│   │   ├── create-user.json
│   │   ├── get-user.json
│   │   └── update-user.json
│   └── auth/
│       ├── login.json
│       └── refresh-token.json
├── logs/
│   ├── 2025-01-15/
│   │   ├── requests.jsonl
│   │   └── errors.jsonl
│   └── 2025-01-16/
│       ├── requests.jsonl
│       └── errors.jsonl
├── environments/
│   ├── development.json
│   ├── staging.json
│   └── production.json
└── auth-profiles/
    ├── api-key.json
    ├── jwt-token.json
    └── oauth2.json
```

### Log File Format

```typescript
interface RequestLogEntry {
  timestamp: string;
  id: string;
  route: string;
  method: string;
  url: string;
  request: {
    headers: Record<string, string>;
    body?: unknown;
  };
  response: {
    status: number;
    headers: Record<string, string>;
    body: unknown;
    durationMs: number;
  };
  environment?: string;
  authProfile?: string;
  success: boolean;
  error?: string;
}
```

## Security Considerations

- **Credential Management**: Never log sensitive auth tokens or API keys
- **File Permissions**: Restrict access to postman-mcp directory
- **Input Validation**: Sanitize all OpenAPI spec inputs and codebase paths
- **Rate Limiting**: Prevent abuse of external APIs through intelligent throttling