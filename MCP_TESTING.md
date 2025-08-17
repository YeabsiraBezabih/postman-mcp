# MCP Server Testing Guide

This guide explains how to test your MCP (Model Context Protocol) server to ensure it's working correctly.

## 🚀 Quick Start

### 1. Build the Server
First, make sure your server is built:
```bash
npm run build
```

### 2. Run the Simple Test
Test the MCP server with a simple script:
```bash
npm run test:mcp
```

### 3. Run the Full Test Suite
For comprehensive testing:
```bash
npm run test:mcp:full
```

## 📋 What the Tests Do

### Simple Test (`test-mcp-simple.js`)
- Starts the MCP server
- Tests `tools/list` method
- Tests `tools/call` for `import-openapi`
- Tests `tools/call` for `list-test-files`
- Tests `tools/call` for `create-test`
- Tests invalid tool handling
- Automatically cleans up

### Full Test (`test-mcp.js`)
- More comprehensive testing framework
- Better error handling and reporting
- Detailed test results
- Configurable test parameters

## 🧪 Test Coverage

The tests verify:

1. **Server Startup**: Ensures the server starts correctly
2. **MCP Protocol**: Tests JSON-RPC 2.0 message handling
3. **Tool Listing**: Verifies `tools/list` returns available tools
4. **Tool Execution**: Tests each available MCP tool:
   - `import-openapi`
   - `list-test-files`
   - `get-test-file`
   - `execute-test`
   - `create-test`
5. **Error Handling**: Tests invalid tool calls
6. **Response Format**: Verifies proper JSON-RPC responses

## 🔧 Manual Testing

You can also test the server manually:

### Start the Server
```bash
npm run start:simple
```

### Send MCP Messages
The server expects JSON-RPC 2.0 messages on stdin. Example:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list",
  "params": {}
}
```

## 📊 Expected Results

### Successful Test Run
```
🧪 Starting Simple MCP Server Test...

🚀 Starting server from: D:\portfolio projects\postman-mcp\dist\index-simple.js
📤 Testing MCP tools/list...
📥 Server response: {"jsonrpc":"2.0","id":1,"result":{"tools":[...]}}
✅ Success response received

📤 Testing MCP tools/call import-openapi...
📥 Server response: {"jsonrpc":"2.0","id":2,"result":{"content":[...]}}
✅ Success response received

📤 Testing MCP tools/call list-test-files...
📥 Server response: {"jsonrpc":"2.0","id":3,"result":{"content":[...]}}
✅ Success response received

📤 Testing MCP tools/call create-test...
📥 Server response: {"jsonrpc":"2.0","id":4,"result":{"content":[...]}}
✅ Success response received

📤 Testing invalid tool call...
📥 Server response: {"jsonrpc":"2.0","id":5,"result":{"content":[...]}}
✅ Success response received

🧹 Test completed. Cleaning up...
```

## 🚨 Troubleshooting

### Server Won't Start
- Check if `dist/index-simple.js` exists
- Run `npm run build` first
- Verify Node.js is installed and accessible

### No Responses
- Server might be hanging on startup
- Check for error messages in stderr
- Verify the server process is running

### Invalid JSON Responses
- Check server implementation
- Verify MCP protocol compliance
- Look for syntax errors in server code

### Permission Issues
- Ensure you have write permissions in the project directory
- Check if any antivirus software is blocking the process

## 🔍 Debug Mode

For detailed debugging, you can modify the test scripts to:
- Add more logging
- Increase timeouts
- Test specific MCP methods
- Validate response schemas

## 📚 MCP Protocol Reference

The server implements the MCP protocol with these methods:
- `tools/list` - List available tools
- `tools/call` - Execute a specific tool
- `tools/call` with tool-specific arguments

Each tool has its own input schema and expected output format.

## 🎯 Next Steps

After successful testing:
1. Integrate with your MCP client
2. Configure client-side MCP settings
3. Test real-world API scenarios
4. Implement additional MCP tools as needed
