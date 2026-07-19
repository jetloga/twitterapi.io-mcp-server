import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildXquikHeaders,
  buildXquikUrl,
  callXquikForTool,
  registerXquikTools
} from '../lib/xquik-client.js'

describe('Hermes Tweet/Xquik client', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    process.env = { ...originalEnv }
    process.env.XQUIK_BASE_URL = 'https://xquik.example'
    process.env.XQUIK_API_KEY = 'xq_test'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    process.env = { ...originalEnv }
  })

  it('should use x-api-key for Xquik keys', () => {
    expect(buildXquikHeaders('xq_test', true)).toEqual({
      'x-api-key': 'xq_test',
      'content-type': 'application/json'
    })
  })

  it('should use bearer auth for non-Xquik keys', () => {
    expect(buildXquikHeaders('token_test')).toEqual({
      authorization: 'Bearer token_test'
    })
  })

  it('should build Hermes Tweet URLs with query parameters', () => {
    const url = buildXquikUrl('/api/v1/x/tweets/search', {
      q: 'AI agents',
      limit: 5,
      cursor: undefined
    })

    expect(url.toString()).toBe('https://xquik.example/api/v1/x/tweets/search?q=AI+agents&limit=5')
  })

  it('should reject non API v1 paths', async () => {
    const result = await callXquikForTool('/wrong/path')
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.type).toBe('VALIDATION')
  })

  it('should return an auth error when no Hermes Tweet API key is configured', async () => {
    delete process.env.XQUIK_API_KEY
    delete process.env.HERMES_TWEET_API_KEY

    const result = await callXquikForTool('/api/v1/x/tweets/search', {
      query: { q: 'AI agents' }
    })
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.type).toBe('AUTH')
  })

  it('should call Hermes Tweet with structured content on success', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'tweet_1' }] })
    }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await callXquikForTool('/api/v1/x/tweets/search', {
      query: {
        q: 'AI agents',
        limit: 1
      }
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('https://xquik.example/api/v1/x/tweets/search?q=AI+agents&limit=1')
    expect(result.structuredContent).toEqual({
      status: 200,
      data: { data: [{ id: 'tweet_1' }] }
    })
  })

  it('should register four Hermes Tweet tools', () => {
    const registrations = []
    const server = {
      registerTool: vi.fn((name, definition, handler) => {
        registrations.push({ name, definition, handler })
      })
    }

    const names = registerXquikTools(server)

    expect(names).toEqual([
      'xquik_tweet_search',
      'xquik_tweet_get',
      'xquik_user_lookup',
      'xquik_tweet_create'
    ])
    expect(registrations).toHaveLength(4)
    expect(registrations[0].definition.annotations.readOnlyHint).toBe(true)
    expect(registrations[0].definition.description).toContain('Hermes Tweet')
    expect(registrations[3].definition.annotations.readOnlyHint).toBe(false)
  })

  it('should require an account for the Hermes Tweet create tool', async () => {
    delete process.env.XQUIK_ACCOUNT
    delete process.env.HERMES_TWEET_ACCOUNT
    const registrations = []
    const server = {
      registerTool: vi.fn((name, definition, handler) => {
        registrations.push({ name, definition, handler })
      })
    }

    registerXquikTools(server)
    const createTool = registrations.find((registration) => registration.name === 'xquik_tweet_create')
    const result = await createTool.handler({ text: 'hello' })
    const parsed = JSON.parse(result.content[0].text)

    expect(result.isError).toBe(true)
    expect(parsed.error.details.reason).toBe('missing_xquik_account')
  })
})
