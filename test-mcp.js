#!/usr/bin/env node

/**
 * MCP Server Test Script
 * Tests the MCP server by sending protocol messages and verifying responses
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class MCPTester {
  constructor() {
    this.serverProcess = null;
    this.messageId = 1;
    this.testResults = [];
  }

  /**
   * Start the MCP server
   */
  async startServer() {
    console.log('🚀 Starting MCP server...');
    
    const serverPath = join(__dirname, 'dist', 'index-simple.js');
    
    this.serverProcess = spawn('node', [serverPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      cwd: __dirname
    });

    // Handle server output
    this.serverProcess.stdout.on('data', (data) => {
      const output = data.toString().trim();
      if (output) {
        console.log('📤 Server stdout:', output);
        this.handleServerResponse(output);
      }
    });

    this.serverProcess.stderr.on('data', (data) => {
      const output = data.toString().trim();
      if (output) {
        console.log('⚠️  Server stderr:', output);
      }
    });

    this.serverProcess.on('error', (error) => {
      console.error('❌ Server error:', error);
    });

    this.serverProcess.on('close', (code) => {
      console.log(`🔴 Server process exited with code ${code}`);
    });

    // Wait a bit for server to start
    await this.sleep(1000);
    
    if (this.serverProcess.killed) {
      throw new Error('Server failed to start');
    }
    
    console.log('✅ Server started successfully');
  }

  /**
   * Send MCP message to server
   */
  sendMessage(method, params = {}) {
    const message = {
      jsonrpc: '2.0',
      id: this.messageId++,
      method,
      params
    };

    const messageStr = JSON.stringify(message) + '\n';
    console.log(`📤 Sending: ${method}`);
    
    if (this.serverProcess && !this.serverProcess.killed) {
      this.serverProcess.stdin.write(messageStr);
    } else {
      throw new Error('Server process not running');
    }
  }

  /**
   * Handle server response
   */
  handleServerResponse(response) {
    try {
      const message = JSON.parse(response);
      
      if (message.id) {
        console.log(`📥 Received response for ID ${message.id}:`, message.method || 'response');
        
        if (message.result) {
          this.testResults.push({
            id: message.id,
            success: true,
            result: message.result
          });
        } else if (message.error) {
          this.testResults.push({
            id: message.id,
            success: false,
            error: message.error
          });
        }
      }
    } catch (error) {
      console.log('📥 Raw response:', response);
    }
  }

  /**
   * Test MCP tools/list method
   */
  async testListTools() {
    console.log('\n🧪 Testing tools/list...');
    this.sendMessage('tools/list');
    await this.sleep(500);
  }

  /**
   * Test MCP tools/call method for import-openapi
   */
  async testImportOpenAPI() {
    console.log('\n🧪 Testing tools/call import-openapi...');
    this.sendMessage('tools/call', {
      name: 'import-openapi',
      arguments: {
        content: '{"openapi": "3.0.0", "info": {"title": "Test API", "version": "1.0.0"}}',
        format: 'json',
        validateOnly: false
      }
    });
    await this.sleep(500);
  }

  /**
   * Test MCP tools/call method for list-test-files
   */
  async testListTestFiles() {
    console.log('\n🧪 Testing tools/call list-test-files...');
    this.sendMessage('tools/call', {
      name: 'list-test-files',
      arguments: {
        endpoint: '/users',
        method: 'GET'
      }
    });
    await this.sleep(500);
  }

  /**
   * Test MCP tools/call method for create-test
   */
  async testCreateTest() {
    console.log('\n🧪 Testing tools/call create-test...');
    this.sendMessage('tools/call', {
      name: 'create-test',
      arguments: {
        route: '/users',
        method: 'GET',
        url: 'https://api.example.com/users',
        headers: {
          'Content-Type': 'application/json'
        }
      }
    });
    await this.sleep(500);
  }

  /**
   * Test invalid tool call
   */
  async testInvalidTool() {
    console.log('\n🧪 Testing invalid tool call...');
    this.sendMessage('tools/call', {
      name: 'invalid-tool',
      arguments: {}
    });
    await this.sleep(500);
  }

  /**
   * Run all tests
   */
  async runTests() {
    try {
      console.log('🧪 Starting MCP Server Tests...\n');
      
      await this.startServer();
      
      // Run tests
      await this.testListTools();
      await this.testImportOpenAPI();
      await this.testListTestFiles();
      await this.testCreateTest();
      await this.testInvalidTool();
      
      // Wait for all responses
      await this.sleep(2000);
      
      // Print results
      this.printResults();
      
    } catch (error) {
      console.error('❌ Test failed:', error.message);
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Print test results
   */
  printResults() {
    console.log('\n📊 Test Results:');
    console.log('================');
    
    let passed = 0;
    let failed = 0;
    
    this.testResults.forEach((result, index) => {
      if (result.success) {
        console.log(`✅ Test ${index + 1} (ID: ${result.id}): PASSED`);
        passed++;
      } else {
        console.log(`❌ Test ${index + 1} (ID: ${result.id}): FAILED`);
        console.log(`   Error: ${result.error?.message || 'Unknown error'}`);
        failed++;
      }
    });
    
    console.log(`\n📈 Summary: ${passed} passed, ${failed} failed`);
    
    if (failed === 0) {
      console.log('🎉 All tests passed! MCP server is working correctly.');
    } else {
      console.log('⚠️  Some tests failed. Check the server implementation.');
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    if (this.serverProcess && !this.serverProcess.killed) {
      console.log('\n🧹 Cleaning up...');
      this.serverProcess.kill();
      await this.sleep(500);
    }
  }

  /**
   * Utility function to sleep
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Run tests if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const tester = new MCPTester();
  tester.runTests().catch(console.error);
}

export { MCPTester };
