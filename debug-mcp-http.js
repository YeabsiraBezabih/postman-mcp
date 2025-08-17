#!/usr/bin/env node

/**
 * Debug script to test MCP HTTP request tool directly
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🔍 Debug: Testing MCP HTTP request tool...\n');

// Start the MCP server
const serverPath = join(__dirname, 'dist', 'index-debug.js');
console.log(`🚀 Starting MCP server from: ${serverPath}`);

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
    try {
      const message = JSON.parse(output);
      if (message.result) {
        console.log('✅ Success response received');
        console.log('Response details:', JSON.stringify(message.result, null, 2));
      } else if (message.error) {
        console.log('❌ Error response received:', message.error);
      }
    } catch (e) {
      console.log('📥 Raw stdout response (not JSON):', output);
    }
  }
});

// Handle server stderr (logs)
serverProcess.stderr.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('⚠️  Server stderr (logs):', output);
    if (output.includes('MCP tools and handlers registered successfully')) {
      console.log('🎯 Server is ready! Testing HTTP request...');
      testHttpRequest();
    }
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Server process error:', error);
});

serverProcess.on('close', (code) => {
  console.log(`🔴 Server process exited with code ${code}`);
  process.exit(code || 0);
});

const testHttpRequest = () => {
  const message = {
    jsonrpc: '2.0',
    id: messageId++,
    method: 'tools/call',
    params: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    }
  };
  
  console.log('📤 Sending HTTP request test:', JSON.stringify(message, null, 2));
  serverProcess.stdin.write(JSON.stringify(message) + '\n');
  
  // Wait a bit then exit
  setTimeout(() => {
    console.log('🧹 Test completed. Cleaning up...');
    serverProcess.kill();
  }, 5000);
};

// Timeout for the entire script
setTimeout(() => {
  if (!serverProcess.killed) {
    console.log('⏰ Script timeout reached. Cleaning up...');
    serverProcess.kill();
  }
}, 10000);

process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});
