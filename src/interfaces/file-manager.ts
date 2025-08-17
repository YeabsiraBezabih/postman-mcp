// JSON File Manager interface

import { RequestTemplate } from '../types/index.js';
import { TestConfiguration, TestFileInfo } from '../types/testing.js';

export interface JSONFileManager {
  /**
   * Load a file and return its contents
   */
  loadFile(path: string): Promise<unknown>;

  /**
   * Save data to a file
   */
  saveFile(path: string, data: unknown): Promise<void>;

  /**
   * Delete a file
   */
  deleteFile(path: string): Promise<void>;

  /**
   * Create a new test configuration file
   */
  createTestFile(route: string, template: RequestTemplate): Promise<string>;

  /**
   * Update an existing test configuration file
   */
  updateTestFile(filePath: string, updates: Partial<TestConfiguration>): Promise<void>;

  /**
   * Load a test configuration from file
   */
  loadTestFile(filePath: string): Promise<TestConfiguration>;

  /**
   * List all test configuration files
   */
  listTestFiles(): Promise<TestFileInfo[]>;

  /**
   * Organize test files by endpoint
   */
  organizeByEndpoint(): Promise<Map<string, TestFileInfo[]>>;

  /**
   * Delete a test configuration file
   */
  deleteTestFile(filePath: string): Promise<void>;

  /**
   * Create directory structure for organizing test files
   */
  createDirectoryStructure(basePath: string): Promise<void>;

  /**
   * Backup test configurations
   */
  backupTestFiles(backupPath: string): Promise<void>;

  /**
   * Restore test configurations from backup
   */
  restoreTestFiles(backupPath: string): Promise<void>;
}