import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

// Import modular components
import { config, getApiKey } from './lib/config.js'
import { logger } from './lib/logger.js'
import { parseEndpointDocs } from './lib/parser.js'
import { buildToolDefinitions } from './lib/schema-builder.js'
import { callApiForTool } from './lib/api-client.js'
import { registerGetxapiTools } from './lib/getxapi-client.js'

/**
 * Twitter API MCP Server
 * Requirements: 1.1, 1.2, 6.1, 6.2
 */

/**
 * Sanitizes parameters for logging by masking sensitive values
 * @param {Object} args - Arguments to sanitize
 * @returns {Object} Sanitized arguments
 */
function sanitizeParamsForLogging(args) {
  if (!args || typeof args !== 'object') {
    return args
  }
  
  const sanitized = { ...args }
  const sensitiveKeys = ['api_key', 'apiKey', 'token', 'password', 'secret']
  
  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***'
    }
  }
  
  return sanitized
}

/**
 * Registers all tools from endpoint definitions with the MCP server
 * Uses the new server.registerTool() API
 * 
 * @param {McpServer} server - MCP server instance
 * @param {Object[]} toolDefinitions - Array of tool definitions
 * @returns {string[]} Array of registered tool names
 */
export function registerTools(server, toolDefinitions) {
  const registeredNames = []
  
  for (const toolDef of toolDefinitions) {
    const { name, description, inputSchema, annotations, endpoint } = toolDef
    
    // Use new server.registerTool() API (Requirement 1.1, 1.2)
    server.registerTool(
      name,
      {
        title: annotations.title,
        description: description,
        inputSchema: inputSchema,
        annotations: {
          readOnlyHint: annotations.readOnlyHint,
          destructiveHint: annotations.destructiveHint
        }
      },
      async (args, extra) => {
        // Log tool invocation with sanitized parameters (Requirement 6.2)
        logger.info('Tool invoked', {
          tool: name,
          params: sanitizeParamsForLogging(args)
        })
        
        const result = await callApiForTool(endpoint, args || {})
        
        // Log response status
        logger.debug('Tool execution complete', {
          tool: name,
          isError: result.isError || false
        })
        
        return result
      }
    )
    
    registeredNames.push(name)
  }
  
  return registeredNames
}

/**
 * Main entry point for the MCP server
 */
async function main() {
  const server = new McpServer(
    {
      name: 'twitterapi-io-mcp',
      version: '0.1.0'
    },
    {
      capabilities: {
        tools: {}
      }
    }
  )

  // Parse endpoint documentation
  logger.debug('Parsing endpoint documentation', { docsDir: config.docsDir })
  const endpoints = parseEndpointDocs(config.docsDir)
  
  // Build tool definitions
  const toolDefinitions = buildToolDefinitions(endpoints)
  
  // Register tools with the server
  const registeredNames = registerTools(server, toolDefinitions)
  const getxapiToolNames = registerGetxapiTools(server)

  // Log startup information (Requirement 6.1)
  logger.info('MCP Server started', {
    toolCount: registeredNames.length + getxapiToolNames.length,
    tools: [...registeredNames, ...getxapiToolNames]
  })

  // Connect to transport
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch(err => {
  logger.error('Server startup failed', err)
  process.exit(1)
})
