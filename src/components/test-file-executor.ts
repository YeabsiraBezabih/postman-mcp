// Test File Loading and Execution System

import { JSONFileManager } from '../interfaces/file-manager.js';
import { EnhancedRequestExecutor } from '../interfaces/request-executor.js';
import { RequestTemplate } from '../types/index.js';
import { TestConfiguration, TestScenario } from '../types/testing.js';
import { ExecutionOptions, ExecutionResult } from '../types/execution.js';

export interface TestFileExecutor {
  /**
   * Load test configuration from file and validate it
   */
  loadTestConfiguration(filePath: string): Promise<TestConfiguration>;

  /**
   * Convert test configuration to executable request templates
   */
  convertToRequestTemplates(config: TestConfiguration): RequestTemplate[];

  /**
   * Execute a single test scenario
   */
  executeTestScenario(
    config: TestConfiguration, 
    scenarioId: string, 
    options?: ExecutionOptions
  ): Promise<TestScenarioResult>;

  /**
   * Execute all scenarios in a test configuration
   */
  executeAllScenarios(
    config: TestConfiguration, 
    options?: ExecutionOptions
  ): Promise<TestExecutionResult>;

  /**
   * Execute test configuration from file path
   */
  executeTestFile(
    filePath: string, 
    scenarioIds?: string[], 
    options?: ExecutionOptions
  ): Promise<TestExecutionResult>;

  /**
   * Execute multiple test files in parallel
   */
  executeMultipleTestFiles(
    filePaths: string[], 
    concurrency?: number, 
    options?: ExecutionOptions
  ): Promise<MultiTestExecutionResult>;

  /**
   * Validate test scenario data against request template
   */
  validateScenarioData(scenario: TestScenario, template: RequestTemplate): ValidationResult;

  /**
   * Update test configuration with execution results
   */
  updateTestMetadata(
    filePath: string, 
    scenarioId: string, 
    result: ExecutionResult
  ): Promise<void>;
}

export interface TestScenarioResult {
  scenarioId: string;
  scenarioName: string;
  success: boolean;
  executionResult: ExecutionResult;
  validationErrors: string[];
  expectedStatus: number;
  actualStatus: number;
  responseMatches: boolean;
  durationMs: number;
  error?: string;
}

export interface TestExecutionResult {
  configId: string;
  configName: string;
  filePath: string;
  totalScenarios: number;
  executedScenarios: number;
  successfulScenarios: number;
  failedScenarios: number;
  skippedScenarios: number;
  scenarioResults: TestScenarioResult[];
  overallSuccess: boolean;
  totalDurationMs: number;
  error?: string;
}

export interface MultiTestExecutionResult {
  totalFiles: number;
  executedFiles: number;
  successfulFiles: number;
  failedFiles: number;
  fileResults: TestExecutionResult[];
  overallSuccess: boolean;
  totalDurationMs: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export class TestFileExecutorImpl implements TestFileExecutor {
  constructor(
    private fileManager: JSONFileManager,
    private requestExecutor: EnhancedRequestExecutor
  ) {}

  /**
   * Load test configuration from file and validate it
   */
  async loadTestConfiguration(filePath: string): Promise<TestConfiguration> {
    try {
      const config = await this.fileManager.loadTestFile(filePath);
      
      // Additional validation for execution
      this.validateTestConfigurationForExecution(config);
      
      return config;
    } catch (error) {
      throw new Error(`Failed to load test configuration from ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Convert test configuration to executable request templates
   */
  convertToRequestTemplates(config: TestConfiguration): RequestTemplate[] {
    const templates: RequestTemplate[] = [];
    
    for (const scenario of config.scenarios) {
      if (!scenario.enabled) {
        continue;
      }

      // Create a template for each scenario
      const template: RequestTemplate = {
        ...config.template,
        id: `${config.id}-${scenario.id}`,
        name: `${config.name} - ${scenario.name}`,
        body: this.mergeScenarioData(config.template.body, scenario.data)
      };

      templates.push(template);
    }

    return templates;
  }

  /**
   * Execute a single test scenario
   */
  async executeTestScenario(
    config: TestConfiguration, 
    scenarioId: string, 
    options?: ExecutionOptions
  ): Promise<TestScenarioResult> {
    const scenario = config.scenarios.find(s => s.id === scenarioId);
    if (!scenario) {
      throw new Error(`Scenario with ID ${scenarioId} not found in configuration ${config.id}`);
    }

    if (!scenario.enabled) {
      throw new Error(`Scenario ${scenarioId} is disabled`);
    }

    const startTime = Date.now();

    try {
      // Validate scenario data
      const validationResult = this.validateScenarioData(scenario, config.template);
      if (!validationResult.valid) {
        return {
          scenarioId: scenario.id,
          scenarioName: scenario.name,
          success: false,
          executionResult: this.createFailedExecutionResult('Validation failed'),
          validationErrors: validationResult.errors,
          expectedStatus: scenario.expectedStatus,
          actualStatus: 0,
          responseMatches: false,
          durationMs: Date.now() - startTime,
          error: `Validation errors: ${validationResult.errors.join(', ')}`
        };
      }

      // Create request template for this scenario
      const template: RequestTemplate = {
        ...config.template,
        id: `${config.id}-${scenario.id}`,
        name: `${config.name} - ${scenario.name}`,
        body: this.mergeScenarioData(config.template.body, scenario.data)
      };

      // Execute the request
      const executionResult = await this.requestExecutor.executeRequest(template, options);

      // Check if response matches expectations
      const responseMatches = this.checkResponseMatch(executionResult, scenario);
      const statusMatches = executionResult.status === scenario.expectedStatus;

      return {
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        success: executionResult.success && statusMatches && responseMatches,
        executionResult,
        validationErrors: [],
        expectedStatus: scenario.expectedStatus,
        actualStatus: executionResult.status,
        responseMatches,
        durationMs: Date.now() - startTime,
        error: executionResult.error
      };

    } catch (error) {
      return {
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        success: false,
        executionResult: this.createFailedExecutionResult(error instanceof Error ? error.message : 'Unknown error'),
        validationErrors: [],
        expectedStatus: scenario.expectedStatus,
        actualStatus: 0,
        responseMatches: false,
        durationMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Execute all scenarios in a test configuration
   */
  async executeAllScenarios(
    config: TestConfiguration, 
    options?: ExecutionOptions
  ): Promise<TestExecutionResult> {
    const startTime = Date.now();
    const scenarioResults: TestScenarioResult[] = [];
    
    const enabledScenarios = config.scenarios.filter(s => s.enabled);
    let executedCount = 0;
    let successfulCount = 0;
    let failedCount = 0;
    const skippedCount = config.scenarios.length - enabledScenarios.length;

    for (const scenario of enabledScenarios) {
      try {
        const result = await this.executeTestScenario(config, scenario.id, options);
        scenarioResults.push(result);
        executedCount++;
        
        if (result.success) {
          successfulCount++;
        } else {
          failedCount++;
        }
      } catch (error) {
        const failedResult: TestScenarioResult = {
          scenarioId: scenario.id,
          scenarioName: scenario.name,
          success: false,
          executionResult: this.createFailedExecutionResult(error instanceof Error ? error.message : 'Unknown error'),
          validationErrors: [],
          expectedStatus: scenario.expectedStatus,
          actualStatus: 0,
          responseMatches: false,
          durationMs: 0,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
        
        scenarioResults.push(failedResult);
        executedCount++;
        failedCount++;
      }
    }

    return {
      configId: config.id,
      configName: config.name,
      filePath: '', // Will be set by caller
      totalScenarios: config.scenarios.length,
      executedScenarios: executedCount,
      successfulScenarios: successfulCount,
      failedScenarios: failedCount,
      skippedScenarios: skippedCount,
      scenarioResults,
      overallSuccess: failedCount === 0 && executedCount > 0,
      totalDurationMs: Date.now() - startTime
    };
  }

  /**
   * Execute test configuration from file path
   */
  async executeTestFile(
    filePath: string, 
    scenarioIds?: string[], 
    options?: ExecutionOptions
  ): Promise<TestExecutionResult> {
    try {
      const config = await this.loadTestConfiguration(filePath);
      
      // Filter scenarios if specific IDs are provided
      if (scenarioIds && scenarioIds.length > 0) {
        config.scenarios = config.scenarios.filter(s => scenarioIds.includes(s.id));
      }

      const result = await this.executeAllScenarios(config, options);
      result.filePath = filePath;

      // Update test metadata
      await this.updateTestFileMetadata(filePath, result);

      return result;
    } catch (error) {
      return {
        configId: 'unknown',
        configName: 'unknown',
        filePath,
        totalScenarios: 0,
        executedScenarios: 0,
        successfulScenarios: 0,
        failedScenarios: 0,
        skippedScenarios: 0,
        scenarioResults: [],
        overallSuccess: false,
        totalDurationMs: 0,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Execute multiple test files in parallel
   */
  async executeMultipleTestFiles(
    filePaths: string[], 
    concurrency: number = 3, 
    options?: ExecutionOptions
  ): Promise<MultiTestExecutionResult> {
    const startTime = Date.now();
    const fileResults: TestExecutionResult[] = [];
    
    // Execute files in batches to respect concurrency limit
    const batches = this.createBatches(filePaths, concurrency);
    
    for (const batch of batches) {
      const batchPromises = batch.map(filePath => this.executeTestFile(filePath, undefined, options));
      const batchResults = await Promise.all(batchPromises);
      fileResults.push(...batchResults);
    }

    const successfulFiles = fileResults.filter(r => r.overallSuccess).length;
    const failedFiles = fileResults.filter(r => !r.overallSuccess).length;

    return {
      totalFiles: filePaths.length,
      executedFiles: fileResults.length,
      successfulFiles,
      failedFiles,
      fileResults,
      overallSuccess: failedFiles === 0 && fileResults.length > 0,
      totalDurationMs: Date.now() - startTime
    };
  }

  /**
   * Validate test scenario data against request template
   */
  validateScenarioData(scenario: TestScenario, template: RequestTemplate): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if scenario has required data
    if (!scenario.data && template.body) {
      warnings.push('Scenario has no data but template expects a request body');
    }

    // Check if expected status is valid
    if (scenario.expectedStatus < 100 || scenario.expectedStatus > 599) {
      errors.push(`Invalid expected status code: ${scenario.expectedStatus}`);
    }

    // Validate scenario data structure if template has body schema
    if (scenario.data && template.body) {
      try {
        // Basic type checking
        if (typeof scenario.data !== typeof template.body) {
          warnings.push(`Scenario data type (${typeof scenario.data}) differs from template body type (${typeof template.body})`);
        }
      } catch (error) {
        warnings.push('Could not validate scenario data structure');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Update test configuration with execution results
   */
  async updateTestMetadata(
    filePath: string, 
    scenarioId: string, 
    result: ExecutionResult
  ): Promise<void> {
    try {
      const config = await this.fileManager.loadTestFile(filePath);
      
      // Initialize metadata if it doesn't exist
      if (!config.metadata) {
        config.metadata = {
          createdAt: new Date(),
          lastUsed: new Date(),
          useCount: 0,
          successRate: 0,
          averageResponseTime: 0
        };
      }
      
      // Update overall metadata
      config.metadata.lastUsed = new Date();
      config.metadata.useCount++;
      
      if (result.success) {
        config.metadata.lastSuccessfulRun = new Date();
        // Update success rate (simple moving average)
        const totalRuns = config.metadata.useCount;
        const currentSuccessRate = config.metadata.successRate;
        config.metadata.successRate = ((currentSuccessRate * (totalRuns - 1)) + 1) / totalRuns;
      } else {
        config.metadata.lastFailedRun = new Date();
        // Update success rate
        const totalRuns = config.metadata.useCount;
        const currentSuccessRate = config.metadata.successRate;
        config.metadata.successRate = (currentSuccessRate * (totalRuns - 1)) / totalRuns;
      }

      // Update average response time
      const currentAvgTime = config.metadata.averageResponseTime;
      const totalRuns = config.metadata.useCount;
      config.metadata.averageResponseTime = ((currentAvgTime * (totalRuns - 1)) + result.durationMs) / totalRuns;

      await this.fileManager.updateTestFile(filePath, { metadata: config.metadata });
    } catch (error) {
      // Log error but don't fail the execution
      console.warn(`Failed to update test metadata for ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Private helper methods

  private validateTestConfigurationForExecution(config: TestConfiguration): void {
    if (!config.template) {
      throw new Error('Test configuration missing request template');
    }

    if (!config.scenarios || config.scenarios.length === 0) {
      throw new Error('Test configuration has no scenarios');
    }

    const enabledScenarios = config.scenarios.filter(s => s.enabled);
    if (enabledScenarios.length === 0) {
      throw new Error('Test configuration has no enabled scenarios');
    }

    // Validate each scenario
    for (const scenario of config.scenarios) {
      if (!scenario.id || !scenario.name) {
        throw new Error(`Invalid scenario: missing id or name`);
      }
    }
  }

  private mergeScenarioData(templateBody: unknown, scenarioData: unknown): unknown {
    if (!templateBody && !scenarioData) {
      return undefined;
    }

    if (!templateBody) {
      return scenarioData;
    }

    if (!scenarioData) {
      return templateBody;
    }

    // If both are objects, merge them
    if (typeof templateBody === 'object' && typeof scenarioData === 'object' && 
        templateBody !== null && scenarioData !== null) {
      return { ...templateBody as Record<string, unknown>, ...scenarioData as Record<string, unknown> };
    }

    // Otherwise, scenario data takes precedence
    return scenarioData;
  }

  private checkResponseMatch(result: ExecutionResult, scenario: TestScenario): boolean {
    if (!scenario.expectedResponse) {
      return true; // No expected response to match
    }

    try {
      // Simple deep equality check
      return JSON.stringify(result.body) === JSON.stringify(scenario.expectedResponse);
    } catch (error) {
      return false;
    }
  }

  private createFailedExecutionResult(error: string): ExecutionResult {
    return {
      success: false,
      status: 0,
      headers: {},
      body: null,
      durationMs: 0,
      error,
      requestId: `failed-${Date.now()}`
    };
  }

  private async updateTestFileMetadata(filePath: string, result: TestExecutionResult): Promise<void> {
    try {
      const config = await this.fileManager.loadTestFile(filePath);
      
      config.metadata.lastUsed = new Date();
      config.metadata.useCount++;
      
      if (result.overallSuccess) {
        config.metadata.lastSuccessfulRun = new Date();
      } else {
        config.metadata.lastFailedRun = new Date();
      }

      // Update success rate based on overall result
      const totalRuns = config.metadata.useCount;
      const currentSuccessRate = config.metadata.successRate;
      const successIncrement = result.overallSuccess ? 1 : 0;
      config.metadata.successRate = ((currentSuccessRate * (totalRuns - 1)) + successIncrement) / totalRuns;

      // Update average response time
      const currentAvgTime = config.metadata.averageResponseTime;
      config.metadata.averageResponseTime = ((currentAvgTime * (totalRuns - 1)) + result.totalDurationMs) / totalRuns;

      await this.fileManager.updateTestFile(filePath, { metadata: config.metadata });
    } catch (error) {
      console.warn(`Failed to update test file metadata for ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }
}