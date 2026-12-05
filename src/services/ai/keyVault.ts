import { EstimateError } from './types'

export const providers = ['off', 'ollama', 'openai', 'anthropic', 'gemini', 'openrouter'] as const
export type Provider = (typeof providers)[number]
export interface ProviderConfig {
  provider: Provider
  model: string
  baseUrl: string
  key: string
  remember: boolean
}
export const providerNames: Record<Provider, string> = {
  off: 'Off',
  ollama: 'Ollama',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
}
const defaults: Record<Provider, [string, string]> = {
  off: ['', ''],
  ollama: ['http://localhost:11434/v1', 'gemma3'],
  openai: ['https://api.openai.com/v1', 'gpt-4o-mini'],
  anthropic: ['https://api.anthropic.com/v1', 'claude-haiku-4-5'],
  gemini: ['https://generativelanguage.googleapis.com/v1beta', 'gemini-2.5-flash'],
  openrouter: ['https://openrouter.ai/api/v1', 'openai/gpt-4o-mini'],
}
export function defaultConfig(provider: Provider = 'off'): ProviderConfig {
  const [baseUrl, model] = defaults[provider]
  return { provider, baseUrl, model, key: '', remember: false }
}

// This module is deliberately independent of the database and backup formats.
const slot = 'openmacros.ai.v1'
export function loadConfig(): ProviderConfig {
  for (const remember of [false, true]) {
    try {
      const storage = remember ? localStorage : sessionStorage
      const value = JSON.parse(storage.getItem(slot) ?? 'null')
      if (
        value &&
        providers.includes(value.provider) &&
        typeof value.key === 'string' &&
        typeof value.baseUrl === 'string' &&
        typeof value.model === 'string'
      ) {
        return {
          provider: value.provider,
          baseUrl: value.baseUrl,
          model: value.model,
          key: value.key,
          remember,
        }
      }
    } catch {
      /* An unavailable or malformed store must not prevent use of the diary. */
    }
  }
  return defaultConfig()
}
export function forgetConfig(): void {
  sessionStorage.removeItem(slot)
  localStorage.removeItem(slot)
}
export function saveConfig(config: ProviderConfig): void {
  if (config.provider === 'off') return forgetConfig()
  const storage = config.remember ? localStorage : sessionStorage
  storage.setItem(
    slot,
    JSON.stringify({ ...config, key: config.provider === 'ollama' ? '' : config.key.trim() }),
  )
  const other = config.remember ? sessionStorage : localStorage
  other.removeItem(slot)
}

export function validateConfig(config: ProviderConfig): string {
  if (
    config.provider === 'off' ||
    !config.model.trim() ||
    (config.provider !== 'ollama' && !config.key.trim())
  ) {
    throw new EstimateError('config')
  }
  let url: URL
  try {
    url = new URL(config.baseUrl)
  } catch {
    throw new EstimateError('destination')
  }
  const official = new URL(defaultConfig(config.provider).baseUrl)
  if (url.username || url.password || url.search || url.hash) throw new EstimateError('destination')
  if (config.provider === 'ollama') {
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !['https:', 'http:'].includes(url.protocol))
      throw new EstimateError('destination')
    if (url.pathname === '/') url.pathname = '/v1'
  } else if (url.origin !== official.origin) throw new EstimateError('destination')
  return url.href.replace(/\/+$/, '')
}
