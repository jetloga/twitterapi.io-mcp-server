import fs from 'fs'
import path from 'path'
import { load as loadYaml } from 'js-yaml'
import { logger } from './logger.js'

/**
 * Parser module for Twitter API MCP Server
 * Handles document parsing and endpoint extraction from markdown files
 * Requirements: 2.2, 3.2
 */

/**
 * @typedef {Object} ParamInfo
 * @property {string} name - Parameter name
 * @property {'query'|'path'|'header'} in - Parameter location
 * @property {string} description - Parameter description
 * @property {boolean} required - Whether parameter is required
 * @property {Object} schema - Parameter schema
 * @property {string} schema.type - Parameter type
 * @property {string[]} [schema.enum] - Enum values if applicable
 * @property {*} [schema.default] - Default value
 * @property {string} [schema.format] - Format hint
 */

/**
 * @typedef {Object} EndpointInfo
 * @property {string} route - API path
 * @property {'GET'|'POST'} method - HTTP method
 * @property {string} title - Endpoint title
 * @property {string} description - Endpoint description
 * @property {ParamInfo[]} params - Parameter list
 * @property {Object|null} requestBodySchema - Request body schema if applicable
 * @property {Object} responses - Response definitions
 * @property {string} sourceFile - Source file path
 */

/**
 * Extracts YAML code blocks from markdown content
 * Supports both triple and quadruple backtick fenced blocks
 * 
 * @param {string} markdown - Markdown content
 * @returns {Array<{yaml: string, methodHint: string|null, routeHint: string|null}>} Extracted YAML blocks with hints
 */
export function extractYamlBlocks(markdown) {
  const blocks = []
  
  // Pattern to match yaml code blocks with optional method/route hint
  // Supports: ````yaml, ````yaml GET /path (quadruple backticks first, more specific)
  // Then: ```yaml, ```yaml GET /path (triple backticks)
  // Use quadruple backticks pattern first as it's more specific
  const quadPattern = /````yaml\s*([A-Za-z]+)?\s*(\/[^\n]*)?\n([\s\S]*?)````/g
  const triplePattern = /```yaml\s*([A-Za-z]+)?\s*(\/[^\n]*)?\n([\s\S]*?)```/g
  
  // Track positions to avoid duplicates
  const processedRanges = []
  
  // Process quadruple backticks first (more specific)
  let match
  while ((match = quadPattern.exec(markdown)) !== null) {
    const methodHint = match[1] ? match[1].toUpperCase() : null
    const routeHint = match[2] ? match[2].trim() : null
    const yamlContent = match[3].trim()
    
    if (yamlContent) {
      blocks.push({
        yaml: yamlContent,
        methodHint,
        routeHint
      })
      processedRanges.push({ start: match.index, end: match.index + match[0].length })
    }
  }
  
  // Process triple backticks, skipping any that overlap with quadruple
  while ((match = triplePattern.exec(markdown)) !== null) {
    const start = match.index
    const end = match.index + match[0].length
    
    // Check if this range overlaps with any processed range
    const overlaps = processedRanges.some(range => 
      (start >= range.start && start < range.end) ||
      (end > range.start && end <= range.end)
    )
    
    if (overlaps) continue
    
    const methodHint = match[1] ? match[1].toUpperCase() : null
    const routeHint = match[2] ? match[2].trim() : null
    const yamlContent = match[3].trim()
    
    if (yamlContent) {
      blocks.push({
        yaml: yamlContent,
        methodHint,
        routeHint
      })
    }
  }
  
  return blocks
}

/**
 * Parses OpenAPI YAML content and extracts endpoint information
 * 
 * @param {string} yamlContent - YAML string to parse
 * @param {string|null} [methodHint] - HTTP method hint from code fence
 * @param {string|null} [routeHint] - Route hint from code fence
 * @returns {EndpointInfo|null} Parsed endpoint info or null if invalid
 */
export function parseOpenApiYaml(yamlContent, methodHint = null, routeHint = null) {
  let doc
  try {
    doc = loadYaml(yamlContent)
  } catch (err) {
    // Return null for invalid YAML, caller will handle logging
    return null
  }
  
  if (!doc || typeof doc !== 'object') {
    return null
  }
  
  // Must have paths to be a valid OpenAPI spec
  if (!doc.paths || typeof doc.paths !== 'object') {
    return null
  }
  
  const routes = Object.keys(doc.paths)
  if (routes.length === 0) {
    return null
  }
  
  // Use the first route (typically there's only one per file)
  const route = routes[0]
  const pathObj = doc.paths[route]
  
  if (!pathObj || typeof pathObj !== 'object') {
    return null
  }
  
  // Find the HTTP method
  const methods = Object.keys(pathObj).filter(m => 
    ['get', 'post', 'put', 'delete', 'patch'].includes(m.toLowerCase())
  )
  
  if (methods.length === 0) {
    return null
  }
  
  const method = methods[0].toUpperCase()
  const endpoint = pathObj[methods[0]]
  
  if (!endpoint || typeof endpoint !== 'object') {
    return null
  }
  
  // Extract parameters
  const params = (endpoint.parameters || []).map(p => ({
    name: p.name || '',
    in: p.in || 'query',
    description: p.description || '',
    required: Boolean(p.required),
    schema: {
      type: p.schema?.type || 'string',
      enum: p.schema?.enum,
      default: p.schema?.default,
      format: p.schema?.format,
      items: p.schema?.items
    }
  }))
  
  // Extract request body schema for POST requests
  const requestBodySchema = 
    endpoint.requestBody?.content?.['application/json']?.schema || null
  
  // Extract responses
  const responses = endpoint.responses || {}
  
  return {
    route,
    method,
    title: '', // Will be set by caller from markdown title
    description: endpoint.description || '',
    params,
    requestBodySchema,
    responses,
    sourceFile: '' // Will be set by caller
  }
}

/**
 * Extracts the title from markdown content (first H1 heading)
 * 
 * @param {string} markdown - Markdown content
 * @returns {string|null} Title or null if not found
 */
function extractTitle(markdown) {
  const match = markdown.match(/^#\s+(.+)\s*$/m)
  return match ? match[1].trim() : null
}

/**
 * Safely reads a file, returning null on error
 * 
 * @param {string} filePath - Path to file
 * @returns {string|null} File content or null on error
 */
function readFileSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf-8')
  } catch {
    return null
  }
}

/**
 * Scans a documentation directory and extracts all endpoint definitions
 * Handles parsing errors gracefully, continuing on invalid YAML
 * 
 * @param {string} docsDir - Path to documentation directory
 * @returns {EndpointInfo[]} Array of parsed endpoint information
 */
export function parseEndpointDocs(docsDir) {
  const endpoints = []
  const endpointDir = path.join(docsDir, 'api-reference/endpoint')
  
  // Check if directory exists
  if (!fs.existsSync(endpointDir)) {
    logger.warn('Endpoint documentation directory not found', { path: endpointDir })
    return endpoints
  }
  
  let files
  try {
    files = fs.readdirSync(endpointDir)
  } catch (err) {
    logger.error('Failed to read endpoint directory', err, { path: endpointDir })
    return endpoints
  }
  
  for (const file of files) {
    // Only process markdown files
    if (!file.endsWith('.md')) {
      continue
    }
    
    const filePath = path.join(endpointDir, file)
    const content = readFileSafe(filePath)
    
    if (!content) {
      logger.warn('Failed to read endpoint file', { file })
      continue
    }
    
    const title = extractTitle(content)
    const yamlBlocks = extractYamlBlocks(content)
    
    for (const block of yamlBlocks) {
      const endpoint = parseOpenApiYaml(block.yaml, block.methodHint, block.routeHint)
      
      if (endpoint) {
        endpoint.title = title || ''
        endpoint.sourceFile = filePath
        endpoints.push(endpoint)
        logger.debug('Parsed endpoint', { 
          route: endpoint.route, 
          method: endpoint.method,
          file 
        })
      } else {
        // Log warning but continue processing other blocks/files (Requirement 3.2)
        logger.warn('Failed to parse YAML block', { file })
      }
    }
  }
  
  logger.info('Endpoint parsing complete', { 
    totalEndpoints: endpoints.length,
    docsDir 
  })
  
  return endpoints
}
