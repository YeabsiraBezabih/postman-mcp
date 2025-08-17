import { 
  EnhancedWorkflow, 
  WorkflowStep, 
  WorkflowSetupOperation, 
  WorkflowTeardownOperation,
  DataExtractionRule,
  ErrorHandlingRule,
  ErrorCondition,
  WorkflowResult,
  WorkflowExecutionOptions,
  WorkflowExecutionContext,
  ExecutionResult
} from '../types/execution.js';
import { EnhancedRequestExecutorImpl as EnhancedRequestExecutor } from './enhanced-request-executor.js';
import { RequestLogger } from '../interfaces/request-logger.js';
import { RateLimiter } from '../interfaces/rate-limiter.js';
import { RequestTemplate } from '../types/index.js';

export class WorkflowOrchestrator {
  private executor: EnhancedRequestExecutor;
  private logger: RequestLogger;
  private rateLimiter: RateLimiter;

  constructor(
    executor: EnhancedRequestExecutor,
    logger: RequestLogger,
    rateLimiter: RateLimiter
  ) {
    this.executor = executor;
    this.logger = logger;
    this.rateLimiter = rateLimiter;
  }

  /**
   * Execute a complete workflow with setup, main execution, and teardown
   * Requirements: 8.1, 8.2, 8.4, 8.3, 8.5
   */
  async executeWorkflow(
    workflow: EnhancedWorkflow,
    options: WorkflowExecutionOptions = {}
  ): Promise<WorkflowResult> {
    const context: WorkflowExecutionContext = {
      workflowId: workflow.id,
      workflow,
      stepResults: new Map(),
      extractedData: new Map(),
      workflowState: new Map(),
      startTime: Date.now(),
      currentStep: 'setup'
    };

    let setupFailed = false;
    let setupError: Error | undefined;

    try {
      // Execute setup operations
      if (options.enableSetup !== false && workflow.setup) {
        try {
          await this.executeSetupOperations(workflow.setup, context, options);
        } catch (error) {
          setupFailed = true;
          setupError = error as Error;
          if (!options.continueOnSetupFailure) {
            throw error;
          }
          console.warn(`Setup operation failed but continuing: ${error}`);
        }
      }

      // Execute main workflow steps
      const mainResult = await this.executeWorkflowSteps(workflow, context, options);
      
      // Execute teardown operations
      if (options.enableTeardown !== false && workflow.teardown) {
        await this.executeTeardownOperations(workflow.teardown, context, options, mainResult.success);
      }

      // If setup failed but we continued, and main workflow succeeded, mark overall as successful
      if (setupFailed && options.continueOnSetupFailure && mainResult.success) {
        return {
          ...mainResult,
          success: true,
          setupWarning: `Setup failed but workflow continued: ${setupError?.message}`
        };
      }

      return mainResult;
    } catch (error) {
      // Execute teardown even on failure if configured
      if (options.enableTeardown !== false && workflow.teardown && options.executeOnFailure !== false) {
        try {
          await this.executeTeardownOperations(workflow.teardown, context, options, false);
        } catch (teardownError) {
          // Log teardown failure but don't mask original error
          console.error('Teardown operation failed:', teardownError);
        }
      }

      // Return a failed WorkflowResult instead of throwing
      return {
        success: false,
        completedSteps: Array.from(context.stepResults.keys()),
        failedStep: context.currentStep,
        results: context.stepResults,
        extractedData: context.extractedData,
        error: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - context.startTime
      };
    }
  }

  /**
   * Execute setup operations before main workflow
   * Requirements: 8.3
   */
  private async executeSetupOperations(
    setup: WorkflowSetupOperation[],
    context: WorkflowExecutionContext,
    options: WorkflowExecutionOptions
  ): Promise<void> {
    for (const operation of setup) {
      try {
        await this.executeSetupOperation(operation, context);
      } catch (error) {
        if (!options.continueOnSetupFailure) {
          // Remove the "Error:" prefix from the error message
          const errorMessage = error instanceof Error ? error.message : String(error);
          throw new Error(`Setup operation failed: ${operation.description} - ${errorMessage}`);
        }
        console.warn(`Setup operation failed but continuing: ${operation.description} - ${error}`);
      }
    }
  }

  /**
   * Execute teardown operations after workflow completion
   * Requirements: 8.3
   */
  private async executeTeardownOperations(
    teardown: WorkflowTeardownOperation[],
    context: WorkflowExecutionContext,
    options: WorkflowExecutionOptions,
    workflowSuccess: boolean
  ): Promise<void> {
    for (const operation of teardown) {
      // Skip teardown operations that don't execute on failure
      if (!workflowSuccess && !operation.executeOnFailure) {
        continue;
      }

      try {
        await this.executeTeardownOperation(operation, context);
      } catch (error) {
        console.error(`Teardown operation failed: ${operation.description} - ${error}`);
        // Continue with other teardown operations
      }
    }
  }

  /**
   * Execute individual setup operation
   * Requirements: 8.3
   */
  private async executeSetupOperation(
    operation: WorkflowSetupOperation,
    context: WorkflowExecutionContext
  ): Promise<void> {
    switch (operation.type) {
      case 'http_request':
        await this.executeSetupHttpRequest(operation.config, context);
        break;
      case 'file_operation':
        await this.executeSetupFileOperation(operation.config);
        break;
      case 'data_setup':
        await this.executeSetupDataOperation(operation.config, context);
        break;
      case 'wait':
        await this.executeSetupWait(operation.config);
        break;
      default:
        throw new Error(`Unknown setup operation type: ${operation.type}`);
    }
  }

  /**
   * Execute individual teardown operation
   * Requirements: 8.3
   */
  private async executeTeardownOperation(
    operation: WorkflowTeardownOperation,
    context: WorkflowExecutionContext
  ): Promise<void> {
    switch (operation.type) {
      case 'http_request':
        await this.executeTeardownHttpRequest(operation.config, context);
        break;
      case 'file_operation':
        await this.executeTeardownFileOperation(operation.config);
        break;
      case 'data_cleanup':
        await this.executeTeardownDataOperation(operation.config, context);
        break;
      case 'wait':
        await this.executeTeardownWait(operation.config);
        break;
      default:
        throw new Error(`Unknown teardown operation type: ${operation.type}`);
    }
  }

  /**
   * Execute main workflow steps with dependency resolution and parallel execution
   * Requirements: 8.1, 8.2, 8.4
   */
  private async executeWorkflowSteps(
    workflow: EnhancedWorkflow,
    context: WorkflowExecutionContext,
    options: WorkflowExecutionOptions
  ): Promise<WorkflowResult> {
    const { steps, parallelSteps = [] } = workflow;
    const maxParallel = options.maxParallelSteps || 1;

    // Group steps by execution order
    const stepGroups = this.groupStepsByDependencies(steps, parallelSteps);
    
    for (const group of stepGroups) {
      if (group.length === 1) {
        // Sequential execution
        const step = group[0];
        await this.executeWorkflowStep(step, context, workflow);
      } else {
        // Parallel execution with concurrency limit
        await this.executeParallelSteps(group, context, workflow, maxParallel);
      }
    }

    return this.buildWorkflowResult(workflow, context);
  }

  /**
   * Group steps by dependencies and parallel execution requirements
   * Requirements: 8.1, 8.2
   */
  private groupStepsByDependencies(
    steps: WorkflowStep[],
    parallelSteps: string[][]
  ): WorkflowStep[][] {
    const stepMap = new Map(steps.map(step => [step.id, step]));
    const groups: WorkflowStep[][] = [];
    const processed = new Set<string>();

    // First, handle explicitly defined parallel groups
    for (const parallelGroup of parallelSteps) {
      const groupSteps = parallelGroup
        .map(id => stepMap.get(id))
        .filter((step): step is WorkflowStep => step !== undefined);
      
      if (groupSteps.length > 0) {
        groups.push(groupSteps);
        parallelGroup.forEach(id => processed.add(id));
      }
    }

    // Then handle remaining sequential steps
    const remainingSteps = steps.filter(step => !processed.has(step.id));
    for (const step of remainingSteps) {
      groups.push([step]);
    }

    return groups;
  }

  /**
   * Execute a single workflow step
   * Requirements: 8.1, 8.2
   */
  private async executeWorkflowStep(
    step: WorkflowStep,
    context: WorkflowExecutionContext,
    workflow: EnhancedWorkflow
  ): Promise<void> {
    context.currentStep = step.id;

    // Check dependencies
    if (step.dependsOn) {
      for (const dependency of step.dependsOn) {
        if (!context.stepResults.has(dependency)) {
          throw new Error(`Step ${step.id} depends on ${dependency} which has not been executed`);
        }
      }
    }

    // Apply data mapping from previous steps
    const mappedTemplate = this.applyDataMapping(step, context);

    // Execute the request
    const result = await this.executor.executeRequest(mappedTemplate, {
      timeout: step.timeout || workflow.timeout,
      retries: step.retries || workflow.maxRetries || 0
    });

    // Store result
    context.stepResults.set(step.id, result);

    // Extract data according to rules
    this.extractDataFromResponse(step, result, context);

    // Handle errors according to rules
    if (!result.success) {
      await this.handleStepError(step, result, context, workflow);
    }
  }

  /**
   * Execute multiple steps in parallel
   * Requirements: 8.1, 8.2
   */
  private async executeParallelSteps(
    steps: WorkflowStep[],
    context: WorkflowExecutionContext,
    workflow: EnhancedWorkflow,
    maxConcurrency: number
  ): Promise<void> {
    const chunks = this.chunkArray(steps, maxConcurrency);
    
    for (const chunk of chunks) {
      const promises = chunk.map(step => 
        this.executeWorkflowStep(step, context, workflow)
      );
      
      await Promise.all(promises);
    }
  }

  /**
   * Apply data mapping from previous steps to current step template
   * Requirements: 8.2
   */
  private applyDataMapping(
    step: WorkflowStep,
    context: WorkflowExecutionContext
  ): RequestTemplate {
    let template = { ...step.template };
    
    // First, substitute template variables
    template = this.substituteTemplateVariables(template, context.extractedData);
    
    // Then apply data mapping
    if (step.dataMapping && step.dataMapping.length > 0) {
      for (const mapping of step.dataMapping) {
        const value = context.extractedData.get(mapping.from);
        if (value !== undefined) {
          this.setNestedValue(template, mapping.to, value, mapping.transform);
        }
      }
    }

    return template;
  }

  /**
   * Extract data from response according to extraction rules
   * Requirements: 8.2
   */
  private extractDataFromResponse(
    step: WorkflowStep,
    result: ExecutionResult,
    context: WorkflowExecutionContext
  ): void {
    // Find extraction rules for this step
    const extractionRules = this.findExtractionRulesForStep(step.id, context);
    
    for (const rule of extractionRules) {
      let extractedValue: unknown;

      switch (rule.extractFrom) {
        case 'response.body':
          extractedValue = this.extractValueFromPath(result.body, rule.path);
          break;
        case 'response.headers':
          extractedValue = this.extractValueFromPath(result.headers, rule.path);
          break;
        case 'response.status':
          extractedValue = result.status;
          break;
      }

      if (extractedValue !== undefined) {
        context.extractedData.set(rule.variableName, extractedValue);
      }
    }
  }

  /**
   * Handle step execution errors according to error handling rules
   * Requirements: 8.3, 8.5
   */
  private async handleStepError(
    step: WorkflowStep,
    result: ExecutionResult,
    context: WorkflowExecutionContext,
    workflow: EnhancedWorkflow
  ): Promise<void> {
    const errorRules = this.findErrorHandlingRulesForStep(step.id, context);
    
    for (const rule of errorRules) {
      if (this.matchesErrorCondition(result, rule.condition)) {
        switch (rule.action) {
          case 'retry':
            if (step.retries && step.retries > 0) {
              await this.retryStep(step, context, workflow, rule);
              return; // Successfully retried, don't throw error
            }
            break;
          case 'skip':
            console.warn(`Skipping step ${step.id} due to error condition`);
            // Mark step as skipped but successful
            context.stepResults.set(step.id, {
              ...result,
              success: true,
              skipped: true
            });
            return;
          case 'abort':
            throw new Error(`Workflow aborted at step ${step.id}: ${result.error}`);
          case 'continue':
            if (step.continueOnError) {
              console.warn(`Continuing workflow despite error in step ${step.id}`);
              // Mark step as successful even though it had an error
              context.stepResults.set(step.id, {
                ...result,
                success: true,
                continuedOnError: true
              });
              return;
            }
            break;
        }
      }
    }

    // If no error handling rule matched or action was 'continue', throw error
    if (!step.continueOnError) {
      throw new Error(`Step ${step.id} failed: ${result.error}`);
    }
  }

  /**
   * Retry a failed step with backoff
   * Requirements: 8.3, 8.5
   */
  private async retryStep(
    step: WorkflowStep,
    context: WorkflowExecutionContext,
    workflow: EnhancedWorkflow,
    errorRule: ErrorHandlingRule
  ): Promise<void> {
    const maxRetries = errorRule.maxRetries || step.retries || 3;
    const retryDelay = errorRule.retryDelay || 1000;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
        
        const mappedTemplate = this.applyDataMapping(step, context);
        const result = await this.executor.executeRequest(mappedTemplate, {
          timeout: step.timeout || workflow.timeout,
          retries: 0 // Don't retry within the executor
        });

        if (result.success) {
          context.stepResults.set(step.id, result);
          this.extractDataFromResponse(step, result, context);
          return;
        }
      } catch (error) {
        console.warn(`Retry attempt ${attempt} for step ${step.id} failed: ${error}`);
      }
    }

    throw new Error(`Step ${step.id} failed after ${maxRetries} retry attempts`);
  }

  /**
   * Build final workflow result
   * Requirements: 8.1, 8.2, 8.4
   */
  private buildWorkflowResult(
    workflow: EnhancedWorkflow,
    context: WorkflowExecutionContext
  ): WorkflowResult {
    const durationMs = Date.now() - context.startTime;
    const completedSteps = Array.from(context.stepResults.keys());
    
    // Check if any main workflow steps failed (exclude setup/teardown results)
    let success = true;
    let failedStep: string | undefined;
    
    for (const [stepId, result] of context.stepResults) {
      // Only consider main workflow steps, not setup/teardown operations
      if (!stepId.startsWith('setup_') && !stepId.startsWith('teardown_') && !result.success) {
        success = false;
        failedStep = stepId;
        break;
      }
    }

    return {
      success,
      completedSteps,
      failedStep,
      results: context.stepResults,
      extractedData: context.extractedData,
      durationMs
    };
  }

  // Helper methods for setup/teardown operations
  private async executeSetupHttpRequest(config: Record<string, unknown>, context: WorkflowExecutionContext): Promise<void> {
    // Implementation for HTTP request setup operations
    const template = config.template as RequestTemplate;
    const result = await this.executor.executeRequest(template, {
      timeout: context.workflow.timeout,
      retries: 0 // Setup operations typically don't retry
    });
    context.stepResults.set(`setup_${Date.now()}`, result);
    
    // If setup fails, throw error to trigger error handling
    if (!result.success) {
      throw new Error(`${result.error}`);
    }
  }

  private async executeSetupFileOperation(_config: Record<string, unknown>): Promise<void> {
    // Implementation for file operation setup
    console.log('Executing file operation setup:', _config);
  }

  private async executeSetupDataOperation(config: Record<string, unknown>, context: WorkflowExecutionContext): Promise<void> {
    // Implementation for data setup operations
    const { key, value } = config;
    if (typeof key === 'string') {
      context.workflowState.set(key, value);
    }
  }

  private async executeSetupWait(config: Record<string, unknown>): Promise<void> {
    const delay = (config.delay as number) || 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  private async executeTeardownHttpRequest(config: Record<string, unknown>, context: WorkflowExecutionContext): Promise<void> {
    // Implementation for HTTP request teardown operations
    const template = config.template as RequestTemplate;
    const result = await this.executor.executeRequest(template, {
      timeout: context.workflow.timeout,
      retries: 0 // Teardown operations typically don't retry
    });
    context.stepResults.set(`teardown_${Date.now()}`, result);
  }

  private async executeTeardownFileOperation(_config: Record<string, unknown>): Promise<void> {
    // Implementation for file operation teardown
    console.log('Executing file operation teardown:', _config);
  }

  private async executeTeardownDataOperation(config: Record<string, unknown>, context: WorkflowExecutionContext): Promise<void> {
    // Implementation for data cleanup operations
    const { key } = config;
    if (typeof key === 'string') {
      context.workflowState.delete(key);
    }
  }

  private async executeTeardownWait(config: Record<string, unknown>): Promise<void> {
    const delay = (config.delay as number) || 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  // Utility methods
  private findExtractionRulesForStep(stepId: string, context: WorkflowExecutionContext): DataExtractionRule[] {
    // Get extraction rules from the workflow context
    const workflow = context.workflow;
    if (workflow && workflow.dataExtraction) {
      return workflow.dataExtraction.filter((rule: DataExtractionRule) => rule.stepId === stepId);
    }
    return [];
  }

  private findErrorHandlingRulesForStep(stepId: string, context: WorkflowExecutionContext): ErrorHandlingRule[] {
    // Get error handling rules from the workflow context
    const workflow = context.workflow;
    if (workflow && workflow.errorHandling) {
      return workflow.errorHandling.filter((rule: ErrorHandlingRule) => rule.stepId === stepId);
    }
    return [];
  }

  private matchesErrorCondition(result: ExecutionResult, condition: ErrorCondition): boolean {
    switch (condition.type) {
      case 'status':
        if (condition.operator === 'eq') return result.status === condition.value;
        if (condition.operator === 'ne') return result.status !== condition.value;
        if (condition.operator === 'gt') return result.status > (condition.value as number);
        if (condition.operator === 'lt') return result.status < (condition.value as number);
        return result.status === condition.value;
      case 'timeout':
        return result.durationMs > (condition.value as number);
      case 'network':
        return result.error?.includes('network') || false;
      case 'validation':
        return result.error?.includes('validation') || false;
      default:
        return false;
    }
  }

  private extractValueFromPath(obj: unknown, path: string): unknown {
    if (!obj || typeof obj !== 'object') return undefined;
    
    const keys = path.split('.');
    let current: any = obj;
    
    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        return undefined;
      }
    }
    
    return current;
  }

  private setNestedValue(obj: any, path: string, value: unknown, transform?: string): void {
    const keys = path.split('.');
    let current = obj;
    
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object') {
        current[key] = {};
      }
      current = current[key];
    }
    
    const lastKey = keys[keys.length - 1];
    let finalValue = value;
    
    if (transform) {
      switch (transform) {
        case 'string':
          finalValue = String(value);
          break;
        case 'number':
          finalValue = Number(value);
          break;
        case 'boolean':
          finalValue = Boolean(value);
          break;
        case 'json':
          finalValue = typeof value === 'string' ? JSON.parse(value) : value;
          break;
      }
    }
    
    current[lastKey] = finalValue;
  }

  /**
   * Substitute template variables in the template
   * Requirements: 8.2
   */
  private substituteTemplateVariables(template: any, variables: Map<string, unknown>): any {
    if (typeof template === 'string') {
      return this.substituteVariablesInString(template, variables);
    } else if (Array.isArray(template)) {
      return template.map(item => this.substituteTemplateVariables(item, variables));
    } else if (template && typeof template === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(template)) {
        result[key] = this.substituteTemplateVariables(value, variables);
      }
      return result;
    }
    return template;
  }

  private substituteVariablesInString(str: string, variables: Map<string, unknown>): string {
    return str.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
      const value = variables.get(varName);
      return value !== undefined ? String(value) : match;
    });
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}


