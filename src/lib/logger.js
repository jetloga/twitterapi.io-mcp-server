import { config } from './config.js'

/**
 * Logger module for Twitter API MCP Server
 * Outputs to stderr for MCP compatibility
 * Requirements: 6.1, 6.2, 6.3, 6.4
 */

/**
 * Formats a log message with timestamp and optional metadata
 * @param {string} level - Log level (INFO, WARN, ERROR, DEBUG)
 * @param {string} message - Log message
 * @param {object} [meta] - Optional metadata object
 * @returns {string} Formatted log string
 */
function formatMessage(level, message, meta) {
  const timestamp = new Date().toISOString()
  const metaStr = meta ? ` ${JSON.stringify(meta)}` : ''
  return `[${timestamp}] [${level}] ${message}${metaStr}`
}

/**
 * Logger object with info, warn, error, and debug methods
 * All output goes to stderr for MCP compatibility
 */
export const logger = {
  /**
   * Log an info message
   * @param {string} message - The message to log
   * @param {object} [meta] - Optional metadata
   */
  info(message, meta) {
    console.error(formatMessage('INFO', message, meta))
  },

  /**
   * Log a warning message
   * @param {string} message - The message to log
   * @param {object} [meta] - Optional metadata
   */
  warn(message, meta) {
    console.error(formatMessage('WARN', message, meta))
  },

  /**
   * Log an error message with optional error object
   * @param {string} message - The message to log
   * @param {Error} [error] - Optional error object for stack trace
   * @param {object} [meta] - Optional metadata
   */
  error(message, error, meta) {
    const combinedMeta = { ...meta }
    if (error) {
      combinedMeta.errorMessage = error.message
      combinedMeta.stack = error.stack
    }
    console.error(formatMessage('ERROR', message, Object.keys(combinedMeta).length > 0 ? combinedMeta : undefined))
  },

  /**
   * Log a debug message (only when debug mode is enabled)
   * @param {string} message - The message to log
   * @param {object} [meta] - Optional metadata
   */
  debug(message, meta) {
    if (config.debug) {
      console.error(formatMessage('DEBUG', message, meta))
    }
  }
}
