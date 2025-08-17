// Main entry point for the enhanced MCP Postman server

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { 
  ListToolsRequestSchema, 
  CallToolRequestSchema
} from '@modelcontextprotocol/sdk/types.js';

// Import workflow orchestration components
import { WorkflowOrchestrator } from './components/workflow-orchestrator.js';
import { WorkflowManager } from './components/workflow-manager.js';
import { WorkflowExecutorService } from './components/workflow-executor-service.js';

// Import performance monitoring and debugging components
import { PerformanceMonitor } from './components/performance-monitor.js';
import { DebuggingAssistant } from './components/debugging-assistant.js';

// Import comprehensive error handling
import { ComprehensiveErrorHandler } from './components/comprehensive-error-handler.js';

// Import utility functions
import * as utils from './utils/index.js';

// Import actual implementations
import { OpenAPIParserImpl } from './components/openapi-parser.js';
import { JSONFileManagerImpl } from './components/json-file-manager.js';
import { DetailedRequestLogger } from './components/request-logger.js';
import { IntelligentRateLimiter } from './components/rate-limiter.js';
import { EnhancedRequestExecutorImpl } from './components/enhanced-request-executor.js';

const server = new Server(
  {
    name: 'postman-mcp-server',
    version: '1.0.0',
  }
);

// Initialize components
const openAPIParser = new OpenAPIParserImpl();
const jsonFileManager = new JSONFileManagerImpl();
const requestLogger = new DetailedRequestLogger();
const rateLimiter = new IntelligentRateLimiter();
const enhancedRequestExecutor = new EnhancedRequestExecutorImpl(rateLimiter, requestLogger);
const performanceMonitor = new PerformanceMonitor();
const workflowOrchestrator = new WorkflowOrchestrator(enhancedRequestExecutor, requestLogger, rateLimiter);
const workflowManager = new WorkflowManager(jsonFileManager, requestLogger);
const workflowExecutorService = new WorkflowExecutorService(workflowOrchestrator, workflowManager, requestLogger, rateLimiter);
const debuggingAssistant = new DebuggingAssistant(performanceMonitor);

// Initialize comprehensive error handler
const errorHandler = new ComprehensiveErrorHandler({
  enableDetailedLogging: true,
  enableErrorRecovery: true,
  maxRetryAttempts: 3
});

// Initialize logger
requestLogger.initialize().catch(console.error);

// Register MCP tools and handlers

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'import-openapi',
        description: 'Import OpenAPI specification and generate test templates',
        inputSchema: {
          type: 'object',
          properties: {
            content: { type: 'string', description: 'OpenAPI specification content (YAML or JSON)' },
            format: { type: 'string', enum: ['yaml', 'json'], description: 'Format of the OpenAPI specification' },
            validateOnly: { type: 'boolean', description: 'Only validate the spec without importing' },
            partialImport: { type: 'boolean', description: 'Allow partial import for malformed specs' }
          },
          required: ['content']
        }
      },
      {
        name: 'list-test-files',
        description: 'List test configuration files with optional filtering',
        inputSchema: {
          type: 'object',
          properties: {
            endpoint: { type: 'string', description: 'Filter by specific endpoint' },
            method: { type: 'string', description: 'Filter by HTTP method' },
            tags: { type: 'array', items: { type: 'string' }, description: 'Filter by tags' }
          }
        }
      },
      {
        name: 'get-test-file',
        description: 'Load a specific test configuration file',
        inputSchema: {
          type: 'object',
          properties: {
            filePath: { type: 'string', description: 'Path to the test file' }
          },
          required: ['filePath']
        }
      },
      {
        name: 'update-test-file',
        description: 'Update a test configuration file',
        inputSchema: {
          type: 'object',
          properties: {
            filePath: { type: 'string', description: 'Path to the test file' },
            updates: { type: 'object', description: 'Updates to apply to the test file' }
          },
          required: ['filePath', 'updates']
        }
      },
      {
        name: 'organize-test-files',
        description: 'Organize test files by endpoint',
        inputSchema: {
          type: 'object',
          properties: {
            byEndpoint: { type: 'boolean', description: 'Organize files by endpoint' },
            createBackups: { type: 'boolean', description: 'Create backups before reorganization' }
          }
        }
      },
      {
        name: 'query-logs',
        description: 'Query request/response logs with filters',
        inputSchema: {
          type: 'object',
          properties: {
            route: { type: 'string', description: 'Filter by route' },
            method: { type: 'string', description: 'Filter by HTTP method' },
            status: { type: 'number', description: 'Filter by response status' },
            startDate: { type: 'string', description: 'Start date for log filtering' },
            endDate: { type: 'string', description: 'End date for log filtering' },
            limit: { type: 'number', description: 'Maximum number of log entries to return' }
          }
        }
      },
      {
        name: 'analyze-patterns',
        description: 'Analyze request/response patterns for a specific route',
        inputSchema: {
          type: 'object',
          properties: {
            route: { type: 'string', description: 'Route to analyze patterns for' },
            timeRange: { type: 'string', description: 'Time range for analysis (e.g., 24h, 7d, 30d)' }
          },
          required: ['route']
        }
      },
      {
        name: 'execute-parallel-requests',
        description: 'Execute multiple requests in parallel with concurrency control',
        inputSchema: {
          type: 'object',
          properties: {
            templates: { type: 'array', items: { type: 'object' }, description: 'Array of request templates to execute' },
            concurrency: { type: 'number', description: 'Maximum number of concurrent requests' },
            timeout: { type: 'number', description: 'Timeout for each request in milliseconds' },
            retries: { type: 'number', description: 'Number of retries for failed requests' }
          },
          required: ['templates']
        }
      },
      {
        name: 'create-workflow',
        description: 'Create a new workflow from template or custom definition',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Name of the workflow' },
            description: { type: 'string', description: 'Description of the workflow' },
            template: { type: 'string', description: 'Template name to use (optional)' },
            customDefinition: { type: 'object', description: 'Custom workflow definition (optional)' },
            tags: { type: 'array', items: { type: 'string' }, description: 'Tags for categorization' },
            metadata: { type: 'object', description: 'Additional metadata' }
          },
          required: ['name']
        }
      },
      {
        name: 'list-workflows',
        description: 'List all available workflows with optional filtering',
        inputSchema: {
          type: 'object',
          properties: {
            tags: { type: 'array', items: { type: 'string' }, description: 'Filter by tags' },
            status: { type: 'string', enum: ['active', 'archived', 'draft'], description: 'Filter by status' },
            limit: { type: 'number', description: 'Maximum number of workflows to return' },
            offset: { type: 'number', description: 'Number of workflows to skip' }
          }
        }
      },
      {
        name: 'get-workflow',
        description: 'Get detailed information about a specific workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow to retrieve' },
            includeHistory: { type: 'boolean', description: 'Include execution history' },
            includeTemplates: { type: 'boolean', description: 'Include template information' }
          },
          required: ['workflowId']
        }
      },
      {
        name: 'update-workflow',
        description: 'Update an existing workflow definition',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow to update' },
            updates: { type: 'object', description: 'Updates to apply to the workflow' },
            validateOnly: { type: 'boolean', description: 'Only validate without saving' }
          },
          required: ['workflowId', 'updates']
        }
      },
      {
        name: 'delete-workflow',
        description: 'Delete a workflow and its execution history',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow to delete' },
            archiveOnly: { type: 'boolean', description: 'Archive instead of deleting' }
          },
          required: ['workflowId']
        }
      },
      {
        name: 'execute-workflow',
        description: 'Execute a workflow of sequential requests',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow to execute' },
            parameters: { type: 'object', description: 'Parameters for the workflow execution' },
            options: {
              type: 'object',
              properties: {
                timeout: { type: 'number', description: 'Overall workflow timeout in milliseconds' },
                continueOnError: { type: 'boolean', description: 'Continue execution on step failure' },
                validateResponses: { type: 'boolean', description: 'Validate responses against schemas' }
              }
            }
          },
          required: ['workflowId']
        }
      },
      {
        name: 'get-workflow-execution-history',
        description: 'Get execution history for a workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow' },
            limit: { type: 'number', description: 'Maximum number of executions to return' },
            status: { type: 'string', enum: ['success', 'failure', 'cancelled'], description: 'Filter by execution status' },
            startDate: { type: 'string', description: 'Start date for filtering' },
            endDate: { type: 'string', description: 'End date for filtering' }
          },
          required: ['workflowId']
        }
      },
      {
        name: 'get-workflow-execution-summary',
        description: 'Get performance summary and analytics for a workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'ID of the workflow' },
            timeRange: { type: 'string', description: 'Time range for analytics (e.g., 24h, 7d, 30d)' },
            includeTrends: { type: 'boolean', description: 'Include trend analysis' }
          },
          required: ['workflowId']
        }
      },
      {
        name: 'list-workflow-templates',
        description: 'List available workflow templates',
        inputSchema: {
          type: 'object',
          properties: {
            category: { type: 'string', enum: ['authentication', 'data_flow', 'testing', 'cleanup', 'custom'], description: 'Filter by template category' },
            tags: { type: 'array', items: { type: 'string' }, description: 'Filter by tags' }
          }
        }
      },
      {
        name: 'create-workflow-template',
        description: 'Create a new workflow template',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Name of the template' },
            description: { type: 'string', description: 'Description of the template' },
            category: { type: 'string', enum: ['authentication', 'data_flow', 'testing', 'cleanup', 'custom'], description: 'Template category' },
            steps: { type: 'array', description: 'Template steps' },
            setup: { type: 'array', description: 'Setup operations' },
            teardown: { type: 'array', description: 'Teardown operations' },
            tags: { type: 'array', items: { type: 'string' }, description: 'Tags for categorization' }
          },
          required: ['name', 'category', 'steps']
        }
      },
      {
        name: 'validate-workflow',
        description: 'Validate a workflow definition for errors and warnings',
        inputSchema: {
          type: 'object',
          properties: {
            workflow: { type: 'object', description: 'Workflow definition to validate' },
            strict: { type: 'boolean', description: 'Enable strict validation' }
          },
          required: ['workflow']
        }
      },
      {
        name: 'analyze-performance',
        description: 'Analyze API performance metrics and identify bottlenecks',
        inputSchema: {
          type: 'object',
          properties: {
            route: { type: 'string', description: 'Route to analyze performance for' },
            timeRange: { type: 'string', description: 'Time range for analysis' },
            includeBottlenecks: { type: 'boolean', description: 'Include bottleneck analysis' },
            includeTrends: { type: 'boolean', description: 'Include performance trends' }
          }
        }
      },
      {
        name: 'get-debugging-suggestions',
        description: 'Get intelligent debugging suggestions based on failure patterns',
        inputSchema: {
          type: 'object',
          properties: {
            route: { type: 'string', description: 'Route to get debugging suggestions for' },
            errorType: { type: 'string', description: 'Type of error to get suggestions for' },
            includePatterns: { type: 'boolean', description: 'Include failure pattern analysis' },
            includeLoadTesting: { type: 'boolean', description: 'Include load testing suggestions' }
          },
          required: ['route']
        }
      }
    ]
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  if (!args) {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: false,
            error: 'No arguments provided',
            message: 'Tool execution requires arguments'
          }, null, 2)
        }
      ],
      isError: true
    };
  }
  
  try {
    let result: any;
    
    switch (name) {
      case 'import-openapi': {
        // 8.1 Enhance existing import-openapi endpoint (Requirements: 1.1, 1.2, 1.4, 7.5)
        const parseResult = await openAPIParser.parseSpec(
          args.content as string, 
          (args.format as 'yaml' | 'json') || 'yaml'
        );
        
        if (args.validateOnly) {
          result = {
            success: parseResult.success,
            errors: parseResult.errors,
            warnings: parseResult.warnings,
            message: parseResult.success ? 'OpenAPI specification is valid' : 'OpenAPI specification has validation errors'
          };
        } else if (parseResult.success || args.partialImport) {
          const templates = parseResult.templates || [];
          const environments = parseResult.environments || [];
          const authProfiles = parseResult.authProfiles || [];

          const createdFiles: string[] = [];
          for (const template of templates) {
            try {
              const filePath = await jsonFileManager.createTestFile(
                template.url || 'unknown', 
                template as any
              );
              createdFiles.push(filePath);
            } catch (error) {
              console.error(`Failed to create test file for route: ${template.url}`, error);
            }
          }

          result = {
            success: true,
            routes: parseResult.routes,
            templates: templates.length,
            environments: environments.length,
            authProfiles: authProfiles.length,
            createdFiles,
            errors: parseResult.errors,
            warnings: parseResult.warnings,
            message: `Successfully imported ${parseResult.routes.length} routes with ${templates.length} test templates`
          };
        } else {
          result = {
            success: false,
            errors: parseResult.errors,
            message: 'OpenAPI specification import failed due to validation errors'
          };
        }
        break;
      }

      case 'list-test-files': {
        // 8.2 Create new file management endpoints (Requirements: 2.1, 2.2, 6.1)
        const files = await jsonFileManager.listTestFiles();
        let filteredFiles = files;

        if (args.endpoint) {
          filteredFiles = filteredFiles.filter(f => f.route.includes(args.endpoint as string));
        }
        if (args.method) {
          filteredFiles = filteredFiles.filter(f => f.method === args.method);
        }

        result = {
          success: true,
          files: filteredFiles,
          total: filteredFiles.length,
          message: `Found ${filteredFiles.length} test files`
        };
        break;
      }

      case 'get-test-file': {
        const template = await jsonFileManager.loadTestFile(args.filePath as string);
        result = {
          success: true,
          template,
          message: 'Test file loaded successfully'
        };
        break;
      }

      case 'update-test-file': {
        await jsonFileManager.updateTestFile(args.filePath as string, args.updates as Record<string, unknown>);
        result = {
          success: true,
          message: 'Test file updated successfully'
        };
        break;
      }

      case 'organize-test-files': {
        const organization = await jsonFileManager.organizeByEndpoint();
        result = {
          success: true,
          organization: Object.fromEntries(organization),
          message: 'Test files organized successfully'
        };
        break;
      }

      case 'query-logs': {
        const filters = {
          route: args.route as string | undefined,
          method: args.method as string | undefined,
          status: args.status as number | undefined,
          startDate: args.startDate ? new Date(args.startDate as string) : undefined,
          endDate: args.endDate ? new Date(args.endDate as string) : undefined
        };

        const logs = await requestLogger.queryLogs(filters);
        const limitedLogs = logs.slice(0, (args.limit as number) || 100);

        result = {
          success: true,
          logs: limitedLogs,
          total: logs.length,
          returned: limitedLogs.length,
          message: `Found ${logs.length} log entries, returned ${limitedLogs.length}`
        };
        break;
      }

      case 'analyze-patterns': {
        const analysis = await requestLogger.analyzePatterns(args.route as string);
        result = {
          success: true,
          analysis,
          message: `Pattern analysis completed for route: ${args.route}`
        };
        break;
      }

      case 'execute-parallel-requests': {
        // 8.3 Add enterprise testing endpoints (Requirements: 7.2, 8.1, 9.1)
        const results = await enhancedRequestExecutor.executeParallel(
          args.templates as any[],
          (args.concurrency as number) || 5
        );

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.length - successCount;

        result = {
          success: true,
          results,
          summary: {
            total: results.length,
            successful: successCount,
            failed: failureCount,
            successRate: (successCount / results.length) * 100
          },
          message: `Executed ${results.length} parallel requests with ${successCount} successful and ${failureCount} failed`
        };
        break;
      }

      case 'execute-workflow': {
        const workflowResult = await workflowExecutorService.executeWorkflow({
          workflowId: args.workflowId as string,
          variables: (args.parameters as Record<string, unknown>) || {},
          options: (args.options as Record<string, unknown>) || {}
        });

        result = {
          success: true,
          result: workflowResult,
          message: `Workflow ${args.workflowId} executed successfully`
        };
        break;
      }

      case 'create-workflow': {
        let workflowDefinition;
        
        if (args.template) {
          workflowDefinition = await workflowManager.createFromTemplate(args.template as string, {
            name: args.name as string,
            description: args.description as string,
            tags: args.tags as string[] || []
          });
        } else if (args.customDefinition) {
          // Merge custom definition with provided properties
          const enhancedDefinition = {
            ...(args.customDefinition as any),
            name: args.name as string,
            description: args.description as string,
            tags: args.tags as string[] || []
          };
          
          workflowDefinition = await workflowManager.createWorkflow(
            enhancedDefinition,
            args.metadata as any || {}
          );
        } else {
          throw new Error('Either template or customDefinition must be provided');
        }

        result = {
          success: true,
          workflow: workflowDefinition,
          message: `Workflow '${args.name}' created successfully`
        };
        break;
      }

      case 'list-workflows': {
        const workflows = await workflowManager.listWorkflows({
          tags: args.tags as string[],
          status: args.status as 'active' | 'archived'
        });

        // Apply limit and offset manually since the method doesn't support them
        let filteredWorkflows = workflows;
        if (args.offset) {
          filteredWorkflows = filteredWorkflows.slice(args.offset as number);
        }
        if (args.limit) {
          filteredWorkflows = filteredWorkflows.slice(0, args.limit as number);
        }

        result = {
          success: true,
          workflows: filteredWorkflows,
          total: workflows.length,
          returned: filteredWorkflows.length,
          message: `Found ${workflows.length} workflows, returned ${filteredWorkflows.length}`
        };
        break;
      }

      case 'get-workflow': {
        const workflow = await workflowManager.loadWorkflow(args.workflowId as string);
        if (!workflow) {
          throw new Error(`Workflow ${args.workflowId} not found`);
        }

        let history;
        if (args.includeHistory) {
          history = await workflowManager.getExecutionHistory(args.workflowId as string);
        }

        let templates;
        if (args.includeTemplates) {
          templates = workflowManager.getWorkflowTemplates();
        }

        result = {
          success: true,
          workflow,
          history,
          templates,
          message: `Workflow '${workflow.name}' retrieved successfully`
        };
        break;
      }

      case 'update-workflow': {
        if (args.validateOnly) {
          // Use the available validation method
          const validation = workflowManager.validateWorkflowDependencies(args.updates as any);
          result = {
            success: validation.isValid,
            validation,
            message: validation.isValid ? 'Workflow validation passed' : 'Workflow validation failed'
          };
        } else {
          const updatedWorkflow = await workflowManager.updateWorkflow(
            args.workflowId as string,
            args.updates as any
          );
          if (updatedWorkflow) {
            result = {
              success: true,
              workflow: updatedWorkflow,
              message: `Workflow '${updatedWorkflow.name}' updated successfully`
            };
          } else {
            throw new Error(`Failed to update workflow ${args.workflowId}`);
          }
        }
        break;
      }

      case 'delete-workflow': {
        const deleted = await workflowManager.deleteWorkflow(args.workflowId as string);
        if (deleted) {
          result = {
            success: true,
            message: `Workflow ${args.workflowId} deleted successfully`
          };
        } else {
          throw new Error(`Failed to delete workflow ${args.workflowId}`);
        }
        break;
      }

      case 'get-workflow-execution-history': {
        const history = await workflowManager.getExecutionHistory(args.workflowId as string);
        let filteredHistory = history;

        if (args.status) {
          filteredHistory = history.filter(h => h.status === args.status);
        }
        if (args.startDate) {
          const startDate = new Date(args.startDate as string);
          filteredHistory = history.filter(h => h.startTime >= startDate);
        }
        if (args.endDate) {
          const endDate = new Date(args.endDate as string);
          filteredHistory = history.filter(h => h.startTime <= endDate);
        }

        if (args.limit) {
          filteredHistory = filteredHistory.slice(0, args.limit as number);
        }

        result = {
          success: true,
          history: filteredHistory,
          total: history.length,
          returned: filteredHistory.length,
          message: `Found ${history.length} executions, returned ${filteredHistory.length}`
        };
        break;
      }

      case 'get-workflow-execution-summary': {
        // Get execution history and create a summary manually
        const history = await workflowManager.getExecutionHistory(args.workflowId as string);
        const totalExecutions = history.length;
        const successfulExecutions = history.filter(h => h.status === 'completed' && h.result?.success).length;
        const successRate = totalExecutions > 0 ? (successfulExecutions / totalExecutions) * 100 : 0;
        
        const summary = {
          workflowId: args.workflowId,
          totalExecutions,
          successRate,
          recentExecutions: history.slice(0, 5).map(h => ({
            id: h.id,
            status: h.status,
            duration: h.result?.durationMs || 0,
            timestamp: h.startTime
          }))
        };

        result = {
          success: true,
          summary,
          message: `Execution summary retrieved for workflow ${args.workflowId}`
        };
        break;
      }

      case 'list-workflow-templates': {
        const templates = workflowManager.getWorkflowTemplates();
        
        // Apply filters manually
        let filteredTemplates = templates;
        if (args.category) {
          filteredTemplates = filteredTemplates.filter(t => t.category === args.category);
        }
        // Note: WorkflowTemplate doesn't have tags, so tag filtering is not available

        result = {
          success: true,
          templates: filteredTemplates,
          total: templates.length,
          returned: filteredTemplates.length,
          message: `Found ${templates.length} workflow templates, returned ${filteredTemplates.length}`
        };
        break;
      }

      case 'create-workflow-template': {
        // For now, return an error since template creation is not implemented
        throw new Error('Workflow template creation is not yet implemented');
      }

      case 'validate-workflow': {
        const validation = workflowManager.validateWorkflowDependencies(args.workflow as any);
        
        result = {
          success: validation.isValid,
          validation,
          message: validation.isValid ? 'Workflow validation passed' : 'Workflow validation failed'
        };
        break;
      }

      case 'analyze-performance': {
        let metrics;
        if (args.route) {
          metrics = await performanceMonitor.getMetricsForRoute(args.route as string, 'GET', 24 * 60 * 60 * 1000);
        } else {
          // Get all metrics for the last 24 hours
          const allRoutes = [...new Set(performanceMonitor['metrics'].map(m => m.route))];
          metrics = allRoutes.flatMap(route => 
            performanceMonitor.getMetricsForRoute(route, 'GET', 24 * 60 * 60 * 1000)
          );
        }

        let bottlenecks;
        if (args.includeBottlenecks !== false) {
          // Use the available method to identify bottlenecks
          if (args.route) {
            bottlenecks = performanceMonitor.identifyBottlenecks(args.route as string, 'GET');
          } else {
            // Get bottlenecks for all routes
            const allRoutes = [...new Set(performanceMonitor['metrics'].map(m => m.route))];
            bottlenecks = allRoutes.flatMap(route => 
              performanceMonitor.identifyBottlenecks(route, 'GET')
            );
          }
        }

        let trends;
        if (args.includeTrends !== false) {
          if (args.route) {
            trends = performanceMonitor.analyzePerformanceTrends(args.route as string, 'GET');
          } else {
            // Analyze trends for all routes
            const allRoutes = [...new Set(performanceMonitor['metrics'].map(m => m.route))];
            trends = allRoutes.flatMap(route => 
              performanceMonitor.analyzePerformanceTrends(route, 'GET')
            );
          }
        }

        result = {
          success: true,
          metrics,
          bottlenecks,
          trends,
          message: `Performance analysis completed${args.route ? ` for route: ${args.route}` : ''}`
        };
        break;
      }

      case 'get-debugging-suggestions': {
        // Create a proper DebuggingContext object with required properties
        const context = {
          route: args.route as string,
          method: 'GET', // Default method
          recentFailures: 0, // Will be populated by the assistant
          performanceMetrics: [], // Will be populated by the assistant
          errorHistory: [], // Will be populated by the assistant
          environment: 'default', // Default environment
          authProfile: undefined,
          requestPatterns: [] // Will be populated by the assistant
        };

        const suggestions = await debuggingAssistant.generateDebuggingSuggestions(context);

        result = {
          success: true,
          suggestions,
          message: `Retrieved ${suggestions.length} debugging suggestions for route: ${args.route}`
        };
        break;
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }
      ],
      isError: false
    };

  } catch (error) {
    // Use comprehensive error handler to process the error
    const detailedError = await errorHandler.createDetailedError(
      error,
      'system',
      { endpoint: name, method: 'tool_execution' }
    );
    
    // Log the error for analysis
    errorHandler.logError(detailedError);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error occurred',
            message: `Failed to execute tool: ${name}`,
            errorId: detailedError.id,
            category: detailedError.category,
            severity: detailedError.severity
          }, null, 2)
        }
      ],
      isError: true
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Enhanced MCP Postman server running on stdio');
  console.error('MCP tools and handlers registered successfully');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Server error:', error);
    process.exit(1);
  });
}

// Export workflow orchestration components
export { 
  server,
  WorkflowOrchestrator,
  WorkflowManager,
  WorkflowExecutorService
};

// Export performance monitoring and debugging components
export {
  PerformanceMonitor,
  DebuggingAssistant
};

// Export comprehensive error handler
export {
  ComprehensiveErrorHandler
};

// Export utility functions
export { utils };

// Export types for external use
export type {
  WorkflowDefinition,
  WorkflowMetadata,
  WorkflowExecutionHistory,
  WorkflowTemplate
} from './components/workflow-manager.js';

export type {
  WorkflowExecutionRequest,
  WorkflowExecutionResponse,
  WorkflowProgress,
  WorkflowExecutionSummary
} from './components/workflow-executor-service.js';

// Export performance monitoring types
export type {
  PerformanceMetrics,
  PerformanceTrend,
  BottleneckAnalysis,
  PerformanceComparison
} from './components/performance-monitor.js';

// Export debugging assistant types
export type {
  FailurePattern,
  ErrorCorrelation,
  DebuggingSuggestion,
  LoadTestingPattern,
  DebuggingContext
} from './components/debugging-assistant.js';