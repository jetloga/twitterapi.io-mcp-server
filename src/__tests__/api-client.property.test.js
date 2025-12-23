import { describe, it } from 'vitest'
import * as fc from 'fast-check'
import { 
  formatErrorResponse, 
  validateRequiredParams,
  buildRequestUrl 
} from '../lib/api-client.js'

/**
 * Property tests for api-client module
 * Requirements: 3.1, 3.3
 */

// Arbitrary for API error types
const errorTypeArb = fc.constantFrom('NETWORK', 'TIMEOUT', 'AUTH', 'VALIDATION', 'API_ERROR')

// Arbitrary for HTTP status codes
const statusCodeArb = fc.integer({ min: 100, max: 599 })

// Arbitrary for error messages
const messageArb = fc.string({ minLength: 1, maxLength: 200 })

// Arbitrary for error details object
const detailsArb = fc.option(
  fc.record({
    field: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: undefined }),
    reason: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
    endpoint: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined })
  }),
  { nil: undefined }
)

// Arbitrary for a complete API error
const apiErrorArb = fc.record({
  type: errorTypeArb,
  message: messageArb,
  status: fc.option(statusCodeArb, { nil: undefined }),
  details: detailsArb
})

// Arbitrary for parameter names
const paramNameArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,15}$/)

// Arbitrary for a single parameter
const paramArb = fc.record({
  name: paramNameArb,
  in: fc.constantFrom('query', 'path', 'header'),
  description: fc.string({ minLength: 0, maxLength: 50 }),
  required: fc.boolean(),
  schema: fc.record({
    type: fc.constantFrom('string', 'integer', 'number', 'boolean'),
    enum: fc.constant(undefined),
    default: fc.constant(undefined),
    format: fc.constant(undefined)
  })
})

// Arbitrary for an endpoint
const endpointArb = fc.record({
  route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
  method: fc.constantFrom('GET', 'POST'),
  title: fc.string({ minLength: 1, maxLength: 30 }),
  description: fc.string({ minLength: 0, maxLength: 100 }),
  params: fc.array(paramArb, { minLength: 0, maxLength: 5 }),
  requestBodySchema: fc.constant(null),
  responses: fc.constant({}),
  sourceFile: fc.constant('test.md')
})

describe('API Client Property Tests', () => {
  /**
   * **Feature: mcp-server-optimization, Property 3: Error response structure**
   * **Validates: Requirements 3.1**
   * 
   * For any API error (network, timeout, auth, validation),
   * the formatted error response SHALL contain type, message, and status fields.
   */
  describe('Property 3: Error response structure', () => {
    it('should always include type and message in formatted error response', () => {
      fc.assert(
        fc.property(apiErrorArb, (error) => {
          const response = formatErrorResponse(error)
          
          // Response must have content array
          if (!Array.isArray(response.content)) return false
          if (response.content.length !== 1) return false
          
          // Content must be text type
          if (response.content[0].type !== 'text') return false
          
          // Must have isError flag
          if (response.isError !== true) return false
          
          // Parse the error JSON
          let parsed
          try {
            parsed = JSON.parse(response.content[0].text)
          } catch {
            return false
          }
          
          // Must have error object with type and message
          if (!parsed.error) return false
          if (typeof parsed.error.type !== 'string') return false
          if (typeof parsed.error.message !== 'string') return false
          
          // Type must match input
          if (parsed.error.type !== error.type) return false
          
          // Message must match input
          if (parsed.error.message !== error.message) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should include status when provided in error', () => {
      const errorWithStatusArb = fc.record({
        type: errorTypeArb,
        message: messageArb,
        status: statusCodeArb,
        details: detailsArb
      })

      fc.assert(
        fc.property(errorWithStatusArb, (error) => {
          const response = formatErrorResponse(error)
          
          // Parse the error JSON
          let parsed
          try {
            parsed = JSON.parse(response.content[0].text)
          } catch {
            return false
          }
          
          // Status must be present and match
          if (parsed.error.status !== error.status) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should include details when provided in error', () => {
      const errorWithDetailsArb = fc.record({
        type: errorTypeArb,
        message: messageArb,
        status: fc.option(statusCodeArb, { nil: undefined }),
        details: fc.record({
          field: fc.string({ minLength: 1, maxLength: 20 }),
          reason: fc.string({ minLength: 1, maxLength: 50 })
        })
      })

      fc.assert(
        fc.property(errorWithDetailsArb, (error) => {
          const response = formatErrorResponse(error)
          
          // Parse the error JSON
          let parsed
          try {
            parsed = JSON.parse(response.content[0].text)
          } catch {
            return false
          }
          
          // Details must be present
          if (!parsed.error.details) return false
          
          // Details fields must match
          if (parsed.error.details.field !== error.details.field) return false
          if (parsed.error.details.reason !== error.details.reason) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should produce valid JSON in all error responses', () => {
      fc.assert(
        fc.property(apiErrorArb, (error) => {
          const response = formatErrorResponse(error)
          
          // Must be able to parse the text as JSON
          try {
            JSON.parse(response.content[0].text)
            return true
          } catch {
            return false
          }
        }),
        { numRuns: 100 }
      )
    })

    it('should handle all error types consistently', () => {
      const allErrorTypes = ['NETWORK', 'TIMEOUT', 'AUTH', 'VALIDATION', 'API_ERROR']
      
      fc.assert(
        fc.property(
          fc.constantFrom(...allErrorTypes),
          messageArb,
          (type, message) => {
            const error = { type, message }
            const response = formatErrorResponse(error)
            
            // Parse and verify structure
            const parsed = JSON.parse(response.content[0].text)
            
            return parsed.error.type === type &&
                   parsed.error.message === message &&
                   response.isError === true
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * **Feature: mcp-server-optimization, Property 5: Required parameter validation**
   * **Validates: Requirements 3.3**
   * 
   * For any endpoint with required parameters, invoking the tool without those
   * parameters SHALL produce a Zod validation error before any API call is made.
   */
  describe('Property 5: Required parameter validation', () => {
    it('should return validation error when required parameters are missing', () => {
      // Create endpoint with at least one required parameter
      const endpointWithRequiredArb = fc.record({
        route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
        method: fc.constantFrom('GET', 'POST'),
        title: fc.string({ minLength: 1, maxLength: 30 }),
        description: fc.string({ minLength: 0, maxLength: 100 }),
        requiredParamName: paramNameArb,
        requestBodySchema: fc.constant(null),
        responses: fc.constant({}),
        sourceFile: fc.constant('test.md')
      }).map(({ requiredParamName, ...rest }) => ({
        ...rest,
        params: [{
          name: requiredParamName,
          in: 'query',
          description: 'Required param',
          required: true,
          schema: { type: 'string' }
        }]
      }))

      fc.assert(
        fc.property(endpointWithRequiredArb, (endpoint) => {
          // Call with empty args (missing required param)
          const error = validateRequiredParams(endpoint, {})
          
          // Must return a validation error
          if (error === null) return false
          if (error.type !== 'VALIDATION') return false
          if (!error.message.includes('Missing required parameter')) return false
          if (!error.message.includes(endpoint.params[0].name)) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should return null when all required parameters are provided', () => {
      const endpointWithRequiredArb = fc.record({
        route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
        method: fc.constantFrom('GET', 'POST'),
        title: fc.string({ minLength: 1, maxLength: 30 }),
        description: fc.string({ minLength: 0, maxLength: 100 }),
        requiredParamName: paramNameArb,
        paramValue: fc.string({ minLength: 1, maxLength: 50 }),
        requestBodySchema: fc.constant(null),
        responses: fc.constant({}),
        sourceFile: fc.constant('test.md')
      }).map(({ requiredParamName, paramValue, ...rest }) => ({
        endpoint: {
          ...rest,
          params: [{
            name: requiredParamName,
            in: 'query',
            description: 'Required param',
            required: true,
            schema: { type: 'string' }
          }]
        },
        args: { [requiredParamName]: paramValue }
      }))

      fc.assert(
        fc.property(endpointWithRequiredArb, ({ endpoint, args }) => {
          // Call with required param provided
          const error = validateRequiredParams(endpoint, args)
          
          // Must return null (no error)
          return error === null
        }),
        { numRuns: 100 }
      )
    })

    it('should return null when endpoint has no required parameters', () => {
      const endpointWithOptionalOnlyArb = fc.record({
        route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
        method: fc.constantFrom('GET', 'POST'),
        title: fc.string({ minLength: 1, maxLength: 30 }),
        description: fc.string({ minLength: 0, maxLength: 100 }),
        optionalParamName: paramNameArb,
        requestBodySchema: fc.constant(null),
        responses: fc.constant({}),
        sourceFile: fc.constant('test.md')
      }).map(({ optionalParamName, ...rest }) => ({
        ...rest,
        params: [{
          name: optionalParamName,
          in: 'query',
          description: 'Optional param',
          required: false,
          schema: { type: 'string' }
        }]
      }))

      fc.assert(
        fc.property(endpointWithOptionalOnlyArb, (endpoint) => {
          // Call with empty args
          const error = validateRequiredParams(endpoint, {})
          
          // Must return null (no error) since all params are optional
          return error === null
        }),
        { numRuns: 100 }
      )
    })

    it('should list all missing required parameters in error message', () => {
      // Create endpoint with multiple required parameters
      const multiRequiredArb = fc.record({
        route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
        method: fc.constantFrom('GET', 'POST'),
        title: fc.string({ minLength: 1, maxLength: 30 }),
        description: fc.string({ minLength: 0, maxLength: 100 }),
        param1: paramNameArb,
        param2: paramNameArb,
        requestBodySchema: fc.constant(null),
        responses: fc.constant({}),
        sourceFile: fc.constant('test.md')
      }).filter(({ param1, param2 }) => param1 !== param2)
        .map(({ param1, param2, ...rest }) => ({
          ...rest,
          params: [
            { name: param1, in: 'query', description: '', required: true, schema: { type: 'string' } },
            { name: param2, in: 'query', description: '', required: true, schema: { type: 'string' } }
          ]
        }))

      fc.assert(
        fc.property(multiRequiredArb, (endpoint) => {
          // Call with empty args
          const error = validateRequiredParams(endpoint, {})
          
          // Must return validation error
          if (error === null) return false
          if (error.type !== 'VALIDATION') return false
          
          // Error message must include both parameter names
          if (!error.message.includes(endpoint.params[0].name)) return false
          if (!error.message.includes(endpoint.params[1].name)) return false
          
          // Details must list missing params
          if (!error.details || !Array.isArray(error.details.missingParams)) return false
          if (error.details.missingParams.length !== 2) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should validate only missing required params, not optional ones', () => {
      // Create endpoint with mix of required and optional
      const mixedParamsArb = fc.record({
        route: fc.stringMatching(/^\/[a-z][a-z0-9\/]*$/),
        method: fc.constantFrom('GET', 'POST'),
        title: fc.string({ minLength: 1, maxLength: 30 }),
        description: fc.string({ minLength: 0, maxLength: 100 }),
        requiredParam: paramNameArb,
        optionalParam: paramNameArb,
        requiredValue: fc.string({ minLength: 1, maxLength: 50 }),
        requestBodySchema: fc.constant(null),
        responses: fc.constant({}),
        sourceFile: fc.constant('test.md')
      }).filter(({ requiredParam, optionalParam }) => requiredParam !== optionalParam)
        .map(({ requiredParam, optionalParam, requiredValue, ...rest }) => ({
          endpoint: {
            ...rest,
            params: [
              { name: requiredParam, in: 'query', description: '', required: true, schema: { type: 'string' } },
              { name: optionalParam, in: 'query', description: '', required: false, schema: { type: 'string' } }
            ]
          },
          args: { [requiredParam]: requiredValue }
        }))

      fc.assert(
        fc.property(mixedParamsArb, ({ endpoint, args }) => {
          // Call with only required param (optional missing)
          const error = validateRequiredParams(endpoint, args)
          
          // Must return null since required param is provided
          return error === null
        }),
        { numRuns: 100 }
      )
    })
  })
})
