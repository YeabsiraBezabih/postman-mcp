#!/usr/bin/env node

/**
 * Debug MCP Server Test
 * Tests the working debug MCP server
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting Debug MCP Test...\n');

// Start the debug MCP server
const serverPath = join(__dirname, 'dist', 'index-debug.js');
console.log(`🚀 Starting debug server from: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

let messageId = 1;

// Handle server stdout (MCP responses)
serverProcess.stdout.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('📥 Server stdout (MCP response):', output);
  }
});

// Handle server stderr (server logs)
serverProcess.stderr.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('⚠️  Server stderr (logs):', output);
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Server error:', error);
});

serverProcess.on('close', (code) => {
  console.log(`🔴 Server process exited with code ${code}`);
});

// Wait for server to start, then run tests
setTimeout(() => {
  console.log('\n🧪 Server ready! Starting MCP tests...\n');
  
  // Test 1: List tools
  setTimeout(() => {
    console.log('📤 Testing MCP tools/list...');
    
    const listMessage = {
      jsonrpc: '2.0',
      id: messageId++,
      method: 'tools/list',
      params: {}
    };
    
    serverProcess.stdin.write(JSON.stringify(listMessage) + '\n');
    
    // Test 2: import-openapi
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
      
      // Wait and cleanup
      setTimeout(() => {
        console.log('\n🧹 Test completed. Cleaning up...');
        serverProcess.kill();
        process.exit(0);
      }, 3000);
      
    }, 1000);
    
  }, 1000);
  
}, 2000);

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});

// Timeout after 20 seconds
setTimeout(() => {
  console.log('\n⏰ Test timeout reached. Cleaning up...');
  serverProcess.kill();
  process.exit(1);
}, 20000);

