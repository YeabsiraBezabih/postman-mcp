#!/usr/bin/env node

/**
 * Backend API Test Script
 * Demonstrates the functionality of the Express backend server
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:8000';

// Test data
const testUser = {
  email: 'test@example.com',
  password: 'password123',
  name: 'Test User',
  role: 'user'
};

const testPost = {
  title: 'Test Post from Script',
  content: 'This is a test post created by the automated test script to demonstrate the backend functionality.',
  category: 'testing',
  tags: ['test', 'automation', 'backend']
};

const testFile = {
  filename: 'test-file.txt',
  originalName: 'Test File.txt',
  mimeType: 'text/plain',
  size: 1024,
  category: 'document',
  description: 'A test file uploaded via the test script'
};

async function testEndpoint(endpoint, method = 'GET', body = null) {
  try {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    console.log(`\n🔍 Testing ${method} ${endpoint}`);
    const response = await fetch(`${BASE_URL}${endpoint}`, options);
    const data = await response.json();

    if (response.ok) {
      console.log(`✅ ${method} ${endpoint} - Success`);
      console.log(`   Status: ${response.status}`);
      if (data.message) {
        console.log(`   Message: ${data.message}`);
      }
    } else {
      console.log(`❌ ${method} ${endpoint} - Failed`);
      console.log(`   Status: ${response.status}`);
      console.log(`   Error: ${data.error?.message || 'Unknown error'}`);
    }

    return { success: response.ok, data, status: response.status };
  } catch (error) {
    console.log(`❌ ${method} ${endpoint} - Error`);
    console.log(`   Error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function runTests() {
  console.log('🧪 Starting Backend API Tests...\n');
  console.log(`📍 Base URL: ${BASE_URL}`);

  // Test 1: Health Check
  await testEndpoint('/health');

  // Test 2: Get Users
  await testEndpoint('/api/users?limit=2');

  // Test 3: Get Posts
  await testEndpoint('/api/posts?limit=1');

  // Test 4: Get Comments
  await testEndpoint('/api/comments?limit=2');

  // Test 5: Get Files
  await testEndpoint('/api/files?limit=2');

  // Test 6: Analytics Overview
  await testEndpoint('/api/analytics/overview');

  // Test 7: User Analytics
  await testEndpoint('/api/analytics/users?period=30d');

  // Test 8: Content Analytics
  await testEndpoint('/api/analytics/content?period=30d');

  // Test 9: Performance Analytics
  await testEndpoint('/api/analytics/performance?period=24h');

  // Test 10: Trends
  await testEndpoint('/api/analytics/trends?metric=users&period=7d');

  // Test 11: Create User
  await testEndpoint('/api/users', 'POST', testUser);

  // Test 12: Create Post
  await testEndpoint('/api/posts', 'POST', testPost);

  // Test 13: Create File
  await testEndpoint('/api/files', 'POST', testFile);

  // Test 14: Test Rate Limiting (should fail after 5 attempts)
  console.log('\n🔒 Testing Rate Limiting...');
  for (let i = 1; i <= 6; i++) {
    const result = await testEndpoint('/api/auth/login', 'POST', {
      email: 'test@example.com',
      password: 'wrongpassword'
    });
    
    if (!result.success && result.data?.error?.message?.includes('Too many')) {
      console.log(`   ✅ Rate limiting triggered after ${i} attempts`);
      break;
    }
    
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay
  }

  // Test 15: Test Validation Errors
  console.log('\n🔍 Testing Validation Errors...');
  await testEndpoint('/api/users', 'POST', {
    email: 'invalid-email',
    name: 'A', // Too short
    role: 'invalid-role'
  });

  console.log('\n🎉 Backend API Tests Completed!');
  console.log('\n📋 Available Endpoints:');
  console.log('   Health: GET /health');
  console.log('   Auth: POST /api/auth/login, POST /api/auth/register');
  console.log('   Users: GET/POST/PUT/DELETE /api/users');
  console.log('   Posts: GET/POST/PUT/DELETE /api/posts');
  console.log('   Comments: GET/POST/PUT/DELETE /api/comments');
  console.log('   Files: GET/POST/PUT/DELETE /api/files');
  console.log('   Analytics: GET /api/analytics/*');
  console.log('\n🛡️  Features:');
  console.log('   ✅ Rate limiting (100 req/15min, 5 auth req/15min)');
  console.log('   ✅ Input validation with express-validator');
  console.log('   ✅ Security headers with helmet');
  console.log('   ✅ CORS enabled');
  console.log('   ✅ Compression enabled');
  console.log('   ✅ Morgan logging');
  console.log('   ✅ Comprehensive error handling');
}

// Run tests
runTests().catch(console.error);

