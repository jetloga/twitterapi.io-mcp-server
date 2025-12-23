import { config, getApiKey } from './config.js'
import { logger } from './logger.js'

/**
 * API Client module for Twitter API MCP Server
 * Handles API calls with proper error handling and timeout support
 * Requirements: 3.1, 3.3, 3.4
 */

/**
 * Error types for API errors
 * @typedef {'NETWORK'|'TIMEOUT'|'AUTH'|'VALIDATION'|'API_ERROR'} ApiErrorType
 */

/**
 * @typedef {Object} ApiError
 * @property {ApiErrorType} type - Error type
 * @property {string} message - Error message
 * @property {number} [status] - HTTP status code if applicable
 * @property {Object} [details] - Additional error details
 */

/**
 * @typedef {Object} ApiResponse
 * @property {number} status - HTTP status code
 * @property {Object} data - Response data
 * @property {Object} [headers] - Response headers
 */

/**
 * Builds a request URL with query parameters from endpoint and arguments
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @param {Object} args - Arguments to include as query parameters
 * @returns {URL} Constructed URL with query parameters
 */
export function buildRequestUrl(endpoint, args) {
  const url = new URL(config.apiHost + endpoint.route)
  
  for (const param of endpoint.params) {
    const value = args[param.name]
    if (value !== undefined && param.in === 'query') {
      // Handle array values - convert to comma-separated string
      if (Array.isArray(value)) {
        url.searchParams.set(param.name, value.join(','))
      } else {
        url.searchParams.set(param.name, String(value))
      }
    }
  }
  
  return url
}

/**
 * Formats an API error into a structured response object
 * 
 * @param {ApiError} error - The error to format
 * @returns {Object} Formatted error response for MCP tool result
 */
export function formatErrorResponse(error) {
  const errorObj = {
    type: error.type,
    message: error.message
  }
  
  if (error.status !== undefined) {
    errorObj.status = error.status
  }
  
  if (error.details) {
    errorObj.details = error.details
  }
  
  return {
    content: [{
      type: 'text',
      text: JSON.stringify({ error: errorObj })
    }],
    isError: true
  }
}

/**
 * Validates required parameters are present in args
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @param {Object} args - Arguments to validate
 * @returns {ApiError|null} Validation error or null if valid
 */
export function validateRequiredParams(endpoint, args) {
  const missingParams = []
  
  for (const param of endpoint.params) {
    if (param.required && (args[param.name] === undefined || args[param.name] === null)) {
      missingParams.push(param.name)
    }
  }
  
  if (missingParams.length > 0) {
    return {
      type: 'VALIDATION',
      message: `Missing required parameter${missingParams.length > 1 ? 's' : ''}: ${missingParams.join(', ')}`,
      details: {
        missingParams,
        reason: 'required'
      }
    }
  }
  
  return null
}

/**
 * Calls the Twitter API with the given endpoint and arguments
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @param {Object} args - Arguments for the API call
 * @param {string} [apiKey] - API key (optional, will use getApiKey() if not provided)
 * @returns {Promise<ApiResponse>} API response
 * @throws {ApiError} On API errors
 */
export async function callApi(endpoint, args, apiKey) {
  // Get API key if not provided
  const key = apiKey || getApiKey()
  
  if (!key) {
    const error = {
      type: 'AUTH',
      message: 'Authentication failed: Missing API key. Set TWITTERAPI_IO_API_KEY or X_API_KEY environment variable.',
      details: { reason: 'missing_api_key' }
    }
    logger.error('API call failed - missing API key', null, { endpoint: endpoint.route })
    throw error
  }
  
  // Validate required parameters
  const validationError = validateRequiredParams(endpoint, args)
  if (validationError) {
    logger.warn('API call validation failed', { 
      endpoint: endpoint.route, 
      error: validationError.message 
    })
    throw validationError
  }
  
  // Build request URL
  const url = buildRequestUrl(endpoint, args)
  
  // Prepare request options
  const headers = {
    'x-api-key': key,
    'content-type': 'application/json'
  }
  
  const fetchOpts = {
    method: endpoint.method,
    headers,
    signal: AbortSignal.timeout(config.timeout)
  }
  
  // Add body for POST requests
  if (endpoint.method === 'POST' && args.body) {
    fetchOpts.body = JSON.stringify(args.body)
  }
  
  logger.debug('Making API request', {
    method: endpoint.method,
    url: url.toString(),
    timeout: config.timeout
  })
  
  let response
  try {
    response = await fetch(url.toString(), fetchOpts)
  } catch (err) {
    // Handle timeout errors
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      const error = {
        type: 'TIMEOUT',
        message: `Request timed out after ${config.timeout}ms`,
        details: {
          timeout: config.timeout,
          endpoint: endpoint.route
        }
      }
      logger.error('API call timed out', err, { endpoint: endpoint.route, timeout: config.timeout })
      throw error
    }
    
    // Handle network errors
    const error = {
      type: 'NETWORK',
      message: `Network error: ${err.message}`,
      details: {
        originalError: err.message,
        endpoint: endpoint.route
      }
    }
    logger.error('API call network error', err, { endpoint: endpoint.route })
    throw error
  }
  
  // Parse response
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text }
  }
  
  // Handle HTTP errors
  if (!response.ok) {
    // Handle auth errors
    if (response.status === 401 || response.status === 403) {
      const error = {
        type: 'AUTH',
        message: `Authentication failed: ${data.message || data.error || 'Invalid or expired API key'}`,
        status: response.status,
        details: { response: data }
      }
      logger.error('API authentication failed', null, { 
        endpoint: endpoint.route, 
        status: response.status 
      })
      throw error
    }
    
    // Handle other API errors
    const error = {
      type: 'API_ERROR',
      message: `API error (${response.status}): ${data.message || data.error || 'Unknown error'}`,
      status: response.status,
      details: { response: data }
    }
    logger.error('API call returned error', null, { 
      endpoint: endpoint.route, 
      status: response.status,
      error: data.message || data.error
    })
    throw error
  }
  
  logger.debug('API request successful', {
    endpoint: endpoint.route,
    status: response.status
  })
  
  return {
    status: response.status,
    data
  }
}

/**
 * Wrapper function that calls the API and formats the response for MCP
 * Catches errors and returns formatted error responses
 * 
 * @param {import('./parser.js').EndpointInfo} endpoint - Endpoint information
 * @param {Object} args - Arguments for the API call
 * @param {string} [apiKey] - API key (optional)
 * @returns {Promise<Object>} MCP tool result
 */
export async function callApiForTool(endpoint, args, apiKey) {
  try {
    const result = await callApi(endpoint, args, apiKey)
    return {
      content: [{ type: 'text', text: JSON.stringify(result) }],
      structuredContent: result
    }
  } catch (error) {
    // If it's already an ApiError, format it
    if (error.type && error.message) {
      return formatErrorResponse(error)
    }
    
    // Unexpected error
    const apiError = {
      type: 'API_ERROR',
      message: `Unexpected error: ${error.message || 'Unknown error'}`,
      details: { originalError: String(error) }
    }
    return formatErrorResponse(apiError)
  }
}
