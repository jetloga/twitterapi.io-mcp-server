import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/**
 * Configuration management module for Twitter API MCP Server
 * Requirements: 3.4, 6.4
 */

/**
 * Configuration object with server settings
 */
export const config = {
  /** API base URL */
  apiHost: process.env.TWITTER_API_HOST || 'https://api.twitterapi.io',

  /** GetXAPI API base URL */
  getxapiHost: process.env.GETXAPI_BASE_URL || 'https://api.getxapi.com',

  /** Documentation directory path */
  docsDir: process.env.TWITTER_DOCS_DIR || path.resolve(__dirname, '../../docs/twitterapi.io'),

  /** List of environment variable names to check for API key (in order of priority) */
  apiKeyEnvVars: ['TWITTERAPI_IO_API_KEY', 'X_API_KEY'],

  /** List of GetXAPI API key environment variables */
  getxapiApiKeyEnvVars: ['GETXAPI_API_KEY'],

  /** List of GetXAPI account environment variables */
  getxapiAccountEnvVars: ['GETXAPI_ACCOUNT'],

  /** Debug mode - enables detailed logging */
  debug: process.env.DEBUG === 'true' || process.env.DEBUG === '1',

  /** Request timeout in milliseconds */
  timeout: parseInt(process.env.TWITTER_API_TIMEOUT, 10) || 30000
}

/**
 * Retrieves the API key from environment variables
 * Checks each variable in apiKeyEnvVars in order and returns the first found
 * 
 * @returns {string|null} The API key if found, null otherwise
 */
export function getApiKey() {
  for (const envVar of config.apiKeyEnvVars) {
    const value = process.env[envVar]
    if (value && value.trim()) {
      return value.trim()
    }
  }
  return null
}

/**
 * Retrieves a GetXAPI API key from environment variables
 *
 * @returns {string|null} The API key if found, null otherwise
 */
export function getGetxapiApiKey() {
  for (const envVar of config.getxapiApiKeyEnvVars) {
    const value = process.env[envVar]
    if (value && value.trim()) {
      return value.trim()
    }
  }
  return null
}

/**
 * Retrieves the connected X account handle for GetXAPI write tools
 *
 * @returns {string|null} The account handle if found, null otherwise
 */
export function getGetxapiAccount() {
  for (const envVar of config.getxapiAccountEnvVars) {
    const value = process.env[envVar]
    if (value && value.trim()) {
      return value.trim()
    }
  }
  return null
}

/**
 * Whether GetXAPI write operations are explicitly enabled
 *
 * @returns {boolean}
 */
export function getxapiActionsEnabled() {
  return String(process.env.GETXAPI_ENABLE_ACTIONS || '').toLowerCase() === 'true'
}
