import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildGetxapiHeaders,
  buildGetxapiUrl,
  callGetxapiForTool,
  registerGetxapiTools
} from '../lib/getxapi-client.js'

describe('GetXAPI client', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    process.env = { ...originalEnv }
    process.env.GETXAPI_BASE_URL = 'https://getxapi.example'
    process.env.GETXAPI_API_KEY = 'test-key'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    process.env = { ...originalEnv }
  })

  it('should use bearer auth', () => {
    expect(buildGetxapiHeaders('test-key')).toEqual({
      authorization: 'Bearer test-key'
    })
  })

  it('should include content-type when body is present', () => {
    expect(buildGetxapiHeaders('test-key', true)).toEqual({
      authorization: 'Bearer test-key',
      'content-type': 'application/json'
    })
  })

  it('should build GetXAPI URLs with query parameters', () => {
    const url = buildGetxapiUrl('/twitter/tweet/advanced_search', {
      q: 'AI agents',
      limit: 5,
      cursor: undefined
    })

    expect(url.toString()).toBe('https://getxapi.example/twitter/tweet/advanced_search?q=AI+agents&limit=5')
  })

  it('should reject non /twitter/ paths', async () => {
    const result = await callGetxapiForTool('/wrong/path')
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.type).toBe('VALIDATION')
  })

  it('should return an auth error when no GetXAPI API key is configured', async () => {
    delete process.env.GETXAPI_API_KEY

    const result = await callGetxapiForTool('/twitter/tweet/advanced_search', {
      query: { q: 'AI agents' }
    })
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.type).toBe('AUTH')
  })

  it('should call GetXAPI with structured content on success', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'tweet_1' }] })
    }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await callGetxapiForTool('/twitter/tweet/advanced_search', {
      query: {
        q: 'AI agents',
        limit: 1
      }
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('https://getxapi.example/twitter/tweet/advanced_search?q=AI+agents&limit=1')
    expect(result.structuredContent).toEqual({
      status: 200,
      data: { data: [{ id: 'tweet_1' }] }
    })
  })

  it('should register four GetXAPI tools', () => {
    const registrations = []
    const server = {
      registerTool: vi.fn((name, definition, handler) => {
        registrations.push({ name, definition, handler })
      })
    }

    const names = registerGetxapiTools(server)

    expect(names).toEqual([
      'getxapi_tweet_search',
      'getxapi_tweet_get',
      'getxapi_user_lookup',
      'getxapi_tweet_create'
    ])
    expect(registrations).toHaveLength(4)
    expect(registrations[0].definition.annotations.readOnlyHint).toBe(true)
    expect(registrations[0].definition.description).toContain('GetXAPI')
    expect(registrations[3].definition.annotations.readOnlyHint).toBe(false)
  })

  it('should require GETXAPI_ENABLE_ACTIONS=true for the create tool', async () => {
    delete process.env.GETXAPI_ENABLE_ACTIONS
    const registrations = []
    const server = {
      registerTool: vi.fn((name, definition, handler) => {
        registrations.push({ name, definition, handler })
      })
    }

    registerGetxapiTools(server)
    const createTool = registrations.find((registration) => registration.name === 'getxapi_tweet_create')
    const result = await createTool.handler({ text: 'hello' })
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.details.reason).toBe('getxapi_actions_disabled')
  })

  it('should require an account for the create tool when actions enabled', async () => {
    process.env.GETXAPI_ENABLE_ACTIONS = 'true'
    delete process.env.GETXAPI_ACCOUNT
    const registrations = []
    const server = {
      registerTool: vi.fn((name, definition, handler) => {
        registrations.push({ name, definition, handler })
      })
    }

    registerGetxapiTools(server)
    const createTool = registrations.find((registration) => registration.name === 'getxapi_tweet_create')
    const result = await createTool.handler({ text: 'hello' })
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.details.reason).toBe('missing_getxapi_account')
  })
})
