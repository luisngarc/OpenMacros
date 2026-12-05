import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseMeal, energyMismatch, scaleItem, toPortion } from '../../src/services/ai/types'
import {
  defaultConfig,
  loadConfig,
  saveConfig,
  forgetConfig,
  type Provider,
} from '../../src/services/ai/keyVault'
import { estimateMeal } from '../../src/services/ai/providers'

const item = {
  name: 'Rice',
  estimated_grams: 100,
  kcal: 130,
  protein_g: 2.7,
  carbs_g: 28.2,
  fat_g: 0.3,
  fiber_g: 0.4,
  confidence: 'medium' as const,
}
const result = { meal_summary: 'Lunch', items: [item], warnings: [] }
const key = 'fixture' + '-' + Math.random().toString(36).slice(2)
function storage() {
  const values = new Map<string, string>()
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
    clear: () => values.clear(),
    key: (i: number) => [...values.keys()][i] ?? null,
    get length() {
      return values.size
    },
  }
}
afterEach(() => vi.unstubAllGlobals())

describe('meal review', () => {
  it('accepts clean and fenced JSON with optional fields', () => {
    expect(parseMeal(JSON.stringify(result))).toEqual(result)
    expect(parseMeal('```json\n' + JSON.stringify(result) + '\n```')).toEqual(result)
  })
  it.each([
    [],
    [{ ...item, kcal: -1 }],
    [{ ...item, estimated_grams: 0 }],
    [{ ...item, confidence: 'unknown' }],
    [{ ...item, unexpected: 'data' }],
    [{ ...item, name: ' ' }],
  ])('rejects invalid ingredient arrays', (...invalid) => {
    expect(() => parseMeal(JSON.stringify({ ...result, items: invalid }))).toThrow()
  })
  it('rejects truncated output', () => expect(() => parseMeal('{"items":[')).toThrow())
  it('scales all values proportionally and stores accurate per-100g numbers', () => {
    const scaled = scaleItem(item, 125)
    expect(scaled.kcal).toBe(162.5)
    expect(scaled.fiber_g).toBe(0.5)
    expect(toPortion(scaled).food.kcal_per_100g).toBe(130)
    expect(energyMismatch(scaled)).toBe(false)
    expect(energyMismatch({ ...scaled, kcal: 300 })).toBe(true)
    expect(energyMismatch({ ...scaled, kcal: 20 })).toBe(false)
  })
})

describe('private provider configuration', () => {
  it('defaults off, moves the key between scopes and clears both', () => {
    vi.stubGlobal('localStorage', storage())
    vi.stubGlobal('sessionStorage', storage())
    expect(loadConfig().provider).toBe('off')
    const config = { ...defaultConfig('openai'), key }
    saveConfig(config)
    expect(sessionStorage.length).toBe(1)
    expect(localStorage.length).toBe(0)
    saveConfig({ ...config, remember: true })
    expect(sessionStorage.length).toBe(0)
    expect(loadConfig().key).toBe(key)
    forgetConfig()
    expect(localStorage.length).toBe(0)
    expect(loadConfig().provider).toBe('off')
  })
})

const responses = {
  openai: { choices: [{ message: { content: JSON.stringify(result) } }] },
  openrouter: { choices: [{ message: { content: JSON.stringify(result) } }] },
  ollama: { choices: [{ message: { content: JSON.stringify(result) } }] },
  gemini: { candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }] },
  anthropic: { content: [{ type: 'tool_use', name: 'record_estimate', input: result }] },
}
describe('provider adapters', () => {
  for (const provider of Object.keys(responses) as Exclude<Provider, 'off'>[]) {
    it('sends a photo directly to ' + provider + ' and validates its response', async () => {
      const request = vi.fn().mockResolvedValue(Response.json(responses[provider]))
      vi.stubGlobal('fetch', request)
      const config = { ...defaultConfig(provider), key }
      expect(
        await estimateMeal(
          config,
          { text: '100 g rice', image: 'data:image/jpeg;base64,QUJD', locale: 'en' },
          new AbortController().signal,
        ),
      ).toEqual(result)
      const [url, options] = request.mock.calls[0]
      expect(String(url)).toMatch(/^https?:\/\//)
      expect(String(url)).not.toContain(key)
      expect(options.body).toContain('QUJD')
      expect(options.body).not.toContain(key)
      expect(options.redirect).toBe('error')
      expect(options.credentials).toBe('omit')
      expect(JSON.stringify(options.headers).includes(key)).toBe(provider !== 'ollama')
    })
  }
  it.each([401, 429])('reports HTTP %s without propagating response bodies', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(key, { status })))
    await expect(
      estimateMeal(
        { ...defaultConfig('openai'), key },
        { text: 'rice', locale: 'en' },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: status === 401 ? 'auth' : 'limit' })
  })
  it('rejects mismatched credential destinations before sending', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(
      estimateMeal(
        { ...defaultConfig('openai'), baseUrl: 'https://example.org/v1', key },
        { text: 'rice', locale: 'en' },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: 'destination' })
    expect(fetch).not.toHaveBeenCalled()
  })
  it('classifies unreachable loopback separately', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError()))
    await expect(
      estimateMeal(defaultConfig('ollama'), { text: 'rice', locale: 'es' }, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'ollama' })
  })
})
