# Workflow Implementation - Enhanced MCP Postman Server

This project now includes comprehensive workflow management capabilities, allowing users to create, manage, and execute complex API testing workflows with full lifecycle management.

## 🚀 Overview

The workflow system provides a complete solution for:
- **Workflow Creation**: Build workflows from templates or custom definitions
- **Workflow Management**: Organize, update, and maintain workflow definitions
- **Workflow Execution**: Execute workflows with full orchestration and error handling
- **Workflow Analytics**: Track execution history and performance metrics
- **Template System**: Use pre-built templates for common workflow patterns

## 🛠️ Available Workflow Tools

### Core Workflow Management

#### `create-workflow`
Create new workflows from templates or custom definitions.

**Parameters:**
- `name` (required): Workflow name
- `description`: Workflow description
- `template`: Template name to use (optional)
- `customDefinition`: Custom workflow definition (optional)
- `tags`: Array of tags for categorization
- `metadata`: Additional metadata

**Example:**
```json
{
  "name": "API Authentication Flow",
  "description": "Complete authentication workflow",
  "template": "auth_flow",
  "tags": ["authentication", "api", "testing"]
}
```

#### `list-workflows`
List all available workflows with optional filtering.

**Parameters:**
- `tags`: Filter by tags
- `status`: Filter by status ('active', 'archived')
- `limit`: Maximum number of workflows to return
- `offset`: Number of workflows to skip

**Example:**
```json
{
  "tags": ["authentication"],
  "status": "active",
  "limit": 10
}
```

#### `get-workflow`
Get detailed information about a specific workflow.

**Parameters:**
- `workflowId` (required): ID of the workflow to retrieve
- `includeHistory`: Include execution history
- `includeTemplates`: Include template information

**Example:**
```json
{
  "workflowId": "workflow-123",
  "includeHistory": true,
  "includeTemplates": false
}
```

#### `update-workflow`
Update an existing workflow definition.

**Parameters:**
- `workflowId` (required): ID of the workflow to update
- `updates` (required): Updates to apply
- `validateOnly`: Only validate without saving

**Example:**
```json
{
  "workflowId": "workflow-123",
  "updates": {
    "description": "Updated description",
    "tags": ["updated", "tags"]
  }
}
```

#### `delete-workflow`
Delete a workflow and its execution history.

**Parameters:**
- `workflowId` (required): ID of the workflow to delete

**Example:**
```json
{
  "workflowId": "workflow-123"
}
```

### Workflow Execution

#### `execute-workflow`
Execute a workflow with full lifecycle management.

**Parameters:**
- `workflowId` (required): ID of the workflow to execute
- `parameters`: Variables for workflow execution
- `options`: Execution options

**Example:**
```json
{
  "workflowId": "workflow-123",
  "parameters": {
    "baseUrl": "https://api.example.com",
    "username": "testuser"
  },
  "options": {
    "timeout": 30000,
    "continueOnError": true,
    "validateResponses": true
  }
}
```

### Workflow Analytics

#### `get-workflow-execution-history`
Get execution history for a workflow.

**Parameters:**
- `workflowId` (required): ID of the workflow
- `limit`: Maximum number of executions to return
- `status`: Filter by execution status
- `startDate`: Start date for filtering
- `endDate`: End date for filtering

**Example:**
```json
{
  "workflowId": "workflow-123",
  "limit": 20,
  "status": "success",
  "startDate": "2024-01-01T00:00:00Z"
}
```

#### `get-workflow-execution-summary`
Get performance summary and analytics for a workflow.

**Parameters:**
- `workflowId` (required): ID of the workflow
- `timeRange`: Time range for analytics
- `includeTrends`: Include trend analysis

**Example:**
```json
{
  "workflowId": "workflow-123",
  "timeRange": "7d",
  "includeTrends": true
}
```

### Template Management

#### `list-workflow-templates`
List available workflow templates.

**Parameters:**
- `category`: Filter by template category
- `tags`: Filter by tags

**Example:**
```json
{
  "category": "authentication"
}
```

#### `create-workflow-template`
Create a new workflow template (not yet implemented).

**Parameters:**
- `name` (required): Template name
- `description`: Template description
- `category` (required): Template category
- `steps` (required): Template steps
- `setup`: Setup operations
- `teardown`: Teardown operations
- `tags`: Array of tags

#### `validate-workflow`
Validate a workflow definition for errors and warnings.

**Parameters:**
- `workflow` (required): Workflow definition to validate
- `strict`: Enable strict validation

**Example:**
```json
{
  "workflow": {
    "name": "Test Workflow",
    "steps": [...]
  },
  "strict": true
}
```

## 🏗️ Workflow Architecture

### Core Components

1. **WorkflowManager**: Manages workflow definitions, templates, and metadata
2. **WorkflowOrchestrator**: Handles workflow execution orchestration
3. **WorkflowExecutorService**: Provides high-level workflow execution services
4. **EnhancedRequestExecutor**: Executes individual workflow steps

### Workflow Structure

```typescript
interface EnhancedWorkflow {
  id: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
  dataExtraction: DataExtractionRule[];
  errorHandling: ErrorHandlingRule[];
  setup?: WorkflowSetupOperation[];
  teardown?: WorkflowTeardownOperation[];
  timeout?: number;
  maxConcurrency?: number;
  parallelSteps?: string[][];
  maxRetries?: number;
  tags?: string[];
}
```

### Step Configuration

```typescript
interface WorkflowStep {
  id: string;
  name: string;
  template: RequestTemplate;
  dependsOn?: string[];
  dataMapping?: DataMapping[];
  continueOnError?: boolean;
  retries?: number;
  timeout?: number;
}
```

### Data Extraction

```typescript
interface DataExtractionRule {
  stepId: string;
  extractFrom: 'response.body' | 'response.headers' | 'response.status';
  path: string; // JSONPath or simple property path
  variableName: string;
}
```

### Error Handling

```typescript
interface ErrorHandlingRule {
  stepId: string;
  condition: ErrorCondition;
  action: 'retry' | 'skip' | 'abort' | 'continue';
  maxRetries?: number;
  retryDelay?: number;
}
```

## 📊 Workflow Execution Lifecycle

### 1. Setup Phase
- Execute setup operations (wait, data setup, etc.)
- Initialize workflow context and variables
- Validate prerequisites

### 2. Main Execution
- Execute workflow steps in dependency order
- Handle data extraction and mapping
- Apply error handling rules
- Support parallel execution where possible

### 3. Teardown Phase
- Execute cleanup operations
- Clean up test data
- Generate execution reports

### 4. Result Processing
- Collect execution results
- Calculate performance metrics
- Update workflow statistics
- Store execution history

## 🔧 Workflow Templates

### Available Categories

- **authentication**: Login flows, token management
- **data_flow**: Data processing workflows
- **testing**: API testing scenarios
- **cleanup**: Data cleanup operations
- **custom**: User-defined templates

### Template Structure

```typescript
interface WorkflowTemplate {
  name: string;
  description?: string;
  category: 'authentication' | 'data_flow' | 'testing' | 'cleanup' | 'custom';
  steps: Array<{
    name: string;
    description: string;
    template: Record<string, unknown>;
    dependencies?: string[];
    dataMapping?: Array<{
      from: string;
      to: string;
      transform?: string;
    }>;
  }>;
  setup?: Array<{
    type: string;
    description: string;
    config: Record<string, unknown>;
  }>;
  teardown?: Array<{
    type: string;
    description: string;
    config: Record<string, unknown>;
    executeOnFailure: boolean;
  }>;
}
```

## 📈 Performance Monitoring

### Execution Metrics

- **Total Executions**: Number of times workflow has been executed
- **Success Rate**: Percentage of successful executions
- **Average Execution Time**: Mean duration of workflow execution
- **Execution History**: Detailed logs of all executions

### Analytics Features

- **Trend Analysis**: Performance trends over time
- **Bottleneck Identification**: Identify slow or failing steps
- **Success Rate Tracking**: Monitor workflow reliability
- **Execution Pattern Analysis**: Understand usage patterns

## 🚨 Error Handling & Recovery

### Error Categories

- **Status Errors**: HTTP status code failures
- **Timeout Errors**: Request timeout failures
- **Network Errors**: Connection failures
- **Validation Errors**: Response validation failures

### Recovery Strategies

- **Retry**: Automatically retry failed steps
- **Skip**: Skip failed steps and continue
- **Abort**: Stop workflow execution
- **Continue**: Continue despite errors

### Error Conditions

```typescript
interface ErrorCondition {
  type: 'status' | 'timeout' | 'network' | 'validation';
  value?: number | string;
  operator?: 'eq' | 'ne' | 'gt' | 'lt' | 'contains';
}
```

## 🔄 Data Flow & Variables

### Variable Resolution

- **Step Dependencies**: Variables from previous steps
- **Global Variables**: Workflow-level variables
- **Environment Variables**: System and environment variables
- **Dynamic Variables**: Generated during execution

### Data Mapping

```typescript
interface DataMapping {
  from: string; // Variable name from previous step
  to: string; // Path in current request
  transform?: 'string' | 'number' | 'boolean' | 'json';
}
```

### Data Extraction

- **JSONPath Support**: Extract data from JSON responses
- **Header Extraction**: Extract values from response headers
- **Status Extraction**: Extract HTTP status information
- **Variable Storage**: Store extracted data for later use

## 🧪 Testing & Validation

### Workflow Validation

- **Dependency Checking**: Verify step dependencies
- **Circular Dependency Detection**: Prevent infinite loops
- **Template Validation**: Validate workflow templates
- **Configuration Validation**: Check workflow configuration

### Testing Features

- **Dry Run**: Validate workflows without execution
- **Step-by-Step Execution**: Execute individual steps
- **Mock Responses**: Test with mock data
- **Performance Testing**: Measure execution performance

## 📁 File Management

### Storage Structure

```
workflows/
├── workflow-123.json
├── workflow-456.json
└── templates/
    ├── auth_flow.json
    ├── data_processing.json
    └── api_testing.json
```

### Persistence

- **Automatic Saving**: Workflows saved automatically
- **Version Control**: Track workflow versions
- **Backup & Restore**: Backup workflow definitions
- **Import/Export**: Share workflows between systems

## 🚀 Getting Started

### 1. List Available Templates

```bash
# List all workflow templates
curl -X POST http://localhost:3000/mcp -d '{
  "tool": "list-workflow-templates"
}'
```

### 2. Create a Workflow

```bash
# Create workflow from template
curl -X POST http://localhost:3000/mcp -d '{
  "tool": "create-workflow",
  "name": "My First Workflow",
  "template": "auth_flow"
}'
```

### 3. Execute a Workflow

```bash
# Execute the workflow
curl -X POST http://localhost:3000/mcp -d '{
  "tool": "execute-workflow",
  "workflowId": "workflow-123",
  "parameters": {
    "baseUrl": "https://api.example.com"
  }
}'
```

### 4. Monitor Execution

```bash
# Get execution history
curl -X POST http://localhost:3000/mcp -d '{
  "tool": "get-workflow-execution-history",
  "workflowId": "workflow-123"
}'
```

## 📚 Examples

### Authentication Workflow

```typescript
const authWorkflow = {
  name: 'User Authentication Flow',
  steps: [
    {
      id: 'login',
      name: 'User Login',
      template: {
        method: 'POST',
        url: '{{baseUrl}}/auth/login',
        body: { username: '{{username}}', password: '{{password}}' }
      }
    },
    {
      id: 'getProfile',
      name: 'Get User Profile',
      template: {
        method: 'GET',
        url: '{{baseUrl}}/user/profile',
        headers: { 'Authorization': 'Bearer {{auth_token}}' }
      },
      dependsOn: ['login']
    }
  ],
  dataExtraction: [
    {
      stepId: 'login',
      extractFrom: 'response.body',
      path: 'token',
      variableName: 'auth_token'
    }
  ]
};
```

### API Testing Workflow

```typescript
const testingWorkflow = {
  name: 'API Endpoint Testing',
  steps: [
    {
      id: 'healthCheck',
      name: 'Health Check',
      template: {
        method: 'GET',
        url: '{{baseUrl}}/health'
      }
    },
    {
      id: 'createResource',
      name: 'Create Test Resource',
      template: {
        method: 'POST',
        url: '{{baseUrl}}/resources',
        body: { name: 'Test Resource', type: 'test' }
      },
      dependsOn: ['healthCheck']
    },
    {
      id: 'cleanup',
      name: 'Cleanup Test Data',
      template: {
        method: 'DELETE',
        url: '{{baseUrl}}/resources/{{resource_id}}'
      },
      dependsOn: ['createResource']
    }
  ],
  setup: [
    {
      type: 'wait',
      description: 'Wait for services to be ready',
      config: { duration: 2000 }
    }
  ],
  teardown: [
    {
      type: 'http_request',
      description: 'Ensure cleanup',
      config: {
        method: 'DELETE',
        url: '{{baseUrl}}/resources/{{resource_id}}'
      },
      executeOnFailure: true
    }
  ]
};
```

## 🔮 Future Enhancements

### Planned Features

- **Visual Workflow Builder**: Drag-and-drop workflow creation
- **Advanced Scheduling**: Cron-based workflow execution
- **Workflow Versioning**: Full version control for workflows
- **Collaboration Features**: Share and collaborate on workflows
- **Advanced Analytics**: Machine learning-based insights
- **Integration APIs**: Connect with external systems
- **Workflow Libraries**: Community-shared workflow collections

### Performance Improvements

- **Parallel Execution**: Enhanced parallel step execution
- **Caching**: Intelligent response caching
- **Load Balancing**: Distribute workflow execution
- **Resource Optimization**: Optimize memory and CPU usage

## 🐛 Troubleshooting

### Common Issues

1. **Circular Dependencies**: Check step dependencies for loops
2. **Variable Resolution**: Ensure variables are properly defined
3. **Timeout Issues**: Adjust timeout settings for slow endpoints
4. **Authentication Errors**: Verify auth tokens and credentials

### Debugging Tips

- Use `validate-workflow` to check for configuration issues
- Enable detailed logging for execution troubleshooting
- Check execution history for error patterns
- Use step-by-step execution for complex workflows

## 📖 API Reference

For detailed API documentation, see the individual component files:
- `src/components/workflow-manager.ts`
- `src/components/workflow-orchestrator.ts`
- `src/components/workflow-executor-service.ts`
- `src/types/execution.ts`

## 🤝 Contributing

When contributing to workflow features:
1. Ensure proper error handling and validation
2. Add comprehensive tests for new functionality
3. Update documentation for new features
4. Consider backward compatibility
5. Follow the existing code patterns and architecture

---

**Note**: This workflow system is designed to be extensible and can be enhanced with additional features based on user requirements and feedback.

