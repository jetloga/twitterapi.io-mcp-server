import { describe, it, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { z } from 'zod'
import { 
  buildToolName, 
  buildZodSchema, 
  buildToolDefinition,
  buildToolDefinitions,
  resetNameTracking 
} from '../lib/schema-builder.js'

/**
 * Property tests for schema-builder module
 * Requirements: 4.1, 4.2, 4.3, 5.2, 5.3, 5.4
 */

// Arbitrary for valid resource names (lowercase alphanumeric)
const resourceArb = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/)

// Arbitrary for valid action names
const actionArb = fc.stringMatching(/^[a-z][a-z0-9_]{0,15}$/)

// Arbitrary for HTTP methods
const methodArb = fc.constantFrom('GET', 'POST', 'PUT', 'DELETE')

// Arbitrary for parameter types
const paramTypeArb = fc.constantFrom('string', 'integer', 'number', 'boolean', 'array')

// Arbitrary for a single parameter
const paramArb = fc.record({
  name: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,15}$/),
  in: fc.constantFrom('query', 'path', 'header'),
  description: fc.string({ minLength: 0, maxLength: 50 }),
  required: fc.boolean(),
  schema: fc.record({
    type: paramTypeArb,
    enum: fc.option(fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 2, maxLength: 5 }), { nil: undefined }),
    default: fc.option(fc.string(), { nil: undefined }),
    format: fc.option(fc.constantFrom('date', 'date-time', 'email'), { nil: undefined }),
    items: fc.option(fc.record({ type: fc.constant('string') }), { nil: undefined })
  })
})

// Arbitrary for a valid endpoint
const endpointArb = fc.record({
  resource: resourceArb,
  action: actionArb,
  method: methodArb,
  title: fc.string({ minLength: 1, maxLength: 30 }),
  description: fc.string({ minLength: 0, maxLength: 100 }),
  params: fc.array(paramArb, { minLength: 0, maxLength: 5 })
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

describe('Schema Builder Property Tests', () => {
  beforeEach(() => {
    resetNameTracking()
  })

  /**
   * **Feature: mcp-server-optimization, Property 6: Tool naming convention**
   * **Validates: Requirements 4.1**
   * 
   * For any endpoint with route pattern /twitter/{resource}/{action},
   * the generated tool name SHALL match the pattern twitter_{resource}_{action}
   * (lowercase, underscores).
   */
  describe('Property 6: Tool naming convention', () => {
    it('should generate names matching twitter_{resource}_{action} pattern for standard routes', () => {
      fc.assert(
        fc.property(endpointArb, (endpoint) => {
          const name = buildToolName(endpoint)
          
          // Name must start with twitter_
          if (!name.startsWith('twitter_')) return false
          
          // Name must be lowercase with underscores only
          if (!/^[a-z][a-z0-9_]*$/.test(name)) return false
          
          // Name must not have consecutive underscores
          if (/__/.test(name)) return false
          
          // Name must not end with underscore
          if (name.endsWith('_')) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should extract resource and action from route correctly', () => {
      // Use alphanumeric-only strings to avoid normalization issues
      const alphaResourceArb = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/)
      const alphaActionArb = fc.stringMatching(/^[a-z][a-z0-9]{0,15}$/)
      
      fc.assert(
        fc.property(alphaResourceArb, alphaActionArb, methodArb, (resource, action, method) => {
          resetNameTracking()
          const endpoint = {
            route: `/twitter/${resource}/${action}`,
            method,
            title: 'Test',
            description: '',
            params: [],
            requestBodySchema: null,
            responses: {},
            sourceFile: 'test.md'
          }
          
          const name = buildToolName(endpoint)
          
          // Name should contain the resource
          if (!name.includes(resource)) return false
          
          // Name should contain the action
          if (!name.includes(action)) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })
  })


  /**
   * **Feature: mcp-server-optimization, Property 7: Duplicate name handling**
   * **Validates: Requirements 4.2**
   * 
   * For any set of endpoints that would produce identical tool names,
   * the system SHALL generate unique names by appending numeric suffixes.
   */
  describe('Property 7: Duplicate name handling', () => {
    it('should generate unique names for duplicate endpoints', () => {
      // Use alphanumeric-only strings to avoid normalization issues
      const alphaResourceArb = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/)
      const alphaActionArb = fc.stringMatching(/^[a-z][a-z0-9]{0,15}$/)
      
      fc.assert(
        fc.property(
          fc.integer({ min: 2, max: 5 }),
          alphaResourceArb,
          alphaActionArb,
          (count, resource, action) => {
            resetNameTracking()
            
            // Create multiple identical endpoints
            const endpoints = Array.from({ length: count }, () => ({
              route: `/twitter/${resource}/${action}`,
              method: 'GET',
              title: 'Test',
              description: '',
              params: [],
              requestBodySchema: null,
              responses: {},
              sourceFile: 'test.md'
            }))
            
            // Generate names for all endpoints
            const names = endpoints.map(ep => buildToolName(ep))
            
            // All names must be unique
            const uniqueNames = new Set(names)
            if (uniqueNames.size !== names.length) return false
            
            // First name should be the base name
            const baseName = `twitter_${resource}_${action}`
            if (names[0] !== baseName) return false
            
            // Subsequent names should have numeric suffixes
            for (let i = 1; i < names.length; i++) {
              if (names[i] !== `${baseName}_${i}`) return false
            }
            
            return true
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should handle mixed unique and duplicate endpoints', () => {
      fc.assert(
        fc.property(
          fc.array(endpointArb, { minLength: 2, maxLength: 6 }),
          (endpoints) => {
            resetNameTracking()
            
            const names = endpoints.map(ep => buildToolName(ep))
            
            // All generated names must be unique
            const uniqueNames = new Set(names)
            return uniqueNames.size === names.length
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * **Feature: mcp-server-optimization, Property 8: Description completeness**
   * **Validates: Requirements 4.3**
   * 
   * For any generated tool description, the description string SHALL contain
   * the HTTP method (GET/POST) and the API endpoint path.
   */
  describe('Property 8: Description completeness', () => {
    it('should include HTTP method and route in description', () => {
      fc.assert(
        fc.property(endpointArb, (endpoint) => {
          resetNameTracking()
          const toolDef = buildToolDefinition(endpoint)
          const description = toolDef.description
          
          // Description must contain the HTTP method
          if (!description.includes(endpoint.method)) return false
          
          // Description must contain the route
          if (!description.includes(endpoint.route)) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should include parameter summary when parameters exist', () => {
      // Create endpoint with at least one required and one optional param
      const endpointWithParamsArb = fc.record({
        resource: resourceArb,
        action: actionArb,
        method: methodArb,
        requiredParam: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
        optionalParam: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/)
      }).filter(({ requiredParam, optionalParam }) => requiredParam !== optionalParam)
        .map(({ resource, action, method, requiredParam, optionalParam }) => ({
          route: `/twitter/${resource}/${action}`,
          method,
          title: 'Test',
          description: '',
          params: [
            { name: requiredParam, in: 'query', description: '', required: true, schema: { type: 'string' } },
            { name: optionalParam, in: 'query', description: '', required: false, schema: { type: 'string' } }
          ],
          requestBodySchema: null,
          responses: {},
          sourceFile: 'test.md'
        }))

      fc.assert(
        fc.property(endpointWithParamsArb, (endpoint) => {
          resetNameTracking()
          const toolDef = buildToolDefinition(endpoint)
          const description = toolDef.description
          
          // Should mention required parameters
          if (!description.includes('Required:')) return false
          if (!description.includes(endpoint.params[0].name)) return false
          
          // Should mention optional parameters
          if (!description.includes('Optional:')) return false
          if (!description.includes(endpoint.params[1].name)) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })
  })


  /**
   * **Feature: mcp-server-optimization, Property 9: Enum constraint enforcement**
   * **Validates: Requirements 5.2**
   * 
   * For any parameter with enum constraints in the OpenAPI spec,
   * the generated Zod schema SHALL reject values not in the enum list.
   */
  describe('Property 9: Enum constraint enforcement', () => {
    it('should accept valid enum values', () => {
      fc.assert(
        fc.property(
          fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 2, maxLength: 5 }),
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          (enumValues, paramName) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Test param',
              required: true,
              schema: { type: 'string', enum: enumValues }
            }]
            
            const schema = buildZodSchema(params)
            
            // Each enum value should be accepted
            for (const value of enumValues) {
              const result = schema.safeParse({ [paramName]: value })
              if (!result.success) return false
            }
            
            return true
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should reject values not in enum list', () => {
      fc.assert(
        fc.property(
          fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 2, maxLength: 5 }),
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          fc.string({ minLength: 1, maxLength: 20 }),
          (enumValues, paramName, invalidValue) => {
            // Skip if invalidValue happens to be in enumValues
            if (enumValues.includes(invalidValue)) return true
            
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Test param',
              required: true,
              schema: { type: 'string', enum: enumValues }
            }]
            
            const schema = buildZodSchema(params)
            
            // Invalid value should be rejected
            const result = schema.safeParse({ [paramName]: invalidValue })
            return !result.success
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * **Feature: mcp-server-optimization, Property 10: Required field mapping**
   * **Validates: Requirements 5.3**
   * 
   * For any parameter marked as required: true in the OpenAPI spec,
   * the corresponding Zod schema field SHALL be non-optional.
   */
  describe('Property 10: Required field mapping', () => {
    it('should reject missing required fields', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          (paramName) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Required param',
              required: true,
              schema: { type: 'string' }
            }]
            
            const schema = buildZodSchema(params)
            
            // Missing required field should fail validation
            const result = schema.safeParse({})
            return !result.success
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should accept missing optional fields', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          (paramName) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Optional param',
              required: false,
              schema: { type: 'string' }
            }]
            
            const schema = buildZodSchema(params)
            
            // Missing optional field should pass validation
            const result = schema.safeParse({})
            return result.success
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should correctly map required status for mixed parameters', () => {
      // Create a simpler param arbitrary without enum to avoid validation issues
      // Use unique names to avoid conflicts
      const simpleParamArb = fc.record({
        name: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
        in: fc.constantFrom('query', 'path', 'header'),
        description: fc.string({ minLength: 0, maxLength: 50 }),
        required: fc.boolean(),
        schema: fc.record({
          type: fc.constant('string'), // Use string type to avoid type coercion issues
          enum: fc.constant(undefined),
          default: fc.option(fc.string(), { nil: undefined }),
          format: fc.option(fc.constantFrom('date', 'date-time', 'email'), { nil: undefined }),
          items: fc.constant(undefined)
        })
      })
      
      fc.assert(
        fc.property(
          fc.array(simpleParamArb, { minLength: 1, maxLength: 5 }),
          (params) => {
            // Ensure unique param names by keeping only first occurrence
            const seenNames = new Set()
            const uniqueParams = params.filter(p => {
              if (seenNames.has(p.name)) return false
              seenNames.add(p.name)
              return true
            })
            if (uniqueParams.length === 0) return true
            
            const schema = buildZodSchema(uniqueParams)
            
            // Build input with only required fields
            const requiredOnly = {}
            for (const param of uniqueParams) {
              if (param.required) {
                requiredOnly[param.name] = 'test_value'
              }
            }
            
            // Should pass with only required fields
            const result = schema.safeParse(requiredOnly)
            return result.success
          }
        ),
        { numRuns: 100 }
      )
    })
  })


  /**
   * **Feature: mcp-server-optimization, Property 11: Array parameter handling**
   * **Validates: Requirements 5.4**
   * 
   * For any array-type parameter, the schema SHALL accept both array values
   * and comma-separated strings, converting the latter to arrays.
   */
  describe('Property 11: Array parameter handling', () => {
    it('should accept array values for array parameters', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 1, maxLength: 5 }),
          (paramName, arrayValue) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Array param',
              required: true,
              schema: { type: 'array', items: { type: 'string' } }
            }]
            
            const schema = buildZodSchema(params)
            
            // Array value should be accepted
            const result = schema.safeParse({ [paramName]: arrayValue })
            return result.success
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should accept comma-separated strings for array parameters', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          fc.array(fc.stringMatching(/^[a-zA-Z0-9]+$/), { minLength: 1, maxLength: 5 }),
          (paramName, values) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Array param',
              required: true,
              schema: { type: 'array', items: { type: 'string' } }
            }]
            
            const schema = buildZodSchema(params)
            
            // Comma-separated string should be accepted
            const csvValue = values.join(',')
            const result = schema.safeParse({ [paramName]: csvValue })
            return result.success
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should convert comma-separated strings to arrays', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{0,10}$/),
          fc.array(fc.stringMatching(/^[a-zA-Z0-9]+$/), { minLength: 1, maxLength: 5 }),
          (paramName, values) => {
            const params = [{
              name: paramName,
              in: 'query',
              description: 'Array param',
              required: true,
              schema: { type: 'array', items: { type: 'string' } }
            }]
            
            const schema = buildZodSchema(params)
            
            // Parse comma-separated string
            const csvValue = values.join(',')
            const result = schema.safeParse({ [paramName]: csvValue })
            
            if (!result.success) return false
            
            // Result should be an array with same values
            const parsed = result.data[paramName]
            if (!Array.isArray(parsed)) return false
            if (parsed.length !== values.length) return false
            
            // Values should match (trimmed)
            for (let i = 0; i < values.length; i++) {
              if (parsed[i].trim() !== values[i].trim()) return false
            }
            
            return true
          }
        ),
        { numRuns: 100 }
      )
    })
  })
})
