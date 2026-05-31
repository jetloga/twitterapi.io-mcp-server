# Twitter API MCP Server

A Model Context Protocol (MCP) server that wraps [twitterapi.io](https://twitterapi.io) APIs as MCP tools, enabling AI assistants to interact with Twitter/X data seamlessly.

## Features

- 🔧 **24 Auto-generated Tools** - Automatically parses API documentation and generates MCP tools
- 🐦 **Full Twitter API Coverage** - Tweets, users, communities, lists, trends, and advanced search
- ⚡ **High Performance** - Optimized request handling with configurable timeouts
- 🛡️ **Robust Error Handling** - Typed error responses (NETWORK, TIMEOUT, AUTH, VALIDATION, API_ERROR)
- 🔐 **Secure** - Environment-based API key configuration
- 📦 **Modular Architecture** - Clean separation of concerns for easy maintenance

## Quick Start

### Prerequisites

- Node.js 18+
- [twitterapi.io](https://twitterapi.io) API key

### Installation

```bash
git clone <repository-url>
cd twitter-mcp
npm install
```

### Configuration

```bash
export TWITTERAPI_IO_API_KEY=your_api_key
```

Optional GetXAPI companion tools can be enabled with:

```bash
export GETXAPI_API_KEY=your_getxapi_api_key
export GETXAPI_ACCOUNT=@your_connected_account
export GETXAPI_BASE_URL=https://api.getxapi.com
# Required for write tools (getxapi_tweet_create):
export GETXAPI_ENABLE_ACTIONS=true
```

### Start Server

```bash
npm start
```

## MCP Client Configuration

Add to your MCP client config (e.g., Kiro, Claude Desktop):

```json
{
  "mcpServers": {
    "twitter": {
      "command": "node",
      "args": ["/path/to/twitter-mcp/src/server.js"],
      "env": {
        "TWITTERAPI_IO_API_KEY": "your_api_key"
      }
    }
  }
}
```

## Available Tools (24)

The server also registers 4 optional GetXAPI companion tools. These tools do
not replace the generated twitterapi.io catalog; they provide a direct GetXAPI
path for common X workflows when GetXAPI credentials are configured.

| Tool | Description |
|------|-------------|
| `getxapi_tweet_search` | Search X/Twitter through GetXAPI |
| `getxapi_tweet_get` | Fetch a tweet by ID through GetXAPI |
| `getxapi_user_lookup` | Fetch an X user profile through GetXAPI |
| `getxapi_tweet_create` | Create a tweet through GetXAPI (requires `GETXAPI_ENABLE_ACTIONS=true`) |

`getxapi_tweet_create` also requires either an `account` argument or
`GETXAPI_ACCOUNT` in the environment.

### User Tools
| Tool | Description |
|------|-------------|
| `twitter_user_info` | Get user profile by username |
| `twitter_user_batch_info_by_ids` | Batch get users by IDs |
| `twitter_user_followers` | Get user's followers |
| `twitter_user_followings` | Get user's followings |
| `twitter_user_verifiedfollowers` | Get verified followers |
| `twitter_user_last_tweets` | Get user's recent tweets |
| `twitter_user_mentions` | Get user mentions |
| `twitter_user_search` | Search users by keyword |
| `twitter_user_check_follow_relationship` | Check follow relationship |

### Tweet Tools
| Tool | Description |
|------|-------------|
| `twitter_tweets_get` | Get tweets by IDs |
| `twitter_tweet_replies` | Get tweet replies |
| `twitter_tweet_quotes` | Get tweet quotes |
| `twitter_tweet_retweeters` | Get tweet retweeters |
| `twitter_tweet_thread_context` | Get full thread context |
| `twitter_tweet_advanced_search` | Advanced tweet search |
| `twitter_article_get` | Get Twitter article |

### Community Tools
| Tool | Description |
|------|-------------|
| `twitter_community_info` | Get community info |
| `twitter_community_members` | Get community members |
| `twitter_community_moderators` | Get community moderators |
| `twitter_community_tweets` | Get community tweets |
| `twitter_community_get_tweets_from_all_community` | Search all community tweets |

### List & Trends Tools
| Tool | Description |
|------|-------------|
| `twitter_list_members` | Get list members |
| `twitter_list_followers` | Get list followers |
| `twitter_trends_get` | Get trending topics by location |

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `TWITTERAPI_IO_API_KEY` | API key (required) | - |
| `X_API_KEY` | Alternative API key | - |
| `TWITTER_API_HOST` | API base URL | `https://api.twitterapi.io` |
| `GETXAPI_API_KEY` | GetXAPI API key for companion tools | - |
| `GETXAPI_ACCOUNT` | Connected X account for GetXAPI write tools | - |
| `GETXAPI_BASE_URL` | GetXAPI API base URL | `https://api.getxapi.com` |
| `GETXAPI_ENABLE_ACTIONS` | Set to `true` to allow GetXAPI write operations | `false` |
| `TWITTER_API_TIMEOUT` | Request timeout (ms) | `30000` |
| `DEBUG` | Enable debug logging | `false` |

## Project Structure

```
twitter-mcp/
├── src/
│   ├── server.js              # MCP server entry point
│   ├── lib/
│   │   ├── api-client.js      # HTTP client with error handling
│   │   ├── config.js          # Configuration management
│   │   ├── logger.js          # Structured logging
│   │   ├── parser.js          # API doc parser
│   │   └── schema-builder.js  # Zod schema generator
│   └── __tests__/             # Test suites
├── docs/
│   └── twitterapi.io/         # API documentation
└── package.json
```

## Development

```bash
# Run tests
npm test

# Run tests with watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## Error Handling

The server returns structured errors:

```json
{
  "content": [{ "type": "text", "text": "Error message" }],
  "isError": true
}
```

Error types:
- `NETWORK` - Connection failures
- `TIMEOUT` - Request timeout
- `AUTH` - Authentication errors (401/403)
- `VALIDATION` - Invalid parameters
- `API_ERROR` - API-specific errors

## Disclaimer

This project is not affiliated with, endorsed by, or associated with Twitter/X or its parent company. Twitter, X, and related trademarks are the property of X Corp. This project uses third-party API services ([twitterapi.io](https://twitterapi.io)) and is provided "as is" without warranty.

## License

MIT License - see [LICENSE](LICENSE) for details.

## Links

- [twitterapi.io](https://twitterapi.io) - Twitter API Provider
- [Model Context Protocol](https://modelcontextprotocol.io) - MCP Specification
