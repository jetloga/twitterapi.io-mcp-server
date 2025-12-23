import { describe, it } from 'vitest'
import * as fc from 'fast-check'
import { extractYamlBlocks, parseOpenApiYaml } from '../lib/parser.js'

/**
 * Property tests for parser module
 * Requirements: 2.2, 3.2
 */

// Shared arbitrary for valid OpenAPI YAML content
const validOpenApiYamlArb = fc.record({
  route: fc.stringMatching(/^\/[a-z][a-z0-9]*$/),
  method: fc.constantFrom('get', 'post'),
  description: fc.stringMatching(/^[a-zA-Z0-9 ]{1,50}$/),
  paramCount: fc.integer({ min: 0, max: 3 })
}).map(({ route, method, description, paramCount }) => {
  const params = Array.from({ length: paramCount }, (_, i) => ({
    name: `param${i}`,
    in: 'query',
    description: `Parameter ${i}`,
    required: i === 0,
    schema: { type: 'string' }
  }))
  
  const paramsYaml = params.length > 0 
    ? params.map(p => `        - name: ${p.name}
          in: ${p.in}
          description: ${p.description}
          required: ${p.required}
          schema:
            type: ${p.schema.type}`).join('\n')
    : '        []'
  
  return {
    yaml: `paths:
  ${route}:
    ${method}:
      description: "${description}"
      parameters:
${paramsYaml}
      responses:
        "200":
          description: Success`,
    expectedRoute: route,
    expectedMethod: method.toUpperCase(),
    expectedParamCount: paramCount
  }
})

describe('Parser Property Tests', () => {
  /**
   * **Feature: mcp-server-optimization, Property 2: Endpoint auto-discovery**
   * **Validates: Requirements 2.2**
   * 
   * For any valid OpenAPI YAML block in a markdown file in the docs directory,
   * parsing SHALL produce a corresponding EndpointInfo object with route, method,
   * and params populated.
   */
  describe('Property 2: Endpoint auto-discovery', () => {
    it('should produce EndpointInfo with route, method, and params for any valid OpenAPI YAML', () => {
      fc.assert(
        fc.property(validOpenApiYamlArb, ({ yaml, expectedRoute, expectedMethod, expectedParamCount }) => {
          const result = parseOpenApiYaml(yaml)
          
          // Must produce a valid EndpointInfo object
          if (result === null) return false
          
          // Route must be populated and match expected
          if (typeof result.route !== 'string' || result.route !== expectedRoute) return false
          
          // Method must be populated and match expected (uppercase)
          if (typeof result.method !== 'string' || result.method !== expectedMethod) return false
          
          // Params must be an array with expected count
          if (!Array.isArray(result.params) || result.params.length !== expectedParamCount) return false
          
          return true
        }),
        { numRuns: 100 }
      )
    })

    it('should extract and parse valid OpenAPI YAML from markdown code blocks', () => {
      fc.assert(
        fc.property(validOpenApiYamlArb, ({ yaml, expectedRoute, expectedMethod, expectedParamCount }) => {
          // Wrap YAML in markdown code block
          const markdown = `# Test Endpoint\n\n\`\`\`yaml\n${yaml}\n\`\`\``
          
          // Extract YAML blocks from markdown
          const blocks = extractYamlBlocks(markdown)
          if (blocks.length !== 1) return false
          
          // Parse the extracted YAML
          const result = parseOpenApiYaml(blocks[0].yaml)
          if (result === null) return false
          
          // Verify EndpointInfo fields are populated correctly
          return result.route === expectedRoute &&
                 result.method === expectedMethod &&
                 result.params.length === expectedParamCount
        }),
        { numRuns: 100 }
      )
    })

    it('should populate all required EndpointInfo fields for any valid endpoint', () => {
      fc.assert(
        fc.property(validOpenApiYamlArb, ({ yaml }) => {
          const result = parseOpenApiYaml(yaml)
          if (result === null) return false
          
          // All required fields must exist with correct types
          const hasRoute = typeof result.route === 'string' && result.route.length > 0
          const hasMethod = typeof result.method === 'string' && ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(result.method)
          const hasParams = Array.isArray(result.params)
          const hasDescription = typeof result.description === 'string'
          const hasResponses = typeof result.responses === 'object'
          
          // Each param must have required fields
          const paramsValid = result.params.every(p => 
            typeof p.name === 'string' &&
            typeof p.in === 'string' &&
            typeof p.required === 'boolean' &&
            typeof p.schema === 'object'
          )
          
          return hasRoute && hasMethod && hasParams && hasDescription && hasResponses && paramsValid
        }),
        { numRuns: 100 }
      )
    })
  })

  /**
   * **Feature: mcp-server-optimization, Property 4: Parser resilience**
   * **Validates: Requirements 3.2**
   * 
   * For any collection of markdown files where some contain invalid YAML,
   * the parser SHALL successfully extract endpoints from all valid files
   * and skip invalid ones without throwing.
   */
  describe('Property 4: Parser resilience', () => {

    // Arbitrary for invalid YAML content - things that should fail parsing
    const invalidYamlArb = fc.oneof(
      fc.constant('{ invalid yaml: [unclosed'),
      fc.constant('not: valid: yaml: content: here'),
      fc.constant(':::'),
      fc.constant('just plain text without yaml structure'),
      fc.constant(''),
      fc.constant('null'),
      fc.constant('[]'),
      // Valid YAML but not valid OpenAPI (no paths)
      fc.constant('name: test\nversion: 1.0'),
      // Valid YAML with paths but no methods
      fc.constant('paths:\n  /test: {}')
    )

    it('should never throw when parsing any YAML content', () => {
      // Use just the yaml string from the arbitrary
      const yamlStringArb = validOpenApiYamlArb.map(v => v.yaml)
      
      fc.assert(
        fc.property(
          fc.oneof(yamlStringArb, invalidYamlArb, fc.string()),
          (yamlContent) => {
            // parseOpenApiYaml should never throw, only return null for invalid
            let threw = false
            let result
            try {
              result = parseOpenApiYaml(yamlContent)
            } catch {
              threw = true
            }
            // Must return explicit boolean - result is either null or has a route string
            return !threw && (result === null || (typeof result === 'object' && typeof result.route === 'string'))
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should extract valid endpoints from mixed valid/invalid YAML blocks', () => {
      // Create arbitrary for markdown with mix of valid and invalid yaml blocks
      const mixedMarkdownArb = fc.tuple(
        fc.array(validOpenApiYamlArb.map(v => v.yaml), { minLength: 1, maxLength: 3 }),
        fc.array(invalidYamlArb, { minLength: 1, maxLength: 3 })
      ).map(([validYamls, invalidYamls]) => {
        // Interleave valid and invalid blocks
        const blocks = []
        const maxLen = Math.max(validYamls.length, invalidYamls.length)
        for (let i = 0; i < maxLen; i++) {
          if (i < validYamls.length) {
            blocks.push(`\`\`\`yaml\n${validYamls[i]}\n\`\`\``)
          }
          if (i < invalidYamls.length) {
            blocks.push(`\`\`\`yaml\n${invalidYamls[i]}\n\`\`\``)
          }
        }
        return {
          markdown: `# Test Endpoint\n\n${blocks.join('\n\n')}`,
          validCount: validYamls.length
        }
      })

      fc.assert(
        fc.property(mixedMarkdownArb, ({ markdown, validCount }) => {
          // Extract all yaml blocks
          const blocks = extractYamlBlocks(markdown)
          
          // Parse each block - should not throw
          let successCount = 0
          let threw = false
          for (const block of blocks) {
            try {
              const result = parseOpenApiYaml(block.yaml)
              if (result !== null) {
                successCount++
              }
            } catch {
              threw = true
            }
          }
          
          // Should not throw and should successfully parse at least the valid ones
          return !threw && successCount >= validCount
        }),
        { numRuns: 100 }
      )
    })

    it('should return null for invalid YAML without throwing', () => {
      fc.assert(
        fc.property(invalidYamlArb, (invalidYaml) => {
          // Should not throw
          let threw = false
          let result
          try {
            result = parseOpenApiYaml(invalidYaml)
          } catch {
            threw = true
          }
          
          // Must not throw and must return null for invalid YAML
          return !threw && result === null
        }),
        { numRuns: 100 }
      )
    })

    it('should successfully parse valid OpenAPI YAML', () => {
      fc.assert(
        fc.property(validOpenApiYamlArb, ({ yaml }) => {
          let threw = false
          let result
          try {
            result = parseOpenApiYaml(yaml)
          } catch {
            threw = true
          }
          
          // Valid YAML should not throw and should produce a valid endpoint
          return !threw && 
                 result !== null && 
                 typeof result.route === 'string' &&
                 typeof result.method === 'string' &&
                 Array.isArray(result.params)
        }),
        { numRuns: 100 }
      )
    })
  })
})
