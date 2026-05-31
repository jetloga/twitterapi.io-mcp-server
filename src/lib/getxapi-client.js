import { z } from 'zod'
import { config, getGetxapiAccount, getGetxapiApiKey, getxapiActionsEnabled } from './config.js'
import { formatErrorResponse } from './api-client.js'
import { logger } from './logger.js'

const GETXAPI_API_PREFIX = '/twitter/'

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, '')
}

export function buildGetxapiHeaders(apiKey, hasBody = false) {
  const headers = {
    authorization: `Bearer ${apiKey}`
  }

  if (hasBody) {
    headers['content-type'] = 'application/json'
  }

  return headers
}

export function buildGetxapiUrl(path, query = {}) {
  if (!path.startsWith(GETXAPI_API_PREFIX)) {
    throw {
      type: 'VALIDATION',
      message: `GetXAPI paths must start with ${GETXAPI_API_PREFIX}`,
      details: { path }
    }
  }

  const host = process.env.GETXAPI_BASE_URL || config.getxapiHost
  const url = new URL(path, `${trimTrailingSlash(host)}/`)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value))
    }
  }

  return url
}

export async function callGetxapi(path, options = {}) {
  const apiKey = options.apiKey || getGetxapiApiKey()

  if (!apiKey) {
    throw {
      type: 'AUTH',
      message: 'Authentication failed: Missing GetXAPI API key. Set GETXAPI_API_KEY.',
      details: { reason: 'missing_getxapi_api_key' }
    }
  }

  const method = options.method || 'GET'
  const hasBody = options.body !== undefined
  const url = buildGetxapiUrl(path, options.query)

  logger.debug('Making GetXAPI request', {
    method,
    path,
    timeout: config.timeout
  })

  let response
  try {
    response = await fetch(url.toString(), {
      method,
      headers: buildGetxapiHeaders(apiKey, hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(config.timeout)
    })
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw {
        type: 'TIMEOUT',
        message: `GetXAPI request timed out after ${config.timeout}ms`,
        details: { timeout: config.timeout, path }
      }
    }

    throw {
      type: 'NETWORK',
      message: `GetXAPI network error: ${err.message}`,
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
      message: `GetXAPI error (${response.status}): ${data.message || data.error || 'Unknown error'}`,
      status: response.status,
      details: { response: data }
    }
  }

  return {
    status: response.status,
    data
  }
}

export async function callGetxapiForTool(path, options = {}) {
  try {
    const result = await callGetxapi(path, options)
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
      message: `Unexpected GetXAPI error: ${error.message || 'Unknown error'}`,
      details: { originalError: String(error) }
    })
  }
}

export function registerGetxapiTools(server) {
  const tools = [
    {
      name: 'getxapi_tweet_search',
      annotations: {
        title: 'Search X Tweets with GetXAPI',
        description: 'Search X/Twitter through GetXAPI. Requires GETXAPI_API_KEY.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        q: z.string().describe('Search query'),
        limit: z.coerce.number().min(1).max(100).optional().describe('Maximum tweets to return')
      }),
      handler: (args) => callGetxapiForTool('/twitter/tweet/advanced_search', {
        query: {
          q: args.q,
          limit: args.limit
        }
      })
    },
    {
      name: 'getxapi_tweet_get',
      annotations: {
        title: 'Get X Tweet with GetXAPI',
        description: 'Fetch a tweet by ID through GetXAPI. Requires GETXAPI_API_KEY.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        id: z.string().describe('Tweet ID')
      }),
      handler: (args) => callGetxapiForTool(`/twitter/tweet/${encodeURIComponent(args.id)}`)
    },
    {
      name: 'getxapi_user_lookup',
      annotations: {
        title: 'Look Up X User with GetXAPI',
        description: 'Fetch an X user profile by username or ID through GetXAPI.',
        readOnlyHint: true,
        destructiveHint: false
      },
      inputSchema: z.object({
        id: z.string().describe('Username with or without @, or user ID')
      }),
      handler: (args) => callGetxapiForTool(`/twitter/user/${encodeURIComponent(args.id.replace(/^@/, ''))}`)
    },
    {
      name: 'getxapi_tweet_create',
      annotations: {
        title: 'Create X Tweet with GetXAPI',
        description: 'Create a tweet through GetXAPI. Requires GETXAPI_API_KEY, GETXAPI_ENABLE_ACTIONS=true, and a connected account.',
        readOnlyHint: false,
        destructiveHint: false
      },
      inputSchema: z.object({
        text: z.string().describe('Tweet text'),
        account: z.string().optional().describe('Connected X account handle. Defaults to GETXAPI_ACCOUNT.')
      }),
      handler: (args) => {
        if (!getxapiActionsEnabled()) {
          return formatErrorResponse({
            type: 'VALIDATION',
            message: 'GetXAPI write operations are disabled. Set GETXAPI_ENABLE_ACTIONS=true to enable.',
            details: { reason: 'getxapi_actions_disabled' }
          })
        }

        const account = args.account || getGetxapiAccount()

        if (!account) {
          return formatErrorResponse({
            type: 'VALIDATION',
            message: 'Missing connected account. Pass account or set GETXAPI_ACCOUNT.',
            details: { reason: 'missing_getxapi_account' }
          })
        }

        return callGetxapiForTool('/twitter/tweet', {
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
