#!/usr/bin/env node

/**
 * Simple MCP Server Test Script
 * Directly tests the MCP server functionality
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting Simple MCP Server Test...\n');

// Start the MCP server
const serverPath = join(__dirname, 'dist', 'index-simple.js');
console.log(`🚀 Starting server from: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

let messageId = 1;

// Handle server output
serverProcess.stdout.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('📥 Server response:', output);
    
    try {
      const message = JSON.parse(output);
      if (message.result) {
        console.log('✅ Success response received');
      } else if (message.error) {
        console.log('❌ Error response received:', message.error);
      }
    } catch (e) {
      console.log('📥 Raw response (not JSON):', output);
    }
  }
});

serverProcess.stderr.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('⚠️  Server stderr:', output);
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Server error:', error);
});

serverProcess.on('close', (code) => {
  console.log(`🔴 Server process exited with code ${code}`);
});

// Wait for server to start
setTimeout(async () => {
  console.log('\n📤 Testing MCP tools/list...');
  
  // Test 1: List tools
  const listMessage = {
    jsonrpc: '2.0',
    id: messageId++,
    method: 'tools/list',
    params: {}
  };
  
  serverProcess.stdin.write(JSON.stringify(listMessage) + '\n');
  
  // Wait and test import-openapi
  setTimeout(() => {
    console.log('\n📤 Testing MCP tools/call import-openapi...');
    
    const importMessage = {
      jsonrpc: '2.0',
      id: messageId++,
      method: 'tools/call',
      params: {
        name: 'import-openapi',
        arguments: {
          content: '{"openapi": "3.0.0", "info": {"title": "Test API", "version": "1.0.0"}}',
          format: 'json',
          validateOnly: false
        }
      }
    };
    
    serverProcess.stdin.write(JSON.stringify(importMessage) + '\n');
    
    // Wait and test list-test-files
    setTimeout(() => {
      console.log('\n📤 Testing MCP tools/call list-test-files...');
      
      const listFilesMessage = {
        jsonrpc: '2.0',
        id: messageId++,
        method: 'tools/call',
        params: {
          name: 'list-test-files',
          arguments: {
            endpoint: '/users',
            method: 'GET'
          }
        }
      };
      
      serverProcess.stdin.write(JSON.stringify(listFilesMessage) + '\n');
      
      // Wait and test create-test
      setTimeout(() => {
        console.log('\n📤 Testing MCP tools/call create-test...');
        
        const createTestMessage = {
          jsonrpc: '2.0',
          id: messageId++,
          method: 'tools/call',
          params: {
            name: 'create-test',
            arguments: {
              route: '/users',
              method: 'GET',
              url: 'https://api.example.com/users',
              headers: {
                'Content-Type': 'application/json'
              }
            }
          }
        };
        
        serverProcess.stdin.write(JSON.stringify(createTestMessage) + '\n');
        
        // Wait and test invalid tool
        setTimeout(() => {
          console.log('\n📤 Testing invalid tool call...');
          
          const invalidMessage = {
            jsonrpc: '2.0',
            id: messageId++,
            method: 'tools/call',
            params: {
              name: 'invalid-tool',
              arguments: {}
            }
          };
          
          serverProcess.stdin.write(JSON.stringify(invalidMessage) + '\n');
          
          // Wait and cleanup
          setTimeout(() => {
            console.log('\n🧹 Test completed. Cleaning up...');
            serverProcess.kill();
            process.exit(0);
          }, 2000);
          
        }, 1000);
        
      }, 1000);
      
    }, 1000);
    
  }, 1000);
  
}, 2000);

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Received SIGTERM. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});
