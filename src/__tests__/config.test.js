import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { config, getApiKey, getXquikAccount, getXquikApiKey } from '../lib/config.js'

describe('config module', () => {
  describe('config object', () => {
    it('should have apiHost property', () => {
      expect(config.apiHost).toBeDefined()
      expect(typeof config.apiHost).toBe('string')
      expect(config.apiHost).toContain('twitterapi.io')
    })

    it('should have docsDir property', () => {
      expect(config.docsDir).toBeDefined()
      expect(typeof config.docsDir).toBe('string')
    })

    it('should have apiKeyEnvVars array', () => {
      expect(config.apiKeyEnvVars).toBeDefined()
      expect(Array.isArray(config.apiKeyEnvVars)).toBe(true)
      expect(config.apiKeyEnvVars).toContain('TWITTERAPI_IO_API_KEY')
      expect(config.apiKeyEnvVars).toContain('X_API_KEY')
    })

    it('should have Hermes Tweet/Xquik configuration properties', () => {
      expect(config.xquikHost).toBeDefined()
      expect(typeof config.xquikHost).toBe('string')
      expect(config.xquikApiKeyEnvVars).toContain('XQUIK_API_KEY')
      expect(config.xquikApiKeyEnvVars).toContain('HERMES_TWEET_API_KEY')
      expect(config.xquikAccountEnvVars).toContain('XQUIK_ACCOUNT')
      expect(config.xquikAccountEnvVars).toContain('HERMES_TWEET_ACCOUNT')
    })

    it('should have debug property as boolean', () => {
      expect(typeof config.debug).toBe('boolean')
    })

    it('should have timeout property as number', () => {
      expect(typeof config.timeout).toBe('number')
      expect(config.timeout).toBeGreaterThan(0)
    })
  })

  describe('getApiKey', () => {
    const originalEnv = { ...process.env }

    beforeEach(() => {
      // Clear relevant env vars before each test
      delete process.env.TWITTERAPI_IO_API_KEY
      delete process.env.X_API_KEY
    })

    afterEach(() => {
      // Restore original env
      process.env = { ...originalEnv }
    })

    it('should return null when no API key is set', () => {
      expect(getApiKey()).toBeNull()
    })

    it('should return TWITTERAPI_IO_API_KEY when set', () => {
      process.env.TWITTERAPI_IO_API_KEY = 'test-key-1'
      expect(getApiKey()).toBe('test-key-1')
    })

    it('should return X_API_KEY when TWITTERAPI_IO_API_KEY is not set', () => {
      process.env.X_API_KEY = 'test-key-2'
      expect(getApiKey()).toBe('test-key-2')
    })

    it('should prefer TWITTERAPI_IO_API_KEY over X_API_KEY', () => {
      process.env.TWITTERAPI_IO_API_KEY = 'primary-key'
      process.env.X_API_KEY = 'fallback-key'
      expect(getApiKey()).toBe('primary-key')
    })

    it('should trim whitespace from API key', () => {
      process.env.TWITTERAPI_IO_API_KEY = '  trimmed-key  '
      expect(getApiKey()).toBe('trimmed-key')
    })

    it('should skip empty or whitespace-only values', () => {
      process.env.TWITTERAPI_IO_API_KEY = '   '
      process.env.X_API_KEY = 'valid-key'
      expect(getApiKey()).toBe('valid-key')
    })
  })

  describe('Hermes Tweet/Xquik env helpers', () => {
    const originalEnv = { ...process.env }

    beforeEach(() => {
      delete process.env.XQUIK_API_KEY
      delete process.env.HERMES_TWEET_API_KEY
      delete process.env.XQUIK_ACCOUNT
      delete process.env.HERMES_TWEET_ACCOUNT
    })

    afterEach(() => {
      process.env = { ...originalEnv }
    })

    it('should return null when no Hermes Tweet API key is set', () => {
      expect(getXquikApiKey()).toBeNull()
    })

    it('should prefer XQUIK_API_KEY over HERMES_TWEET_API_KEY', () => {
      process.env.XQUIK_API_KEY = 'primary-xquik-key'
      process.env.HERMES_TWEET_API_KEY = 'fallback-hermes-key'
      expect(getXquikApiKey()).toBe('primary-xquik-key')
    })

    it('should return HERMES_TWEET_API_KEY when XQUIK_API_KEY is not set', () => {
      process.env.HERMES_TWEET_API_KEY = 'hermes-key'
      expect(getXquikApiKey()).toBe('hermes-key')
    })

    it('should prefer XQUIK_ACCOUNT over HERMES_TWEET_ACCOUNT', () => {
      process.env.XQUIK_ACCOUNT = '@primary'
      process.env.HERMES_TWEET_ACCOUNT = '@fallback'
      expect(getXquikAccount()).toBe('@primary')
    })

    it('should return HERMES_TWEET_ACCOUNT when XQUIK_ACCOUNT is not set', () => {
      process.env.HERMES_TWEET_ACCOUNT = '@hermes'
      expect(getXquikAccount()).toBe('@hermes')
    })
  })
})
