// Tests for JSON File Manager

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { JSONFileManagerImpl } from '../components/json-file-manager.js';
import { RequestTemplate, RouteInfo } from '../types/index.js';
import { TestConfiguration } from '../types/testing.js';

describe('JSONFileManager', () => {
  let fileManager: JSONFileManagerImpl;
  let testDir: string;

  beforeEach(async () => {
    // Create a temporary test directory
    testDir = path.join(process.cwd(), 'test-temp', `test-${Date.now()}`);
    fileManager = new JSONFileManagerImpl(testDir);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('createTestFile', () => {
    it('should create a test file with proper structure', async () => {
      const route: RouteInfo = {
        path: '/api/users',
        method: 'POST',
        summary: 'Create user',
        description: 'Creates a new user'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Create User',
        route,
        url: 'https://api.example.com/api/users',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { name: 'John Doe', email: 'john@example.com' }
      };

      const filePath = await fileManager.createTestFile('/api/users', template);

      expect(filePath).toContain('post-api-users.json');
      
      // Verify file exists
      const fileExists = await fs.access(filePath).then(() => true).catch(() => false);
      expect(fileExists).toBe(true);

      // Verify file content
      const content = await fs.readFile(filePath, 'utf-8');
      const config = JSON.parse(content) as TestConfiguration;
      
      expect(config.name).toBe('Create User');
      expect(config.route).toBe('/api/users');
      expect(config.method).toBe('POST');
      expect(config.template).toEqual(template);
      expect(config.scenarios).toHaveLength(1);
      expect(config.scenarios[0].name).toBe('Default scenario');
      expect(config.metadata.createdAt).toBeDefined();
      expect(config.metadata.useCount).toBe(0);
    });

    it('should create nested directory structure for complex routes', async () => {
      const route: RouteInfo = {
        path: '/api/v1/users/{id}/posts',
        method: 'GET'
      };

      const template: RequestTemplate = {
        id: 'template-2',
        name: 'Get User Posts',
        route,
        url: 'https://api.example.com/api/v1/users/123/posts',
        method: 'GET',
        headers: {}
      };

      const filePath = await fileManager.createTestFile('/api/v1/users/{id}/posts', template);

      expect(filePath).toContain(path.join('api', 'v1', 'users'));
      expect(filePath).toContain('get-api-v1-users-id-posts.json');
    });

    it('should sanitize filenames properly', async () => {
      const route: RouteInfo = {
        path: '/api/special@chars#test',
        method: 'PUT'
      };

      const template: RequestTemplate = {
        id: 'template-3',
        name: 'Special Chars Test',
        route,
        url: 'https://api.example.com/api/special@chars#test',
        method: 'PUT',
        headers: {}
      };

      const filePath = await fileManager.createTestFile('/api/special@chars#test', template);

      expect(filePath).toContain('put-api-special-chars-test.json');
    });
  });

  describe('updateTestFile', () => {
    it('should update existing test file', async () => {
      // First create a test file
      const route: RouteInfo = {
        path: '/api/users',
        method: 'POST'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Create User',
        route,
        url: 'https://api.example.com/api/users',
        method: 'POST',
        headers: {},
        body: { name: 'John' }
      };

      const filePath = await fileManager.createTestFile('/api/users', template);

      // Update the file
      const updates = {
        name: 'Updated Create User',
        template: {
          ...template,
          body: { name: 'Jane', email: 'jane@example.com' }
        }
      };

      await fileManager.updateTestFile(filePath, updates);

      // Verify updates
      const updatedConfig = await fileManager.loadTestFile(filePath);
      expect(updatedConfig.name).toBe('Updated Create User');
      expect(updatedConfig.template.body).toEqual({ name: 'Jane', email: 'jane@example.com' });
      expect(updatedConfig.metadata.lastUsed).toBeInstanceOf(Date);
    });

    it('should throw error for non-existent file', async () => {
      const nonExistentPath = path.join(testDir, 'non-existent.json');
      
      await expect(fileManager.updateTestFile(nonExistentPath, { name: 'Updated' }))
        .rejects.toThrow('Failed to update test file');
    });
  });

  describe('loadTestFile', () => {
    it('should load and validate test configuration', async () => {
      // Create a test file first
      const route: RouteInfo = {
        path: '/api/users',
        method: 'GET'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Get Users',
        route,
        url: 'https://api.example.com/api/users',
        method: 'GET',
        headers: {}
      };

      const filePath = await fileManager.createTestFile('/api/users', template);

      // Load the file
      const config = await fileManager.loadTestFile(filePath);

      expect(config.id).toBeDefined();
      expect(config.name).toBe('Get Users');
      expect(config.route).toBe('/api/users');
      expect(config.method).toBe('GET');
      expect(config.metadata.createdAt).toBeInstanceOf(Date);
      expect(config.metadata.lastUsed).toBeInstanceOf(Date);
    });

    it('should throw error for invalid JSON', async () => {
      const invalidFilePath = path.join(testDir, 'invalid.json');
      await fs.writeFile(invalidFilePath, 'invalid json content', 'utf-8');

      await expect(fileManager.loadTestFile(invalidFilePath))
        .rejects.toThrow('Failed to load test file');
    });

    it('should throw error for missing required fields', async () => {
      const invalidConfig = { name: 'Test' }; // Missing required fields
      const invalidFilePath = path.join(testDir, 'invalid-config.json');
      await fs.writeFile(invalidFilePath, JSON.stringify(invalidConfig), 'utf-8');

      await expect(fileManager.loadTestFile(invalidFilePath))
        .rejects.toThrow('Invalid test configuration: missing required fields');
    });
  });

  describe('listTestFiles', () => {
    it('should return empty array when no test files exist', async () => {
      const testFiles = await fileManager.listTestFiles();
      expect(testFiles).toEqual([]);
    });

    it('should list all test files recursively', async () => {
      // Create multiple test files
      const routes = [
        { path: '/api/users', method: 'GET' as const },
        { path: '/api/users', method: 'POST' as const },
        { path: '/api/posts', method: 'GET' as const }
      ];

      for (const route of routes) {
        const template: RequestTemplate = {
          id: `template-${route.method}`,
          name: `${route.method} ${route.path}`,
          route,
          url: `https://api.example.com${route.path}`,
          method: route.method,
          headers: {}
        };

        await fileManager.createTestFile(route.path, template);
      }

      const testFiles = await fileManager.listTestFiles();
      expect(testFiles).toHaveLength(3);
      
      const methods = testFiles.map(f => f.method);
      expect(methods).toContain('GET');
      expect(methods).toContain('POST');
    });

    it('should skip invalid test files', async () => {
      // Create a valid test file
      const route: RouteInfo = {
        path: '/api/users',
        method: 'GET'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Get Users',
        route,
        url: 'https://api.example.com/api/users',
        method: 'GET',
        headers: {}
      };

      await fileManager.createTestFile('/api/users', template);

      // Create an invalid JSON file
      const testsDir = path.join(testDir, 'tests');
      await fs.writeFile(path.join(testsDir, 'invalid.json'), 'invalid json', 'utf-8');

      const testFiles = await fileManager.listTestFiles();
      expect(testFiles).toHaveLength(1); // Only the valid file should be included
    });
  });

  describe('organizeByEndpoint', () => {
    it('should organize test files by endpoint', async () => {
      // Create test files for the same endpoint with different methods
      const routes = [
        { path: '/api/users', method: 'GET' as const },
        { path: '/api/users', method: 'POST' as const },
        { path: '/api/posts', method: 'GET' as const }
      ];

      for (const route of routes) {
        const template: RequestTemplate = {
          id: `template-${route.method}`,
          name: `${route.method} ${route.path}`,
          route,
          url: `https://api.example.com${route.path}`,
          method: route.method,
          headers: {}
        };

        await fileManager.createTestFile(route.path, template);
      }

      const organized = await fileManager.organizeByEndpoint();
      
      expect(organized.size).toBe(3);
      expect(organized.has('GET /api/users')).toBe(true);
      expect(organized.has('POST /api/users')).toBe(true);
      expect(organized.has('GET /api/posts')).toBe(true);
      
      const usersGetEndpoint = organized.get('GET /api/users');
      expect(usersGetEndpoint).toHaveLength(1);
      
      const usersPostEndpoint = organized.get('POST /api/users');
      expect(usersPostEndpoint).toHaveLength(1);
    });
  });

  describe('deleteTestFile', () => {
    it('should delete existing test file', async () => {
      const route: RouteInfo = {
        path: '/api/users',
        method: 'DELETE'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Delete User',
        route,
        url: 'https://api.example.com/api/users/123',
        method: 'DELETE',
        headers: {}
      };

      const filePath = await fileManager.createTestFile('/api/users', template);

      // Verify file exists
      let fileExists = await fs.access(filePath).then(() => true).catch(() => false);
      expect(fileExists).toBe(true);

      // Delete the file
      await fileManager.deleteTestFile(filePath);

      // Verify file is deleted
      fileExists = await fs.access(filePath).then(() => true).catch(() => false);
      expect(fileExists).toBe(false);
    });

    it('should throw error when deleting non-existent file', async () => {
      const nonExistentPath = path.join(testDir, 'non-existent.json');
      
      await expect(fileManager.deleteTestFile(nonExistentPath))
        .rejects.toThrow('Failed to delete test file');
    });
  });

  describe('createDirectoryStructure', () => {
    it('should create all required directories', async () => {
      await fileManager.createDirectoryStructure(testDir);

      const expectedDirs = [
        'tests',
        'environments', 
        'auth-profiles',
        'logs',
        'backups'
      ];

      for (const dir of expectedDirs) {
        const dirPath = path.join(testDir, dir);
        const dirExists = await fs.access(dirPath).then(() => true).catch(() => false);
        expect(dirExists).toBe(true);
      }
    });
  });

  describe('backupTestFiles', () => {
    it('should create backup of test files', async () => {
      // Create some test files
      const route: RouteInfo = {
        path: '/api/users',
        method: 'GET'
      };

      const template: RequestTemplate = {
        id: 'template-1',
        name: 'Get Users',
        route,
        url: 'https://api.example.com/api/users',
        method: 'GET',
        headers: {}
      };

      await fileManager.createTestFile('/api/users', template);

      // Create backup
      await fileManager.backupTestFiles('backup-test');

      // Verify backup directory exists
      const backupDir = path.join(testDir, 'backups');
      const backupExists = await fs.access(backupDir).then(() => true).catch(() => false);
      expect(backupExists).toBe(true);

      // Check if backup contains files
      const backupContents = await fs.readdir(backupDir);
      expect(backupContents.length).toBeGreaterThan(0);
    });
  });
});