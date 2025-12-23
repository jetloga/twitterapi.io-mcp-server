import { z } from 'zod'
import { logger } from './logger.js'

/**
 * Schema Builder module for Twitter API MCP Server
 * Handles Zod schema generation and tool definition creation
 * Requirements: 4.1, 4.2, 4.3, 5.1, 5.2, 5.3, 5.4
 */

// Track generated tool names for duplicate detection
const generatedNames = new Map()

/**
 * Resets the name tracking (useful for testing)
 */
export function resetNameTracking() {
  generatedNames.clear()
}

/**
 * Builds a tool name from an endpoint following twitter_{resource}_{action} convention
 * Handles duplicate names by appending numeric suffixes
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @returns {string} Generated tool name
 */
export function buildToolName(endpoint) {
  const { route, method, title } = endpoint
  
  // Parse route to extract resource and action
  // Route format: /twitter/{resource}/{action} or /twitter/{resource}
  const parts = route.split('/').filter(Boolean)
  
  let baseName
  if (parts.length >= 2 && parts[0] === 'twitter') {
    const resource = parts[1]
    const action = parts.slice(2).join('_') || method.toLowerCase()
    baseName = `twitter_${resource}_${action}`
  } else if (parts.length >= 1) {
    // Fallback for non-standard routes
    const resource = parts[0]
    const action = parts.slice(1).join('_') || method.toLowerCase()
    baseName = `twitter_${resource}_${action}`
  } else {
    // Last resort: use title
    baseName = `twitter_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
  }
  
  // Normalize: lowercase, replace non-alphanumeric with underscore, collapse multiple underscores
  baseName = baseName.toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  
  // Handle duplicates
  let finalName = baseName
  const count = generatedNames.get(baseName) || 0
  
  if (count > 0) {
    finalName = `${baseName}_${count}`
    logger.warn('Duplicate tool name detected, appending suffix', { 
      originalName: baseName, 
      newName: finalName 
    })
  }
  
  generatedNames.set(baseName, count + 1)
  
  return finalName
}

/**
 * Converts an OpenAPI parameter schema to a Zod schema
 * Handles enum constraints, required fields, and array parameters
 * 
 * @param {import('./parser.js').ParamInfo[]} params - Parameter definitions
 * @returns {z.ZodObject} Zod schema object
 */
export function buildZodSchema(params) {
  const shape = {}
  
  for (const param of params) {
    let fieldSchema = buildFieldSchema(param.schema)
    
    // Add description
    if (param.description) {
      fieldSchema = fieldSchema.describe(param.description)
    }
    
    // Handle required vs optional
    if (!param.required) {
      fieldSchema = fieldSchema.optional()
    }
    
    shape[param.name] = fieldSchema
  }
  
  return z.object(shape)
}

/**
 * Builds a Zod schema for a single field based on its OpenAPI schema
 * 
 * @param {Object} schema - OpenAPI schema definition
 * @returns {z.ZodTypeAny} Zod schema for the field
 */
function buildFieldSchema(schema) {
  const { type, enum: enumValues, format, items } = schema || {}
  
  // Handle enum constraints (Requirement 5.2)
  if (enumValues && Array.isArray(enumValues) && enumValues.length > 0) {
    return z.enum(enumValues)
  }
  
  // Handle array type (Requirement 5.4)
  if (type === 'array') {
    const itemSchema = items ? buildFieldSchema(items) : z.string()
    // Accept both array and comma-separated string
    return z.union([
      z.array(itemSchema),
      z.string().transform(val => val.split(',').map(s => s.trim()))
    ])
  }
  
  // Handle basic types
  switch (type) {
    case 'integer':
    case 'number':
      return z.coerce.number()
    case 'boolean':
      return z.coerce.boolean()
    case 'string':
    default:
      return z.string()
  }
}

/**
 * Builds a complete tool definition from an endpoint
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @returns {Object} Tool definition with name, description, inputSchema, annotations, and endpoint
 */
export function buildToolDefinition(endpoint) {
  const name = buildToolName(endpoint)
  const description = buildDescription(endpoint)
  const inputSchema = buildZodSchema(endpoint.params)
  
  // Determine hints based on HTTP method
  const isReadOnly = endpoint.method === 'GET'
  const isDestructive = ['DELETE', 'PUT'].includes(endpoint.method)
  
  return {
    name,
    description,
    inputSchema,
    annotations: {
      title: endpoint.title || name,
      readOnlyHint: isReadOnly,
      destructiveHint: isDestructive
    },
    endpoint
  }
}

/**
 * Builds a description string for a tool
 * Includes HTTP method, endpoint path, and parameter summary (Requirement 4.3)
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @returns {string} Tool description
 */
function buildDescription(endpoint) {
  const { method, route, description, params } = endpoint
  
  const parts = []
  
  // Add HTTP method and route
  parts.push(`${method} ${route}`)
  
  // Add original description if available
  if (description) {
    parts.push(description)
  }
  
  // Add parameter summary
  if (params && params.length > 0) {
    const requiredParams = params.filter(p => p.required).map(p => p.name)
    const optionalParams = params.filter(p => !p.required).map(p => p.name)
    
    if (requiredParams.length > 0) {
      parts.push(`Required: ${requiredParams.join(', ')}`)
    }
    if (optionalParams.length > 0) {
      parts.push(`Optional: ${optionalParams.join(', ')}`)
    }
  }
  
  return parts.join('\n\n')
}

/**
 * Builds tool definitions for multiple endpoints
 * Handles duplicate name detection across all endpoints
 * 
 * @param {import('./parser.js').EndpointInfo[]} endpoints - Array of endpoint information
 * @returns {Object[]} Array of tool definitions
 */
export function buildToolDefinitions(endpoints) {
  // Reset name tracking for fresh batch
  resetNameTracking()
  
  return endpoints.map(endpoint => buildToolDefinition(endpoint))
}
