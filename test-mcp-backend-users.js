#!/usr/bin/env node

/**
 * MCP Backend User Routes Test Script
 * Uses the Postman MCP server to test all user endpoints in the backend
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting MCP Backend User Routes Test...\n');

// Start the MCP server
const serverPath = join(__dirname, 'dist', 'index-debug.js');
console.log(`🚀 Starting MCP server from: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

let messageId = 1;
let testResults = [];
let currentTest = null;

// Test configuration for user routes
const userRouteTests = [
  {
    name: 'GET /api/users - List all users',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 && 
             response.response.data.success &&
             Array.isArray(response.response.data.users);
    }
  },
  {
    name: 'GET /api/users?page=1&limit=2 - Paginated users',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users?page=1&limit=2',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 && 
             response.response.data.success &&
             response.response.data.users.length <= 2;
    }
  },
  {
    name: 'GET /api/users?role=admin - Filter by role',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users?role=admin',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 && 
             response.response.data.success &&
             response.response.data.users.every(user => user.role === 'admin');
    }
  },
  {
    name: 'GET /api/users/1 - Get user by ID',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/1',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 && 
             response.response.data.success &&
             response.response.data.user.id === '1';
    }
  },
  {
    name: 'GET /api/users/999 - Get non-existent user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/999',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 404,
    validation: (response) => {
      return response.success && 
             response.response.status === 404;
    }
  },
  {
    name: 'POST /api/users - Create new user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          email: 'test@example.com',
          name: 'Test User',
          role: 'user',
          profile: {
            bio: 'Test user for MCP testing',
            location: 'Test City'
          }
        }
      }
    },
    expectedStatus: 201,
    validation: (response) => {
      return response.success && 
             response.response.status === 201 &&
             response.response.data.success &&
             response.response.data.user.email === 'test@example.com';
    }
  },
  {
    name: 'POST /api/users - Create user with invalid data',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          email: 'invalid-email',
          name: '',
          role: 'invalid-role'
        }
      }
    },
    expectedStatus: 400,
    validation: (response) => {
      return response.success && 
             response.response.status === 400 &&
             response.response.data.success === false;
    }
  },
  {
    name: 'PUT /api/users/1 - Update user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/1',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: {
          name: 'Updated Admin User',
          profile: {
            bio: 'Updated bio for testing'
          }
        }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 &&
             response.response.data.success &&
             response.response.data.user.name === 'Updated Admin User';
    }
  },
  {
    name: 'PUT /api/users/999 - Update non-existent user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/999',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: {
          name: 'Non-existent User'
        }
      }
    },
    expectedStatus: 404,
    validation: (response) => {
      return response.success && 
             response.response.status === 404;
    }
  },
  {
    name: 'DELETE /api/users/2 - Delete user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/2',
        method: 'DELETE',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 &&
             response.response.data.success;
    }
  },
  {
    name: 'DELETE /api/users/999 - Delete non-existent user',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/999',
        method: 'DELETE',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 404,
    validation: (response) => {
      return response.success && 
             response.response.status === 404;
    }
  },
  {
    name: 'GET /api/users/1/activity - Get user activity',
    mcpCall: {
      name: 'make-http-request',
      arguments: {
        url: 'http://localhost:8000/api/users/1/activity',
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    },
    expectedStatus: 200,
    validation: (response) => {
      return response.success && 
             response.response.status === 200 &&
             response.response.data.success &&
             response.response.data.activity;
    }
  }
];

// Handle server stdout (MCP responses)
serverProcess.stdout.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    try {
      const message = JSON.parse(output);
      if (message.result && currentTest) {
        console.log(`📥 Response for: ${currentTest.name}`);
        
        // Parse the MCP response content
        let responseData;
        try {
          responseData = JSON.parse(message.result.content[0].text);
        } catch (e) {
          console.log('❌ Failed to parse response content:', e);
          responseData = message.result;
        }
        
        // Validate the response
        const isValid = currentTest.validation(responseData);
        const testResult = {
          name: currentTest.name,
          success: isValid,
          expectedStatus: currentTest.expectedStatus,
          actualStatus: responseData.response?.status || 'N/A',
          message: isValid ? '✅ PASSED' : '❌ FAILED',
          details: responseData
        };
        
        testResults.push(testResult);
        
        if (isValid) {
          console.log(`✅ ${currentTest.name} - PASSED`);
        } else {
          console.log(`❌ ${currentTest.name} - FAILED`);
          console.log(`   Expected: ${currentTest.expectedStatus}, Got: ${testResult.actualStatus}`);
          if (message.result.error) {
            console.log(`   Error: ${message.result.error}`);
          }
        }
        
        currentTest = null;
      }
    } catch (e) {
      console.log('📥 Raw stdout response (not JSON):', output);
    }
  }
});

// Handle server stderr (logs)
serverProcess.stderr.on('data', (data) => {
  const output = data.toString().trim();
  if (output && output.includes('MCP tools and handlers registered successfully')) {
    console.log('🎯 MCP server is ready! Starting tests...\n');
    runTests();
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Server process error:', error);
  testResults.push({ 
    name: 'Server Error', 
    success: false, 
    message: `❌ FAILED - Server error: ${error.message}` 
  });
});

serverProcess.on('close', (code) => {
  console.log(`🔴 Server process exited with code ${code}`);
  if (code !== 0) {
    testResults.push({ 
      name: 'Server Exit', 
      success: false, 
      message: `❌ FAILED - Server exited with code: ${code}` 
    });
  }
  reportResults();
});

const sendMcpMessage = (method, params, description) => {
  return new Promise(resolve => {
    const message = { jsonrpc: '2.0', id: messageId++, method, params };
    console.log(`\n📤 Testing: ${description}`);
    serverProcess.stdin.write(JSON.stringify(message) + '\n');
    setTimeout(resolve, 2000); // Give server time to respond
  });
};

const runTests = async () => {
  console.log('🧪 Running all user route tests via MCP...\n');
  
  for (const test of userRouteTests) {
    currentTest = test;
    await sendMcpMessage('tools/call', test.mcpCall, test.name);
    
    // Wait for response
    await new Promise(resolve => {
      const checkInterval = setInterval(() => {
        if (!currentTest) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
      
      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        if (currentTest) {
          console.log(`⏰ Timeout for: ${currentTest.name}`);
          testResults.push({
            name: currentTest.name,
            success: false,
            message: '❌ FAILED - Timeout waiting for response'
          });
          currentTest = null;
        }
        resolve();
      }, 10000);
    });
  }
  
  console.log('\n🧹 All tests completed. Cleaning up...');
  setTimeout(() => {
    serverProcess.kill();
  }, 3000);
};

const reportResults = () => {
  console.log('\n' + '='.repeat(60));
  console.log('📊 MCP BACKEND USER ROUTES TEST SUMMARY');
  console.log('='.repeat(60));
  
  let passed = 0;
  let failed = 0;
  
  testResults.forEach((result, index) => {
    if (result.success) {
      console.log(`${index + 1}. ✅ ${result.name}`);
      passed++;
    } else {
      console.log(`${index + 1}. ❌ ${result.name}`);
      console.log(`   ${result.message}`);
      failed++;
    }
  });
  
  console.log('\n' + '-'.repeat(60));
  console.log(`📈 RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log(`🎯 SUCCESS RATE: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
  
  if (failed === 0) {
    console.log('\n🎉 EXCELLENT! All user route tests passed via MCP!');
    console.log('✅ 100% Success Rate - Backend is working perfectly!');
    process.exit(0);
  } else {
    console.log('\n❌ Some tests failed. Please review the logs above.');
    process.exit(1);
  }
};

// Timeout for the entire test script
setTimeout(() => {
  if (!serverProcess.killed) {
    console.log('\n⏰ Test timeout reached. Cleaning up...');
    serverProcess.kill();
    reportResults();
  }
}, 120000); // 2 minutes timeout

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
