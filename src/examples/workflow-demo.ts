#!/usr/bin/env node

/**
 * Workflow Management Demo
 * Demonstrates the comprehensive workflow capabilities of the enhanced MCP Postman server
 */

import { WorkflowManager } from '../components/workflow-manager.js';
import { WorkflowOrchestrator } from '../components/workflow-orchestrator.js';
import { WorkflowExecutorService } from '../components/workflow-executor-service.js';
import { JSONFileManagerImpl } from '../components/json-file-manager.js';
import { DetailedRequestLogger } from '../components/request-logger.js';
import { IntelligentRateLimiter } from '../components/rate-limiter.js';
import { EnhancedRequestExecutorImpl } from '../components/enhanced-request-executor.js';

async function demonstrateWorkflowCapabilities() {
  console.log('🚀 Workflow Management Demo\n');

  try {
    // Initialize components
    const jsonFileManager = new JSONFileManagerImpl();
    const requestLogger = new DetailedRequestLogger();
    const rateLimiter = new IntelligentRateLimiter();
    const enhancedRequestExecutor = new EnhancedRequestExecutorImpl(rateLimiter, requestLogger);
    const workflowOrchestrator = new WorkflowOrchestrator(enhancedRequestExecutor, requestLogger, rateLimiter);
    const workflowManager = new WorkflowManager(jsonFileManager, requestLogger);
    const workflowExecutorService = new WorkflowExecutorService(workflowOrchestrator, workflowManager, requestLogger, rateLimiter);

    // Initialize logger
    await requestLogger.initialize();

    console.log('📋 Available Workflow Templates:');
    const templates = workflowManager.getWorkflowTemplates();
    templates.forEach((template, index) => {
      console.log(`  ${index + 1}. ${template.name} (${template.category})`);
      console.log(`     Description: ${template.description || 'No description'}`);
      console.log(`     Steps: ${template.steps.length}`);
    });
    console.log();

    // Create a custom workflow
    console.log('🔧 Creating Custom Workflow...');
    const customWorkflow = {
      name: 'API Testing Workflow',
      description: 'A comprehensive workflow for testing API endpoints',
      steps: [
        {
          id: 'step1',
          name: 'Authentication',
          template: {
            method: 'POST',
            url: 'https://api.example.com/auth',
            headers: { 'Content-Type': 'application/json' },
            body: { username: 'testuser', password: 'testpass' }
          },
          dependsOn: [],
          continueOnError: false
        },
        {
          id: 'step2',
          name: 'Get User Profile',
          template: {
            method: 'GET',
            url: 'https://api.example.com/user/profile',
            headers: { 'Authorization': 'Bearer {{auth_token}}' }
          },
          dependsOn: ['step1'],
          continueOnError: true
        },
        {
          id: 'step3',
          name: 'Update User Settings',
          template: {
            method: 'PUT',
            url: 'https://api.example.com/user/settings',
            headers: { 'Authorization': 'Bearer {{auth_token}}' },
            body: { theme: 'dark', notifications: true }
          },
          dependsOn: ['step2'],
          continueOnError: true
        }
      ],
      dataExtraction: [
        {
          stepId: 'step1',
          extractFrom: 'response.body',
          path: 'token',
          variableName: 'auth_token'
        }
      ],
      errorHandling: [
        {
          stepId: 'step1',
          condition: { type: 'status', value: 401, operator: 'eq' },
          action: 'abort',
          maxRetries: 0
        },
        {
          stepId: 'step2',
          condition: { type: 'status', value: 404, operator: 'eq' },
          action: 'skip',
          maxRetries: 0
        }
      ],
      setup: [
        {
          type: 'wait',
          description: 'Wait for services to be ready',
          config: { duration: 1000 }
        }
      ],
      teardown: [
        {
          type: 'http_request',
          description: 'Cleanup test data',
          config: {
            method: 'DELETE',
            url: 'https://api.example.com/test-data',
            headers: { 'Authorization': 'Bearer {{auth_token}}' }
          },
          executeOnFailure: true
        }
      ]
    };

    const workflowDefinition = await workflowManager.createWorkflow(customWorkflow as any, {
      createdBy: 'demo-user'
    });

    console.log(`✅ Workflow created successfully: ${workflowDefinition.name} (ID: ${workflowDefinition.id})`);
    console.log(`   Version: ${workflowDefinition.version}`);
    console.log(`   Tags: ${workflowDefinition.tags.join(', ')}`);
    console.log(`   Created: ${workflowDefinition.metadata.createdAt.toLocaleString()}`);
    console.log();

    // List all workflows
    console.log('📚 All Available Workflows:');
    const allWorkflows = await workflowManager.listWorkflows();
    allWorkflows.forEach((workflow, index) => {
      console.log(`  ${index + 1}. ${workflow.name} (${workflow.id})`);
      console.log(`     Description: ${workflow.description || 'No description'}`);
      console.log(`     Steps: ${workflow.workflow.steps.length}`);
      console.log(`     Executions: ${workflow.metadata.executionCount}`);
      console.log(`     Success Rate: ${workflow.metadata.successCount > 0 ? 
        ((workflow.metadata.successCount / workflow.metadata.executionCount) * 100).toFixed(1) : 0}%`);
    });
    console.log();

    // Get workflow details
    console.log('🔍 Workflow Details:');
    const workflowDetails = await workflowManager.loadWorkflow(workflowDefinition.id);
    if (workflowDetails) {
      console.log(`   Name: ${workflowDetails.name}`);
      console.log(`   Description: ${workflowDetails.description || 'No description'}`);
      console.log(`   Version: ${workflowDetails.version}`);
      console.log(`   Tags: ${workflowDetails.tags.join(', ')}`);
      console.log(`   Steps: ${workflowDetails.workflow.steps.length}`);
      console.log(`   Setup Operations: ${workflowDetails.workflow.setup?.length || 0}`);
      console.log(`   Teardown Operations: ${workflowDetails.workflow.teardown?.length || 0}`);
      console.log(`   Data Extraction Rules: ${workflowDetails.workflow.dataExtraction.length}`);
      console.log(`   Error Handling Rules: ${workflowDetails.workflow.errorHandling.length}`);
    }
    console.log();

    // Validate workflow
    console.log('✅ Validating Workflow...');
    const validation = workflowManager.validateWorkflowDependencies(workflowDefinition.workflow);
    if (validation.isValid) {
      console.log('   ✅ Workflow validation passed');
      console.log(`   Execution Order: ${validation.executionOrder.join(' → ')}`);
      if (validation.warnings.length > 0) {
        console.log(`   Warnings: ${validation.warnings.join(', ')}`);
      }
    } else {
      console.log('   ❌ Workflow validation failed');
      console.log(`   Errors: ${validation.errors.join(', ')}`);
    }
    console.log();

    // Get execution history (empty for new workflow)
    console.log('📊 Execution History:');
    const history = await workflowManager.getExecutionHistory(workflowDefinition.id);
    if (history.length === 0) {
      console.log('   No executions yet');
    } else {
      history.forEach((execution, index) => {
        console.log(`   ${index + 1}. Execution ${execution.id}`);
        console.log(`      Status: ${execution.status}`);
        console.log(`      Start Time: ${execution.startTime.toLocaleString()}`);
        if (execution.endTime) {
          console.log(`      End Time: ${execution.endTime.toLocaleString()}`);
        }
        if (execution.result) {
          console.log(`      Success: ${execution.result.success}`);
          console.log(`      Duration: ${execution.result.durationMs}ms`);
        }
      });
    }
    console.log();

    // Demonstrate workflow execution (this would require actual HTTP endpoints)
    console.log('⚠️  Note: Workflow execution demonstration requires actual HTTP endpoints');
    console.log('   To test execution, update the URLs in the workflow to point to real APIs');
    console.log();

    // Update workflow
    console.log('✏️  Updating Workflow...');
    const updatedWorkflow = await workflowManager.updateWorkflow(workflowDefinition.id, {
      description: 'Updated: A comprehensive workflow for testing API endpoints with enhanced error handling'
    });
    if (updatedWorkflow) {
      console.log(`   ✅ Workflow updated: ${updatedWorkflow.description}`);
    }
    console.log();

    // Show final workflow list
    console.log('📚 Final Workflow List:');
    const finalWorkflows = await workflowManager.listWorkflows();
    finalWorkflows.forEach((workflow, index) => {
      console.log(`  ${index + 1}. ${workflow.name}`);
      console.log(`     Last Modified: ${workflow.metadata.lastModified.toLocaleString()}`);
      console.log(`     Modified By: ${workflow.metadata.createdBy}`);
    });
    console.log();

    console.log('🎉 Workflow management demo completed successfully!');
    console.log('\n📖 Available Workflow Tools:');
    console.log('   • create-workflow: Create new workflows from templates or custom definitions');
    console.log('   • list-workflows: List all available workflows with filtering');
    console.log('   • get-workflow: Get detailed workflow information');
    console.log('   • update-workflow: Update existing workflow definitions');
    console.log('   • delete-workflow: Delete workflows and their history');
    console.log('   • execute-workflow: Execute workflows with full lifecycle management');
    console.log('   • get-workflow-execution-history: View execution history');
    console.log('   • get-workflow-execution-summary: Get performance analytics');
    console.log('   • list-workflow-templates: Browse available templates');
    console.log('   • validate-workflow: Validate workflow definitions');

  } catch (error) {
    console.error('❌ Error during workflow demo:', error);
  }
}

// Run the demo if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstrateWorkflowCapabilities();
}

export { demonstrateWorkflowCapabilities };

