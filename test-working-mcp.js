#!/usr/bin/env node

/**
 * Working MCP Server Test
 * Tests the server step by step
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting Working MCP Test...\n');

// Test 1: Check if server file exists
const serverPath = join(__dirname, 'dist', 'index-simple.js');
console.log(`📁 Checking server file: ${serverPath}`);

try {
  const fs = await import('fs');
  if (fs.existsSync(serverPath)) {
    console.log('✅ Server file exists');
  } else {
    console.log('❌ Server file not found');
    process.exit(1);
  }
} catch (error) {
  console.log('❌ Error checking file:', error.message);
  process.exit(1);
}

// Test 2: Start server and check if it stays alive
console.log('\n🚀 Starting server...');
const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

let serverOutput = '';
let serverError = '';

// Collect all output
serverProcess.stdout.on('data', (data) => {
  serverOutput += data.toString();
});

serverProcess.stderr.on('data', (data) => {
  serverError += data.toString();
});

serverProcess.on('error', (error) => {
  console.error('❌ Server error:', error);
});

serverProcess.on('close', (code) => {
  console.log(`🔴 Server process exited with code ${code}`);
  console.log('📤 Server stdout:', serverOutput);
  console.log('⚠️  Server stderr:', serverError);
});

// Wait for server to start
setTimeout(() => {
  console.log('\n⏰ Server status check...');
  
  if (serverProcess.killed) {
    console.log('❌ Server was killed');
    console.log('📤 Server stdout:', serverOutput);
    console.log('⚠️  Server stderr:', serverError);
  } else {
    console.log('✅ Server is running');
    
    // Test 3: Send MCP message
    console.log('\n📤 Sending MCP tools/list message...');
    const listMessage = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {}
    };
    
    try {
      serverProcess.stdin.write(JSON.stringify(listMessage) + '\n');
      console.log('✅ Message sent successfully');
      
      // Wait for response
      setTimeout(() => {
        console.log('\n📥 Checking for response...');
        console.log('📤 Collected stdout:', serverOutput);
        console.log('⚠️  Collected stderr:', serverError);
        
        if (serverOutput.includes('tools') || serverError.includes('tools')) {
          console.log('✅ MCP response detected!');
        } else {
          console.log('❌ No MCP response detected');
        }
        
        // Cleanup
        console.log('\n🧹 Cleaning up...');
        serverProcess.kill();
        process.exit(0);
      }, 2000);
      
    } catch (error) {
      console.error('❌ Error sending message:', error);
      serverProcess.kill();
      process.exit(1);
    }
  }
}, 2000);

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Cleaning up...');
  serverProcess.kill();
  process.exit(0);
});

// Timeout after 15 seconds
setTimeout(() => {
  console.log('\n⏰ Test timeout reached. Cleaning up...');
  serverProcess.kill();
  process.exit(1);
}, 15000);

