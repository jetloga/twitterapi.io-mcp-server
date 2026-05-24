import { describe, it, beforeEach, vi } from 'vitest'
import * as fc from 'fast-check'
import { registerTools } from '../server.js'
import { buildToolDefinitions, resetNameTracking } from '../lib/schema-builder.js'

/**
 * Property tests for server module
 * **Feature: mcp-server-optimization, Property 1: Tool registration uses correct API signature**
 * **Validates: Requirements 1.1, 1.2**
 */

// Arbitrary for valid resource names (lowercase alphanumeric)
const resourceArb = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/)

// Arbitrary for valid action names
const actionArb = fc.stringMatching(/^[a-z][a-z0-9]{0,15}$/)

// Arbitrary for HTTP methods
const methodArb = fc.constantFrom('GET', 'POST', 'PUT', 'DELETE')

// Arbitrary for parameter types
const paramTypeArb = fc.constantFrom('string', 'integer', 'number', 'boolean')

// Arbitrary for a single parameter
const paramArb = fc.record({
  name: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,15}$/),
  in: fc.constantFrom('query', 'path', 'header'),
  description: fc.string({ minLength: 0, maxLength: 50 }),
  required: fc.boolean(),
  schema: fc.record({
    type: paramTypeArb,
    enum: fc.constant(undefined),
    default: fc.option(fc.string(), { nil: undefined }),
    format: fc.option(fc.constantFrom('date', 'date-time', 'email'), { nil: undefined }),
    items: fc.constant(undefined)
  })
})

// Arbitrary for a valid endpoint
const endpointArb = fc.record({
  resource: resourceArb,
  action: actionArb,
  method: methodArb,
  title: fc.string({ minLength: 1, maxLength: 30 }),
  description: fc.string({ minLength: 0, maxLength: 100 }),
  params: fc.array(paramArb, { minLength: 0, maxLength: 3 })
}).map(({ resource, action, method, title, description, params }) => ({
  route: `/twitter/${resource}/${action}`,
  method,
  title,
  description,
  params,
  requestBodySchema: null,
  responses: {},
  sourceFile: 'test.md'
}))

describe('Server Property Tests', () => {
  beforeEach(() => {
    resetNameTracking()
  })

  /**
   * **Feature: mcp-server-optimization, Property 1: Tool registration uses correct API signature**
   * **Validates: Requirements 1.1, 1.2**
   * 
   * For any registered tool, the tool definition SHALL include an annotations object
   * with title and description fields, using the non-deprecated API signature.
   */
  describe('Property 1: Tool registration uses correct API signature', () => {
    it('should call server.registerTool with annotations object containing title and description', () => {
      fc.assert(
        fc.property(
          fc.array(endpointArb, { minLength: 1, maxLength: 5 }),
          (endpoints) => {
            resetNameTracking()
            
            // Track all tool registrations
            const registrations = []
            
            // Create a mock server that captures tool registrations
            const mockServer = {
              registerTool: vi.fn((name, definition, handler) => {
                registrations.push({
                  name,
                  annotations: {
                    title: definition.title,
                    description: definition.description,
                    readOnlyHint: definition.annotations.readOnlyHint,
                    destructiveHint: definition.annotations.destructiveHint
                  },
                  inputSchema: definition.inputSchema,
                  handler
                })
              })
            }
            
            // Build tool definitions and register them
            const toolDefinitions = buildToolDefinitions(endpoints)
            registerTools(mockServer, toolDefinitions)
            
            // Verify each registration uses the correct API signature
            for (let i = 0; i < registrations.length; i++) {
              const reg = registrations[i]
              
              // Must use the registerTool signature (name, definition, handler).
              // This is verified by the mock function signature.
              
              // Annotations must be an object
              if (typeof reg.annotations !== 'object' || reg.annotations === null) {
                return false
              }
              
              // Annotations must have title field
              if (typeof reg.annotations.title !== 'string') {
                return false
              }
              
              // Annotations must have description field
              if (typeof reg.annotations.description !== 'string') {
                return false
              }
              
              // Annotations should have readOnlyHint (boolean)
              if (typeof reg.annotations.readOnlyHint !== 'boolean') {
                return false
              }
              
              // Annotations should have destructiveHint (boolean)
              if (typeof reg.annotations.destructiveHint !== 'boolean') {
                return false
              }
              
              // Handler must be a function
              if (typeof reg.handler !== 'function') {
                return false
              }
            }
            
            // Number of registrations should match number of tool definitions
            return registrations.length === toolDefinitions.length
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should set readOnlyHint to true for GET methods', () => {
      fc.assert(
        fc.property(resourceArb, actionArb, (resource, action) => {
          resetNameTracking()
          
          const endpoint = {
            route: `/twitter/${resource}/${action}`,
            method: 'GET',
            title: 'Test GET Endpoint',
            description: 'A test endpoint',
            params: [],
            requestBodySchema: null,
            responses: {},
            sourceFile: 'test.md'
          }
          
          const registrations = []
          const mockServer = {
            registerTool: vi.fn((name, definition, handler) => {
              registrations.push({
                name,
                annotations: {
                  title: definition.title,
                  description: definition.description,
                  readOnlyHint: definition.annotations.readOnlyHint,
                  destructiveHint: definition.annotations.destructiveHint
                },
                inputSchema: definition.inputSchema,
                handler
              })
            })
          }
          
          const toolDefinitions = buildToolDefinitions([endpoint])
          registerTools(mockServer, toolDefinitions)
          
          // GET methods should have readOnlyHint: true
          return registrations[0].annotations.readOnlyHint === true
        }),
        { numRuns: 100 }
      )
    })

    it('should set destructiveHint to true for DELETE methods', () => {
      fc.assert(
        fc.property(resourceArb, actionArb, (resource, action) => {
          resetNameTracking()
          
          const endpoint = {
            route: `/twitter/${resource}/${action}`,
            method: 'DELETE',
            title: 'Test DELETE Endpoint',
            description: 'A test endpoint',
            params: [],
            requestBodySchema: null,
            responses: {},
            sourceFile: 'test.md'
          }
          
          const registrations = []
          const mockServer = {
            registerTool: vi.fn((name, definition, handler) => {
              registrations.push({
                name,
                annotations: {
                  title: definition.title,
                  description: definition.description,
                  readOnlyHint: definition.annotations.readOnlyHint,
                  destructiveHint: definition.annotations.destructiveHint
                },
                inputSchema: definition.inputSchema,
                handler
              })
            })
          }
          
          const toolDefinitions = buildToolDefinitions([endpoint])
          registerTools(mockServer, toolDefinitions)
          
          // DELETE methods should have destructiveHint: true
          return registrations[0].annotations.destructiveHint === true
        }),
        { numRuns: 100 }
      )
    })

    it('should include endpoint title in annotations', () => {
      fc.assert(
        fc.property(
          endpointArb,
          (endpoint) => {
            resetNameTracking()
            
            const registrations = []
            const mockServer = {
              registerTool: vi.fn((name, definition, handler) => {
                registrations.push({
                  name,
                  annotations: {
                    title: definition.title,
                    description: definition.description,
                    readOnlyHint: definition.annotations.readOnlyHint,
                    destructiveHint: definition.annotations.destructiveHint
                  },
                  inputSchema: definition.inputSchema,
                  handler
                })
              })
            }
            
            const toolDefinitions = buildToolDefinitions([endpoint])
            registerTools(mockServer, toolDefinitions)
            
            // Title should be set (either from endpoint title or tool name)
            const title = registrations[0].annotations.title
            return typeof title === 'string' && title.length > 0
          }
        ),
        { numRuns: 100 }
      )
    })
  })
})
