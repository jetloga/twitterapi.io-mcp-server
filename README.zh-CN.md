# Twitter API MCP 服务器

一个将 [twitterapi.io](https://twitterapi.io) API 封装为 MCP 工具的 Model Context Protocol (MCP) 服务器，让 AI 助手能够无缝访问 Twitter/X 数据。

## 功能特性

- 🔧 **24 个自动生成的工具** - 自动解析 API 文档并生成 MCP 工具
- 🐦 **完整的 Twitter API 覆盖** - 推文、用户、社区、列表、趋势和高级搜索
- ⚡ **高性能** - 优化的请求处理，可配置超时时间
- 🛡️ **健壮的错误处理** - 类型化错误响应 (NETWORK, TIMEOUT, AUTH, VALIDATION, API_ERROR)
- 🔐 **安全** - 基于环境变量的 API 密钥配置
- 📦 **模块化架构** - 清晰的关注点分离，易于维护

## 快速开始

### 前置要求

- Node.js 18+
- [twitterapi.io](https://twitterapi.io) API 密钥

### 安装

```bash
git clone <repository-url>
cd twitter-mcp
npm install
```

### 配置

```bash
export TWITTERAPI_IO_API_KEY=your_api_key
```

可选的 Hermes Tweet/Xquik 工具可以使用以下配置启用：

```bash
export XQUIK_API_KEY=xq_example
export XQUIK_ACCOUNT=@your_connected_account
export XQUIK_BASE_URL=https://xquik.com
```

也支持 `HERMES_TWEET_API_KEY` 和 `HERMES_TWEET_ACCOUNT` 作为别名。

### 启动服务器

```bash
npm start
```

## MCP 客户端配置

添加到你的 MCP 客户端配置（如 Kiro、Claude Desktop）：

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

## 可用工具 (24 个)

服务器还会注册 4 个可选的 Hermes Tweet/Xquik 配套工具。这些工具不会
替换自动生成的 twitterapi.io 工具目录；当配置了 Xquik 凭据时，它们为
常见 X 工作流提供直接的 Hermes Tweet 路径。

| 工具 | 描述 |
|------|------|
| `xquik_tweet_search` | 通过 Hermes Tweet 搜索 X/Twitter |
| `xquik_tweet_get` | 通过 Hermes Tweet 按 ID 获取推文 |
| `xquik_user_lookup` | 通过 Hermes Tweet 获取 X 用户资料 |
| `xquik_tweet_create` | 通过 Hermes Tweet 创建推文 |

`xquik_tweet_create` 需要传入 `account` 参数，或在环境变量中设置
`XQUIK_ACCOUNT` / `HERMES_TWEET_ACCOUNT`。

### 用户工具
| 工具 | 描述 |
|------|------|
| `twitter_user_info` | 通过用户名获取用户资料 |
| `twitter_user_batch_info_by_ids` | 批量通过 ID 获取用户 |
| `twitter_user_followers` | 获取用户的粉丝 |
| `twitter_user_followings` | 获取用户的关注 |
| `twitter_user_verifiedfollowers` | 获取认证粉丝 |
| `twitter_user_last_tweets` | 获取用户最近的推文 |
| `twitter_user_mentions` | 获取用户被提及 |
| `twitter_user_search` | 通过关键词搜索用户 |
| `twitter_user_check_follow_relationship` | 检查关注关系 |

### 推文工具
| 工具 | 描述 |
|------|------|
| `twitter_tweets_get` | 通过 ID 获取推文 |
| `twitter_tweet_replies` | 获取推文回复 |
| `twitter_tweet_quotes` | 获取推文引用 |
| `twitter_tweet_retweeters` | 获取转发者 |
| `twitter_tweet_thread_context` | 获取完整的推文串上下文 |
| `twitter_tweet_advanced_search` | 高级推文搜索 |
| `twitter_article_get` | 获取 Twitter 文章 |

### 社区工具
| 工具 | 描述 |
|------|------|
| `twitter_community_info` | 获取社区信息 |
| `twitter_community_members` | 获取社区成员 |
| `twitter_community_moderators` | 获取社区管理员 |
| `twitter_community_tweets` | 获取社区推文 |
| `twitter_community_get_tweets_from_all_community` | 搜索所有社区推文 |

### 列表和趋势工具
| 工具 | 描述 |
|------|------|
| `twitter_list_members` | 获取列表成员 |
| `twitter_list_followers` | 获取列表关注者 |
| `twitter_trends_get` | 按地区获取热门话题 |

## 环境变量

| 变量 | 描述 | 默认值 |
|------|------|--------|
| `TWITTERAPI_IO_API_KEY` | API 密钥（必需） | - |
| `X_API_KEY` | 备选 API 密钥 | - |
| `TWITTER_API_HOST` | API 基础 URL | `https://api.twitterapi.io` |
| `XQUIK_API_KEY` | 配套工具使用的 Hermes Tweet/Xquik API 密钥 | - |
| `HERMES_TWEET_API_KEY` | 备选 Hermes Tweet/Xquik API 密钥 | - |
| `XQUIK_ACCOUNT` | Hermes Tweet 写入工具使用的已连接 X 账号 | - |
| `HERMES_TWEET_ACCOUNT` | 备选已连接 X 账号变量 | - |
| `XQUIK_BASE_URL` | Hermes Tweet/Xquik API 基础 URL | `https://xquik.com` |
| `TWITTER_API_TIMEOUT` | 请求超时时间（毫秒） | `30000` |
| `DEBUG` | 启用调试日志 | `false` |

## 项目结构

```
twitter-mcp/
├── src/
│   ├── server.js              # MCP 服务器入口
│   ├── lib/
│   │   ├── api-client.js      # 带错误处理的 HTTP 客户端
│   │   ├── config.js          # 配置管理
│   │   ├── logger.js          # 结构化日志
│   │   ├── parser.js          # API 文档解析器
│   │   └── schema-builder.js  # Zod schema 生成器
│   └── __tests__/             # 测试套件
├── docs/
│   └── twitterapi.io/         # API 文档
└── package.json
```

## 开发

```bash
# 运行测试
npm test

# 监听模式运行测试
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage
```

## 错误处理

服务器返回结构化错误：

```json
{
  "content": [{ "type": "text", "text": "错误信息" }],
  "isError": true
}
```

错误类型：
- `NETWORK` - 连接失败
- `TIMEOUT` - 请求超时
- `AUTH` - 认证错误 (401/403)
- `VALIDATION` - 参数无效
- `API_ERROR` - API 特定错误

## 免责声明

本项目与 Twitter/X 或其母公司没有任何关联、认可或合作关系。Twitter、X 及相关商标均为 X Corp 的财产。本项目使用第三方 API 服务（[twitterapi.io](https://twitterapi.io)），按"原样"提供，不作任何保证。

## 许可证

MIT 许可证 - 详见 [LICENSE](LICENSE) 文件。

## 链接

- [twitterapi.io](https://twitterapi.io) - Twitter API 提供商
- [Model Context Protocol](https://modelcontextprotocol.io) - MCP 规范
