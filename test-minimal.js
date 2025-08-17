#!/usr/bin/env node

/**
 * Minimal MCP Server Test
 * Debug the server startup issue
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting Minimal MCP Test...\n');

// Start the MCP server
const serverPath = join(__dirname, 'dist', 'index-simple.js');
console.log(`🚀 Starting server from: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

// Handle server stdout
serverProcess.stdout.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('📥 Server stdout:', output);
  }
});

// Handle server stderr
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

// Wait a bit to see what happens
setTimeout(() => {
  console.log('\n⏰ Checking server status...');
  
  if (serverProcess.killed) {
    console.log('❌ Server was killed');
  } else {
    console.log('✅ Server is still running');
    
    // Try to send a simple message
    console.log('📤 Sending test message...');
    const testMessage = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {}
    };
    
    serverProcess.stdin.write(JSON.stringify(testMessage) + '\n');
    
    // Wait for response
    setTimeout(() => {
      console.log('🧹 Cleaning up...');
      serverProcess.kill();
      process.exit(0);
    }, 2000);
  }
}, 3000);

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});

// Timeout after 10 seconds
setTimeout(() => {
  console.log('\n⏰ Test timeout reached. Cleaning up...');
  serverProcess.kill();
  process.exit(1);
}, 10000);

