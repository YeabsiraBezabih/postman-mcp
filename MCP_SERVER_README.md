# MCP Postman Server

This is a Model Context Protocol (MCP) server that provides Postman-like functionality for AI assistants.

## Quick Start

### 1. Build the server
```bash
npm run build:simple
```

### 2. Run the server
```bash
npm run start:simple
```

### 3. For development
```bash
npm run dev:simple
```

## MCP Configuration

To use this server with an MCP client, add this to your MCP configuration:

```json
{
  "mcpServers": {
    "postman": {
      "command": "node",
      "args": ["dist/index-simple.js"],
      "env": {}
    }
  }
}
```

## Available Tools

The server provides the following MCP tools:

1. **import-openapi** - Import OpenAPI specification and generate test templates
2. **list-test-files** - List test configuration files with optional filtering
3. **get-test-file** - Load a specific test configuration file
4. **execute-test** - Execute a test configuration file
5. **create-test** - Create a new test configuration file

## Testing

The server runs on stdio transport and is designed to be integrated with MCP clients like:
- Claude Desktop
- Other MCP-compatible AI assistants

## Architecture

This is a simplified version that focuses on core MCP functionality. The full version includes:
- Comprehensive error handling
- Workflow orchestration
- Performance monitoring
- Advanced validation
- Rate limiting

## Troubleshooting

If you encounter issues:
1. Ensure Node.js 18+ is installed
2. Check that all dependencies are installed (`npm install`)
3. Verify the server builds successfully (`npm run build:simple`)
4. Check MCP client logs for connection errors
