import { z } from 'zod'
import { config, getXquikAccount, getXquikApiKey } from './config.js'
import { formatErrorResponse } from './api-client.js'
import { logger } from './logger.js'

const XQUIK_API_PREFIX = '/api/v1/'

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, '')
}

export function buildXquikHeaders(apiKey, hasBody = false) {
  const headers = {}

  if (apiKey.startsWith('xq_')) {
    headers['x-api-key'] = apiKey
  } else {
    headers.authorization = `Bearer ${apiKey}`
  }

  if (hasBody) {
    headers['content-type'] = 'application/json'
  }

  return headers
}

export function buildXquikUrl(path, query = {}) {
  if (!path.startsWith(XQUIK_API_PREFIX)) {
    throw {
      type: 'VALIDATION',
      message: `Hermes Tweet paths must start with ${XQUIK_API_PREFIX}`,
      details: { path }
    }
  }

  const host = process.env.XQUIK_BASE_URL || config.xquikHost
  const url = new URL(path, `${trimTrailingSlash(host)}/`)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value))
    }
  }

  return url
}

export async function callXquik(path, options = {}) {
  const apiKey = options.apiKey || getXquikApiKey()

  if (!apiKey) {
    throw {
      type: 'AUTH',
      message: 'Authentication failed: Missing Hermes Tweet API key. Set XQUIK_API_KEY or HERMES_TWEET_API_KEY.',
      details: { reason: 'missing_xquik_api_key' }
    }
  }

  const method = options.method || 'GET'
  const hasBody = options.body !== undefined
  const url = buildXquikUrl(path, options.query)

  logger.debug('Making Hermes Tweet request', {
    method,
    path,
    timeout: config.timeout
  })

  let response
  try {
    response = await fetch(url.toString(), {
      method,
      headers: buildXquikHeaders(apiKey, hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(config.timeout)
    })
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw {
        type: 'TIMEOUT',
        message: `Hermes Tweet request timed out after ${config.timeout}ms`,
        details: { timeout: config.timeout, path }
      }
    }

    throw {
      type: 'NETWORK',
      message: `Hermes Tweet network error: ${err.message}`,
      details: { originalError: err.message, path }
    }
  }

  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text }
  }

  if (!response.ok) {
    const errorType = response.status === 401 || response.status === 403 ? 'AUTH' : 'API_ERROR'
    throw {
      type: errorType,
      message: `Hermes Tweet API error (${response.status}): ${data.message || data.error || 'Unknown error'}`,
      status: response.status,
      details: { response: data }
    }
  }

  return {
    status: response.status,
    data
  }
}

export async function callXquikForTool(path, options = {}) {
  try {
    const result = await callXquik(path, options)
    return {
      content: [{ type: 'text', text: JSON.stringify(result) }],
      structuredContent: result
    }
  } catch (error) {
    if (error.type && error.message) {
      return formatErrorResponse(error)
    }

    return formatErrorResponse({
      type: 'API_ERROR',
      message: `Unexpected Hermes Tweet error: ${error.message || 'Unknown error'}`,
      details: { originalError: String(error) }
    })
  }
}

export function registerXquikTools(server) {
  const tools = [
    {
      name: 'xquik_tweet_search',
      annotations: {
        title: 'Search X Tweets with Hermes Tweet',
        description: 'Search X/Twitter through Hermes Tweet and Xquik. Requires XQUIK_API_KEY or HERMES_TWEET_API_KEY.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        q: z.string().describe('Search query'),
        limit: z.coerce.number().min(1).max(100).optional().describe('Maximum tweets to return')
      }),
      handler: (args) => callXquikForTool('/api/v1/x/tweets/search', {
        query: {
          q: args.q,
          limit: args.limit
        }
      })
    },
    {
      name: 'xquik_tweet_get',
      annotations: {
        title: 'Get X Tweet with Hermes Tweet',
        description: 'Fetch a tweet by ID through Hermes Tweet and Xquik. Requires XQUIK_API_KEY or HERMES_TWEET_API_KEY.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        id: z.string().describe('Tweet ID')
      }),
      handler: (args) => callXquikForTool(`/api/v1/x/tweets/${encodeURIComponent(args.id)}`)
    },
    {
      name: 'xquik_user_lookup',
      annotations: {
        title: 'Look Up X User with Hermes Tweet',
        description: 'Fetch an X user profile by username or ID through Hermes Tweet and Xquik.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        id: z.string().describe('Username with or without @, or user ID')
      }),
      handler: (args) => callXquikForTool(`/api/v1/x/users/${encodeURIComponent(args.id.replace(/^@/, ''))}`)
    },
    {
      name: 'xquik_tweet_create',
      annotations: {
        title: 'Create X Tweet with Hermes Tweet',
        description: 'Create a tweet through Hermes Tweet and Xquik. Requires XQUIK_API_KEY or HERMES_TWEET_API_KEY and an account.',
        readOnlyHint: false,
        destructiveHint: false
      },
      inputSchema: z.object({
        text: z.string().describe('Tweet text'),
        account: z.string().optional().describe('Connected X account handle. Defaults to XQUIK_ACCOUNT or HERMES_TWEET_ACCOUNT.')
      }),
      handler: (args) => {
        const account = args.account || getXquikAccount()

        if (!account) {
          return formatErrorResponse({
            type: 'VALIDATION',
            message: 'Missing connected account. Pass account or set XQUIK_ACCOUNT or HERMES_TWEET_ACCOUNT.',
            details: { reason: 'missing_xquik_account' }
          })
        }

        return callXquikForTool('/api/v1/x/tweets', {
          method: 'POST',
          body: {
            account,
            text: args.text
          }
        })
      }
    }
  ]

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.annotations.title,
        description: tool.annotations.description,
        inputSchema: tool.inputSchema,
        annotations: {
          readOnlyHint: tool.annotations.readOnlyHint,
          destructiveHint: tool.annotations.destructiveHint
        }
      },
      tool.handler
    )
  }

  return tools.map((tool) => tool.name)
}
