// JSON File Manager implementation for test configurations

import { promises as fs } from 'fs';
import path from 'path';
import { JSONFileManager } from '../interfaces/file-manager.js';
import { RequestTemplate } from '../types/index.js';
import { TestConfiguration, TestFileInfo, TestMetadata, TestScenario } from '../types/testing.js';

export class JSONFileManagerImpl implements JSONFileManager {
  private readonly baseDir: string;
  private readonly testsDir: string;
  private readonly backupDir: string;

  constructor(baseDir: string = 'postman-mcp') {
    this.baseDir = baseDir;
    this.testsDir = path.join(baseDir, 'tests');
    this.backupDir = path.join(baseDir, 'backups');
  }

  /**
   * Create a new test configuration file
   */
  async createTestFile(route: string, template: RequestTemplate): Promise<string> {
    await this.ensureDirectoryExists(this.testsDir);

    // Generate a clean filename from the route and method
    const cleanRoute = this.sanitizeFilename(route);
    const method = template.method.toLowerCase();
    const filename = `${method}-${cleanRoute}.json`;
    
    // Create directory structure based on route segments
    const routeSegments = route.split('/').filter(segment => segment && !segment.startsWith('{'));
    const dirPath = routeSegments.length > 0 
      ? path.join(this.testsDir, ...routeSegments.slice(0, -1))
      : this.testsDir;
    
    await this.ensureDirectoryExists(dirPath);
    
    const filePath = path.join(dirPath, filename);

    // Create test configuration
    const testConfig: TestConfiguration = {
      id: this.generateId(),
      name: template.name || `${template.method} ${route}`,
      route,
      method: template.method,
      template,
      scenarios: [this.createDefaultScenario(template)],
      metadata: this.createInitialMetadata()
    };

    // Write to file with proper formatting
    await fs.writeFile(filePath, JSON.stringify(testConfig, null, 2), 'utf-8');
    
    return filePath;
  }

  /**
   * Update an existing test configuration file
   */
  async updateTestFile(filePath: string, updates: Partial<TestConfiguration>): Promise<void> {
    try {
      const existingConfig = await this.loadTestFile(filePath);
      
      // Merge updates with existing configuration
      const updatedConfig: TestConfiguration = {
        ...existingConfig,
        ...updates,
        metadata: {
          ...existingConfig.metadata,
          ...updates.metadata,
          lastUsed: new Date()
        }
      };

      // Write updated configuration
      await fs.writeFile(filePath, JSON.stringify(updatedConfig, null, 2), 'utf-8');
    } catch (error) {
      throw new Error(`Failed to update test file ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Load a test configuration from file
   */
  async loadTestFile(filePath: string): Promise<TestConfiguration> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const config = JSON.parse(content) as TestConfiguration;
      
      // Validate the loaded configuration
      this.validateTestConfiguration(config);
      
      // Convert date strings back to Date objects
      config.metadata.createdAt = new Date(config.metadata.createdAt);
      config.metadata.lastUsed = new Date(config.metadata.lastUsed);
      if (config.metadata.lastSuccessfulRun) {
        config.metadata.lastSuccessfulRun = new Date(config.metadata.lastSuccessfulRun);
      }
      if (config.metadata.lastFailedRun) {
        config.metadata.lastFailedRun = new Date(config.metadata.lastFailedRun);
      }
      
      return config;
    } catch (error) {
      throw new Error(`Failed to load test file ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * List all test configuration files
   */
  async listTestFiles(): Promise<TestFileInfo[]> {
    const testFiles: TestFileInfo[] = [];
    
    try {
      await this.collectTestFiles(this.testsDir, testFiles);
    } catch (error) {
      // If tests directory doesn't exist, return empty array
      if ((error as any).code === 'ENOENT') {
        return [];
      }
      throw error;
    }
    
    return testFiles;
  }

  /**
   * Organize test files by endpoint
   */
  async organizeByEndpoint(): Promise<Map<string, TestFileInfo[]>> {
    const testFiles = await this.listTestFiles();
    const organized = new Map<string, TestFileInfo[]>();
    
    for (const testFile of testFiles) {
      const key = `${testFile.method.toUpperCase()} ${testFile.route}`;
      if (!organized.has(key)) {
        organized.set(key, []);
      }
      organized.get(key)!.push(testFile);
    }
    
    return organized;
  }

  /**
   * Delete a test configuration file
   */
  async deleteTestFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      throw new Error(`Failed to delete test file ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Load a file (implements JSONFileManager interface)
   */
  async loadFile(path: string): Promise<unknown> {
    try {
      const content = await fs.readFile(path, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      throw new Error(`Failed to load file ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Save data to a file (implements JSONFileManager interface)
   */
  async saveFile(path: string, data: unknown): Promise<void> {
    try {
      await fs.writeFile(path, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      throw new Error(`Failed to save file ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Delete a file (implements JSONFileManager interface)
   */
  async deleteFile(path: string): Promise<void> {
    try {
      await fs.unlink(path);
    } catch (error) {
      throw new Error(`Failed to delete file ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Create directory structure for organizing test files
   */
  async createDirectoryStructure(basePath: string): Promise<void> {
    const directories = [
      path.join(basePath, 'tests'),
      path.join(basePath, 'environments'),
      path.join(basePath, 'auth-profiles'),
      path.join(basePath, 'logs'),
      path.join(basePath, 'backups')
    ];

    for (const dir of directories) {
      await this.ensureDirectoryExists(dir);
    }
  }

  /**
   * Backup test configurations
   */
  async backupTestFiles(): Promise<void> {
    await this.ensureDirectoryExists(this.backupDir);
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(this.backupDir, `backup-${timestamp}`);
    
    await this.copyDirectory(this.testsDir, backupDir);
  }

  /**
   * Restore test configurations from backup
   */
  async restoreTestFiles(backupPath: string): Promise<void> {
    try {
      // Verify backup exists
      await fs.access(backupPath);
      
      // Remove current tests directory
      await this.removeDirectory(this.testsDir);
      
      // Copy backup to tests directory
      await this.copyDirectory(backupPath, this.testsDir);
    } catch (error) {
      throw new Error(`Failed to restore test files from ${backupPath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Private helper methods

  private async ensureDirectoryExists(dirPath: string): Promise<void> {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      if ((error as any).code !== 'EEXIST') {
        throw error;
      }
    }
  }

  private sanitizeFilename(input: string): string {
    return input
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  }

  private generateId(): string {
    return `test-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private createDefaultScenario(template: RequestTemplate): TestScenario {
    return {
      id: this.generateId(),
      name: 'Default scenario',
      description: `Default test scenario for ${template.method} ${template.route.path}`,
      data: template.body || {},
      expectedStatus: 200,
      tags: ['default'],
      enabled: true
    };
  }

  private createInitialMetadata(): TestMetadata {
    const now = new Date();
    return {
      createdAt: now,
      lastUsed: now,
      useCount: 0,
      successRate: 0,
      averageResponseTime: 0
    };
  }

  private validateTestConfiguration(config: TestConfiguration): void {
    if (!config.id || !config.name || !config.route || !config.method) {
      throw new Error('Invalid test configuration: missing required fields');
    }
    
    if (!config.template || !config.scenarios || !config.metadata) {
      throw new Error('Invalid test configuration: missing required objects');
    }
    
    if (!Array.isArray(config.scenarios)) {
      throw new Error('Invalid test configuration: scenarios must be an array');
    }
  }

  private async collectTestFiles(dirPath: string, testFiles: TestFileInfo[]): Promise<void> {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        
        if (entry.isDirectory()) {
          await this.collectTestFiles(fullPath, testFiles);
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
          try {
            const config = await this.loadTestFile(fullPath);
            const stats = await fs.stat(fullPath);
            
            testFiles.push({
              filePath: fullPath,
              route: config.route,
              method: config.method,
              lastModified: stats.mtime,
              testCount: config.scenarios.length,
              enabled: config.scenarios.some(s => s.enabled)
            });
          } catch (error) {
            // Skip invalid test files but continue processing
            console.warn(`Skipping invalid test file ${fullPath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
      }
    } catch (error) {
      if ((error as any).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  private async copyDirectory(src: string, dest: string): Promise<void> {
    await this.ensureDirectoryExists(dest);
    
    const entries = await fs.readdir(src, { withFileTypes: true });
    
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      
      if (entry.isDirectory()) {
        await this.copyDirectory(srcPath, destPath);
      } else {
        await fs.copyFile(srcPath, destPath);
      }
    }
  }

  private async removeDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rm(dirPath, { recursive: true, force: true });
    } catch (error) {
      if ((error as any).code !== 'ENOENT') {
        throw error;
      }
    }
  }
}