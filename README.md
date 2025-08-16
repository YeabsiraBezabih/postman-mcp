# Enhanced MCP Postman Server

An intelligent API testing companion that can import OpenAPI specifications, create persistent test configurations, handle enterprise-level testing scenarios, and provide comprehensive debugging assistance.

## Features

- **OpenAPI Import**: Parse OpenAPI 3.0+ specifications and automatically generate test templates
- **Intelligent Test Data Generation**: Create realistic test data based on schemas and validation rules
- **Persistent Test Configurations**: Store and manage JSON test files for repeated testing
- **Enterprise-Level Request Handling**: Rate limiting, parallel execution, and comprehensive HTTP method support
- **Comprehensive Logging**: Detailed request/response logging with pattern analysis
- **Workflow Orchestration**: Sequential request workflows with data passing
- **Advanced Debugging**: Performance analysis and intelligent debugging assistance

## Project Structure

```
├── src/
│   ├── components/          # Implementation classes (to be created)
│   ├── interfaces/          # TypeScript interfaces for all components
│   ├── types/              # Type definitions
│   ├── utils/              # Utility functions (to be created)
│   ├── tests/              # Unit and integration tests (to be created)
│   └── index.ts            # Main entry point
├── postman-mcp/            # File management directory
│   ├── tests/              # Test configuration files
│   ├── logs/               # Request/response logs
│   ├── environments/       # Environment configurations
│   └── auth-profiles/      # Authentication profiles
├── package.json            # Project dependencies and scripts
├── tsconfig.json           # TypeScript configuration
└── README.md              # This file
```

## Dependencies

### Core Dependencies
- `@modelcontextprotocol/sdk`: MCP server framework
- `yaml`: YAML parsing for OpenAPI specs
- `ajv` & `ajv-formats`: JSON schema validation
- `sqlite3`: Database for storing route and log data
- `axios`: HTTP client for request execution
- `p-limit` & `p-queue`: Concurrency control for parallel requests

### Development Dependencies
- `typescript`: TypeScript compiler
- `tsx`: TypeScript execution for development
- `vitest`: Testing framework
- `eslint`: Code linting
- Various TypeScript and ESLint plugins

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Build the project:
   ```bash
   npm run build
   ```

3. Run in development mode:
   ```bash
   npm run dev
   ```

4. Run tests:
   ```bash
   npm test
   ```

## Implementation Status

This is the initial project setup. The following components need to be implemented:

- [ ] OpenAPI Parser
- [ ] JSON File Manager
- [ ] Request Logger
- [ ] Rate Limiter
- [ ] Enhanced Request Executor
- [ ] MCP Tool Handlers
- [ ] Comprehensive Test Suite

## Requirements Addressed

This setup addresses the following requirements:
- **1.1**: Project structure for analyzing and understanding API routes
- **2.1**: JSON file management system for persistent test configurations
- **6.1**: Logging infrastructure for detailed request/response tracking

## Next Steps

The next tasks will implement the core functionality:
1. OpenAPI parser with comprehensive error handling
2. Intelligent test data generation
3. Authentication profile extraction
4. Environment generation from servers
5. JSON file management system
6. Request logging and analysis
7. Enterprise-level request handling
8. Workflow orchestration
9. Performance monitoring and debugging
10. API endpoint integration