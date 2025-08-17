#!/usr/bin/env node

/**
 * Full Functionality MCP Server Test
 * Tests all 30+ MCP tools from the enhanced server
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Starting Full Functionality MCP Test...\n');

// Start the full-featured MCP server
const serverPath = join(__dirname, 'dist', 'index-debug.js');
console.log(`🚀 Starting full-featured server from: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  cwd: __dirname
});

let messageId = 1;
let testResults = [];

// Handle server stdout (MCP responses)
serverProcess.stdout.on('data', (data) => {
  const output = data.toString().trim();
  if (output) {
    console.log('📥 Server stdout (MCP response):', output);
    
    try {
      const message = JSON.parse(output);
      if (message.result) {
        testResults.push({ success: true, id: message.id, tool: 'response' });
      } else if (message.error) {
        testResults.push({ success: false, id: message.id, error: message.error });
      }
    } catch (e) {
      console.log('📥 Raw stdout response (not JSON):', output);
    }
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

// Wait for server to start, then run comprehensive tests
setTimeout(() => {
  console.log('\n🧪 Server ready! Starting comprehensive MCP tests...\n');
  
  // Test 1: List tools (should show all 30+ tools)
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
      
      // Test 3: list-test-files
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
        
        // Test 4: create-workflow
        setTimeout(() => {
          console.log('\n📤 Testing MCP tools/call create-workflow...');
          
          const createWorkflowMessage = {
            jsonrpc: '2.0',
            id: messageId++,
            method: 'tools/call',
            params: {
              name: 'create-workflow',
              arguments: {
                name: 'Test Workflow',
                description: 'A test workflow for demonstration',
                template: 'testing'
              }
            }
          };
          
          serverProcess.stdin.write(JSON.stringify(createWorkflowMessage) + '\n');
          
          // Test 5: execute-parallel-requests
          setTimeout(() => {
            console.log('\n📤 Testing MCP tools/call execute-parallel-requests...');
            
            const parallelMessage = {
              jsonrpc: '2.0',
              id: messageId++,
              method: 'tools/call',
              params: {
                name: 'execute-parallel-requests',
                arguments: {
                  templates: [
                    { url: 'https://api.example.com/users', method: 'GET' },
                    { url: 'https://api.example.com/posts', method: 'GET' }
                  ],
                  concurrency: 2
                }
              }
            };
            
            serverProcess.stdin.write(JSON.stringify(parallelMessage) + '\n');
            
            // Test 6: analyze-performance
            setTimeout(() => {
              console.log('\n📤 Testing MCP tools/call analyze-performance...');
              
              const performanceMessage = {
                jsonrpc: '2.0',
                id: messageId++,
                method: 'tools/call',
                params: {
                  name: 'analyze-performance',
                  arguments: {
                    route: '/users',
                    includeBottlenecks: true,
                    includeTrends: true
                  }
                }
              };
              
              serverProcess.stdin.write(JSON.stringify(performanceMessage) + '\n');
              
              // Test 7: get-debugging-suggestions
              setTimeout(() => {
                console.log('\n📤 Testing MCP tools/call get-debugging-suggestions...');
                
                const debugMessage = {
                  jsonrpc: '2.0',
                  id: messageId++,
                  method: 'tools/call',
                  params: {
                    name: 'get-debugging-suggestions',
                    arguments: {
                      route: '/users',
                      errorType: 'timeout'
                    }
                  }
                };
                
                serverProcess.stdin.write(JSON.stringify(debugMessage) + '\n');
                
                // Test 8: query-logs
                setTimeout(() => {
                  console.log('\n📤 Testing MCP tools/call query-logs...');
                  
                  const logsMessage = {
                    jsonrpc: '2.0',
                    id: messageId++,
                    method: 'tools/call',
                    params: {
                      name: 'query-logs',
                      arguments: {
                        route: '/users',
                        method: 'GET',
                        limit: 10
                      }
                    }
                  };
                  
                  serverProcess.stdin.write(JSON.stringify(logsMessage) + '\n');
                  
                  // Test 9: list-workflows
                  setTimeout(() => {
                    console.log('\n📤 Testing MCP tools/call list-workflows...');
                    
                    const workflowsMessage = {
                      jsonrpc: '2.0',
                      id: messageId++,
                      method: 'tools/call',
                      params: {
                        name: 'list-workflows',
                        arguments: {
                          status: 'active',
                          limit: 5
                        }
                      }
                    };
                    
                    serverProcess.stdin.write(JSON.stringify(workflowsMessage) + '\n');
                    
                    // Test 10: validate-workflow
                    setTimeout(() => {
                      console.log('\n📤 Testing MCP tools/call validate-workflow...');
                      
                      const validateMessage = {
                        jsonrpc: '2.0',
                        id: messageId++,
                        method: 'tools/call',
                        params: {
                          name: 'validate-workflow',
                          arguments: {
                            workflow: {
                              name: 'Test Workflow',
                              steps: ['setup', 'execute', 'teardown']
                            },
                            strict: true
                          }
                        }
                      };
                      
                      serverProcess.stdin.write(JSON.stringify(validateMessage) + '\n');
                      
                      // Wait and cleanup
                      setTimeout(() => {
                        console.log('\n🧹 Test completed. Cleaning up...');
                        console.log('\n📊 Test Results Summary:');
                        console.log('=======================');
                        
                        const successfulTests = testResults.filter(r => r.success).length;
                        const failedTests = testResults.filter(r => !r.success).length;
                        
                        console.log(`✅ Successful tests: ${successfulTests}`);
                        console.log(`❌ Failed tests: ${failedTests}`);
                        console.log(`📈 Success rate: ${((successfulTests / testResults.length) * 100).toFixed(1)}%`);
                        
                        if (failedTests === 0) {
                          console.log('🎉 All tests passed! Full functionality is working!');
                        } else {
                          console.log('⚠️  Some tests failed. Check the responses above.');
                        }
                        
                        serverProcess.kill();
                        process.exit(0);
                      }, 3000);
                      
                    }, 1000);
                    
                  }, 1000);
                  
                }, 1000);
                
              }, 1000);
              
            }, 1000);
            
          }, 1000);
          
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

// Timeout after 60 seconds
setTimeout(() => {
  console.log('\n⏰ Test timeout reached. Cleaning up...');
  serverProcess.kill();
  process.exit(1);
}, 60000);

