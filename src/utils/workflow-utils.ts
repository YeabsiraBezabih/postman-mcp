// Workflow utility functions for the enhanced MCP Postman server

/**
 * Validate workflow definition structure
 */
export function validateWorkflowDefinition(workflow: {
  id: string;
  name: string;
  steps: Array<{
    id: string;
    name: string;
    type: string;
    config: Record<string, unknown>;
  }>;
}): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Check required fields
  if (!workflow.id || typeof workflow.id !== 'string') {
    errors.push('Workflow ID is required and must be a string');
  }
  
  if (!workflow.name || typeof workflow.name !== 'string') {
    errors.push('Workflow name is required and must be a string');
  }
  
  if (!Array.isArray(workflow.steps) || workflow.steps.length === 0) {
    errors.push('Workflow must have at least one step');
  }
  
  // Validate steps
  const stepIds = new Set<string>();
  for (let i = 0; i < workflow.steps.length; i++) {
    const step = workflow.steps[i];
    
    if (!step.id || typeof step.id !== 'string') {
      errors.push(`Step ${i + 1}: Step ID is required and must be a string`);
    } else if (stepIds.has(step.id)) {
      errors.push(`Step ${i + 1}: Duplicate step ID: ${step.id}`);
    } else {
      stepIds.add(step.id);
    }
    
    if (!step.name || typeof step.name !== 'string') {
      errors.push(`Step ${i + 1}: Step name is required and must be a string`);
    }
    
    if (!step.type || typeof step.type !== 'string') {
      errors.push(`Step ${i + 1}: Step type is required and must be a string`);
    }
    
    if (!step.config || typeof step.config !== 'object') {
      errors.push(`Step ${i + 1}: Step configuration is required and must be an object`);
    }
  }
  
  // Check for circular dependencies
  const hasCircularDependencies = checkCircularDependencies(workflow.steps);
  if (hasCircularDependencies) {
    errors.push('Workflow contains circular dependencies');
  }
  
  // Check for orphaned steps
  const orphanedSteps = findOrphanedSteps(workflow.steps);
  if (orphanedSteps.length > 0) {
    warnings.push(`Found ${orphanedSteps.length} orphaned steps: ${orphanedSteps.join(', ')}`);
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Check for circular dependencies in workflow steps
 */
function checkCircularDependencies(steps: Array<{
  id: string;
  config: Record<string, unknown>;
}>): boolean {
  const visited = new Set<string>();
  const recursionStack = new Set<string>();
  
  function hasCycle(stepId: string): boolean {
    if (recursionStack.has(stepId)) {
      return true; // Circular dependency detected
    }
    
    if (visited.has(stepId)) {
      return false; // Already processed
    }
    
    visited.add(stepId);
    recursionStack.add(stepId);
    
    const step = steps.find(s => s.id === stepId);
    if (step && step.config.dependencies) {
      const dependencies = step.config.dependencies as string[];
      for (const depId of dependencies) {
        if (hasCycle(depId)) {
          return true;
        }
      }
    }
    
    recursionStack.delete(stepId);
    return false;
  }
  
  for (const step of steps) {
    if (!visited.has(step.id) && hasCycle(step.id)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Find orphaned steps (steps with no dependencies and no dependents)
 */
function findOrphanedSteps(steps: Array<{
  id: string;
  config: Record<string, unknown>;
}>): string[] {
  const stepIds = new Set(steps.map(s => s.id));
  const dependencies = new Set<string>();
  const dependents = new Set<string>();
  
  // Build dependency and dependent maps
  for (const step of steps) {
    if (step.config.dependencies) {
      const deps = step.config.dependencies as string[];
      for (const depId of deps) {
        dependencies.add(depId);
        dependents.add(step.id);
      }
    }
  }
  
  // Find orphaned steps
  const orphaned: string[] = [];
  for (const stepId of stepIds) {
    if (!dependencies.has(stepId) && !dependents.has(stepId)) {
      orphaned.push(stepId);
    }
  }
  
  return orphaned;
}

/**
 * Calculate workflow execution order based on dependencies
 */
export function calculateExecutionOrder(steps: Array<{
  id: string;
  config: Record<string, unknown>;
}>): string[] {
  const executionOrder: string[] = [];
  const visited = new Set<string>();
  const stepMap = new Map(steps.map(s => [s.id, s]));
  
  function visitStep(stepId: string): void {
    if (visited.has(stepId)) {
      return;
    }
    
    const step = stepMap.get(stepId);
    if (!step) {
      return;
    }
    
    // Visit dependencies first
    if (step.config.dependencies) {
      const deps = step.config.dependencies as string[];
      for (const depId of deps) {
        visitStep(depId);
      }
    }
    
    visited.add(stepId);
    executionOrder.push(stepId);
  }
  
  // Visit all steps
  for (const step of steps) {
    visitStep(step.id);
  }
  
  return executionOrder;
}

/**
 * Calculate workflow execution time estimate
 */
export function estimateExecutionTime(steps: Array<{
  id: string;
  type: string;
  config: Record<string, unknown>;
}>): {
  totalTime: number;
  parallelTime: number;
  breakdown: Record<string, number>;
} {
  const executionOrder = calculateExecutionOrder(steps);
  const stepTimes = new Map<string, number>();
  
  // Estimate time for each step based on type
  for (const step of steps) {
    let estimatedTime = 1000; // Default 1 second
    
    switch (step.type) {
      case 'http_request':
        estimatedTime = 2000; // 2 seconds for HTTP requests
        break;
      case 'data_processing':
        estimatedTime = 500; // 500ms for data processing
        break;
      case 'file_operation':
        estimatedTime = 1500; // 1.5 seconds for file operations
        break;
      case 'validation':
        estimatedTime = 300; // 300ms for validation
        break;
      case 'wait':
        estimatedTime = (step.config.duration as number) || 1000;
        break;
    }
    
    stepTimes.set(step.id, estimatedTime);
  }
  
  // Calculate sequential execution time
  let totalTime = 0;
  for (const stepId of executionOrder) {
    totalTime += stepTimes.get(stepId) || 0;
  }
  
  // Calculate parallel execution time (simplified)
  const parallelGroups = groupParallelSteps(steps);
  let parallelTime = 0;
  
  for (const group of parallelGroups) {
    const groupTime = Math.max(...group.map(stepId => stepTimes.get(stepId) || 0));
    parallelTime += groupTime;
  }
  
  // Build breakdown
  const breakdown: Record<string, number> = {};
  for (const step of steps) {
    breakdown[step.id] = stepTimes.get(step.id) || 0;
  }
  
  return {
    totalTime,
    parallelTime,
    breakdown
  };
}

/**
 * Group steps that can be executed in parallel
 */
function groupParallelSteps(steps: Array<{
  id: string;
  config: Record<string, unknown>;
}>): string[][] {
  const executionOrder = calculateExecutionOrder(steps);
  const groups: string[][] = [];
  const currentGroup: string[] = [];
  
  for (const stepId of executionOrder) {
    const step = steps.find(s => s.id === stepId);
    if (!step) continue;
    
    // Check if this step can be added to current group
    const canAddToCurrentGroup = currentGroup.every(existingStepId => {
      const existingStep = steps.find(s => s.id === existingStepId);
      if (!existingStep) return true;
      
      // Check if there are dependencies between steps
      const existingDeps = existingStep.config.dependencies as string[] || [];
      const currentDeps = step.config.dependencies as string[] || [];
      
      return !existingDeps.includes(stepId) && !currentDeps.includes(existingStepId);
    });
    
    if (canAddToCurrentGroup) {
      currentGroup.push(stepId);
    } else {
      if (currentGroup.length > 0) {
        groups.push([...currentGroup]);
        currentGroup.length = 0;
      }
      currentGroup.push(stepId);
    }
  }
  
  if (currentGroup.length > 0) {
    groups.push([...currentGroup]);
  }
  
  return groups;
}

/**
 * Validate workflow variables
 */
export function validateWorkflowVariables(
  variables: Record<string, unknown>,
  requiredVariables: string[]
): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Check required variables
  for (const requiredVar of requiredVariables) {
    if (!(requiredVar in variables)) {
      errors.push(`Required variable '${requiredVar}' is missing`);
    } else if (variables[requiredVar] === undefined || variables[requiredVar] === null) {
      errors.push(`Required variable '${requiredVar}' has no value`);
    }
  }
  
  // Check for unused variables by analyzing workflow templates
  const usedVariables = new Set<string>();
  
  // Check variable types and values
  for (const [varName, varValue] of Object.entries(variables)) {
    if (typeof varValue === 'string' && varValue.length === 0) {
      warnings.push(`Variable '${varName}' is an empty string`);
    }
    
    if (varValue === null) {
      warnings.push(`Variable '${varName}' is null`);
    }
    
    // Check for potentially problematic values
    if (typeof varValue === 'string' && varValue.includes('{{') && varValue.includes('}}')) {
      warnings.push(`Variable '${varName}' contains unresolved template references`);
    }
    
    if (typeof varValue === 'string' && varValue.length > 1000) {
      warnings.push(`Variable '${varName}' is very long (${varValue.length} characters)`);
    }
  }
  
  // Check for unused variables (this would be populated by workflow analysis)
  const unusedVars = Object.keys(variables).filter(varName => !usedVariables.has(varName));
  if (unusedVars.length > 0) {
    warnings.push(`Potentially unused variables: ${unusedVars.join(', ')}`);
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Resolve workflow variable references
 */
export function resolveVariableReferences(
  template: string,
  variables: Record<string, unknown>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
    if (varName in variables) {
      return String(variables[varName]);
    }
    return match; // Keep original if variable not found
  });
}

/**
 * Extract variable references from template
 */
export function extractVariableReferences(template: string): string[] {
  const matches = template.match(/\{\{(\w+)\}\}/g) || [];
  return matches.map(match => match.slice(2, -2)); // Remove {{ }}
}

/**
 * Check if workflow step is ready for execution
 */
export function isStepReady(
  stepId: string,
  steps: Array<{
    id: string;
    config: Record<string, unknown>;
  }>,
  completedSteps: Set<string>
): boolean {
  const step = steps.find(s => s.id === stepId);
  if (!step) return false;
  
  const dependencies = step.config.dependencies as string[] || [];
  
  // Check if all dependencies are completed
  return dependencies.every(depId => completedSteps.has(depId));
}

/**
 * Get workflow execution statistics
 */
export function getWorkflowExecutionStats(
  steps: Array<{
    id: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    startTime?: number;
    endTime?: number;
    duration?: number;
  }>
): {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  skipped: number;
  averageDuration: number;
  totalDuration: number;
} {
  const stats = {
    total: steps.length,
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
    skipped: 0,
    averageDuration: 0,
    totalDuration: 0
  };
  
  let totalDuration = 0;
  let completedCount = 0;
  
  for (const step of steps) {
    switch (step.status) {
      case 'pending':
        stats.pending++;
        break;
      case 'running':
        stats.running++;
        break;
      case 'completed':
        stats.completed++;
        if (step.duration) {
          totalDuration += step.duration;
          completedCount++;
        }
        break;
      case 'failed':
        stats.failed++;
        break;
      case 'skipped':
        stats.skipped++;
        break;
    }
  }
  
  stats.totalDuration = totalDuration;
  stats.averageDuration = completedCount > 0 ? totalDuration / completedCount : 0;
  
  return stats;
}

/**
 * Generate workflow execution report
 */
export function generateExecutionReport(
  workflowId: string,
  steps: Array<{
    id: string;
    name: string;
    status: string;
    startTime?: number;
    endTime?: number;
    duration?: number;
    error?: string;
  }>,
  variables: Record<string, unknown>
): {
  workflowId: string;
  timestamp: string;
  summary: {
    totalSteps: number;
    successfulSteps: number;
    failedSteps: number;
    totalDuration: number;
    averageStepDuration: number;
  };
  steps: Array<{
    id: string;
    name: string;
    status: string;
    duration: number;
    error?: string;
  }>;
  variables: Record<string, unknown>;
} {
  // Convert steps to the expected format for getWorkflowExecutionStats
  const convertedSteps = steps.map(step => ({
    id: step.id,
    status: step.status as 'pending' | 'running' | 'completed' | 'failed' | 'skipped',
    startTime: step.startTime,
    endTime: step.endTime,
    duration: step.duration
  }));
  
  const stats = getWorkflowExecutionStats(convertedSteps);
  
  return {
    workflowId,
    timestamp: new Date().toISOString(),
    summary: {
      totalSteps: stats.total,
      successfulSteps: stats.completed,
      failedSteps: stats.failed,
      totalDuration: stats.totalDuration,
      averageStepDuration: Math.round(stats.averageDuration * 100) / 100
    },
    steps: steps.map(step => ({
      id: step.id,
      name: step.name,
      status: step.status,
      duration: step.duration || 0,
      error: step.error
    })),
    variables
  };
}

/**
 * Analyze workflow performance patterns
 */
export function analyzeWorkflowPerformance(
  executions: Array<{
    id: string;
    startTime: number;
    endTime: number;
    duration: number;
    success: boolean;
    stepCount: number;
  }>
): {
  totalExecutions: number;
  successRate: number;
  averageDuration: number;
  medianDuration: number;
  fastestExecution: number;
  slowestExecution: number;
  performanceTrend: 'improving' | 'degrading' | 'stable';
  recommendations: string[];
} {
  if (executions.length === 0) {
    return {
      totalExecutions: 0,
      successRate: 0,
      averageDuration: 0,
      medianDuration: 0,
      fastestExecution: 0,
      slowestExecution: 0,
      performanceTrend: 'stable',
      recommendations: ['No execution data available']
    };
  }

  const successfulExecutions = executions.filter(exec => exec.success);
  const successRate = (successfulExecutions.length / executions.length) * 100;
  
  const durations = executions.map(exec => exec.duration).sort((a, b) => a - b);
  const averageDuration = durations.reduce((sum, duration) => sum + duration, 0) / durations.length;
  const medianDuration = durations[Math.floor(durations.length / 2)];
  const fastestExecution = Math.min(...durations);
  const slowestExecution = Math.max(...durations);

  // Calculate performance trend (simple linear regression)
  let performanceTrend: 'improving' | 'degrading' | 'stable' = 'stable';
  if (executions.length >= 3) {
    const sortedExecutions = executions.sort((a, b) => a.startTime - b.startTime);
    const firstHalf = sortedExecutions.slice(0, Math.floor(sortedExecutions.length / 2));
    const secondHalf = sortedExecutions.slice(Math.floor(sortedExecutions.length / 2));
    
    const firstHalfAvg = firstHalf.reduce((sum, exec) => sum + exec.duration, 0) / firstHalf.length;
    const secondHalfAvg = secondHalf.reduce((sum, exec) => sum + exec.duration, 0) / secondHalf.length;
    
    const change = ((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 100;
    
    if (change < -10) performanceTrend = 'improving';
    else if (change > 10) performanceTrend = 'degrading';
  }

  // Generate recommendations
  const recommendations: string[] = [];
  if (successRate < 80) {
    recommendations.push('Investigate high failure rate - check error logs and step configurations');
  }
  if (averageDuration > slowestExecution * 0.8) {
    recommendations.push('Most executions are slow - consider optimizing step performance');
  }
  if (performanceTrend === 'degrading') {
    recommendations.push('Performance is degrading over time - investigate recent changes');
  }
  if (fastestExecution < averageDuration * 0.5) {
    recommendations.push('Large performance variance - standardize execution environment');
  }

  return {
    totalExecutions: executions.length,
    successRate: Math.round(successRate * 100) / 100,
    averageDuration: Math.round(averageDuration * 100) / 100,
    medianDuration: Math.round(medianDuration * 100) / 100,
    fastestExecution: Math.round(fastestExecution * 100) / 100,
    slowestExecution: Math.round(slowestExecution * 100) / 100,
    performanceTrend,
    recommendations
  };
}



/**
 * Validate workflow step dependencies
 */
export function validateStepDependencies(
  steps: Array<{
    id: string;
    name: string;
    dependencies?: string[];
  }>
): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  dependencyGraph: Map<string, string[]>;
  executionOrder: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const dependencyGraph = new Map<string, string[]>();
  const executionOrder: string[] = [];

  // Build dependency graph
  for (const step of steps) {
    dependencyGraph.set(step.id, step.dependencies || []);
  }

  // Check for missing dependencies
  for (const step of steps) {
    if (step.dependencies) {
      for (const depId of step.dependencies) {
        if (!steps.find(s => s.id === depId)) {
          errors.push(`Step '${step.name}' (${step.id}) depends on non-existent step '${depId}'`);
        }
      }
    }
  }

  // Check for circular dependencies using DFS
  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  function hasCycle(stepId: string): boolean {
    if (recursionStack.has(stepId)) {
      return true;
    }
    if (visited.has(stepId)) {
      return false;
    }

    visited.add(stepId);
    recursionStack.add(stepId);

    const dependencies = dependencyGraph.get(stepId) || [];
    for (const depId of dependencies) {
      if (hasCycle(depId)) {
        return true;
      }
    }

    recursionStack.delete(stepId);
    return false;
  }

  // Check each step for cycles
  for (const step of steps) {
    if (!visited.has(step.id)) {
      if (hasCycle(step.id)) {
        errors.push(`Circular dependency detected involving step '${step.name}' (${step.id})`);
      }
    }
  }

  // Calculate execution order using topological sort
  if (errors.length === 0) {
    const inDegree = new Map<string, number>();
    const queue: string[] = [];

    // Initialize in-degree counts
    for (const step of steps) {
      inDegree.set(step.id, 0);
    }

    // Calculate in-degrees
    for (const step of steps) {
      const dependencies = dependencyGraph.get(step.id) || [];
      for (const depId of dependencies) {
        inDegree.set(depId, (inDegree.get(depId) || 0) + 1);
      }
    }

    // Add steps with no dependencies to queue
    for (const step of steps) {
      if ((inDegree.get(step.id) || 0) === 0) {
        queue.push(step.id);
      }
    }

    // Process queue
    while (queue.length > 0) {
      const stepId = queue.shift()!;
      executionOrder.push(stepId);

      const dependencies = dependencyGraph.get(stepId) || [];
      for (const depId of dependencies) {
        const currentInDegree = inDegree.get(depId) || 0;
        inDegree.set(depId, currentInDegree - 1);
        
        if (currentInDegree - 1 === 0) {
          queue.push(depId);
        }
      }
    }

    // Check if all steps were processed
    if (executionOrder.length !== steps.length) {
      errors.push('Workflow contains circular dependencies or unreachable steps');
    }
  }

  // Generate warnings for potential issues
  for (const step of steps) {
    if (step.dependencies && step.dependencies.length > 3) {
      warnings.push(`Step '${step.name}' (${step.id}) has many dependencies (${step.dependencies.length}) - consider simplifying`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    dependencyGraph,
    executionOrder
  };
}