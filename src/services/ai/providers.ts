import { readLimitedText } from '../readLimitedText'
import { z } from 'zod'
import { anthropicRequest } from './anthropic'
import { geminiRequest } from './gemini'
import { validateConfig, type ProviderConfig } from './keyVault'
import { openaiRequest } from './openaiCompat'
import { EstimateError, parseMeal, type MealInput } from './types'

function requestHeaders(config: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.provider === 'anthropic') {
    headers['x-api-key'] = config.key
    headers['anthropic-version'] = '2023-06-01'
    headers['anthropic-dangerous-direct-browser-access'] = 'true'
  } else if (config.provider === 'gemini') headers['x-goog-api-key'] = config.key
  else if (config.provider !== 'ollama') headers.Authorization = 'Bearer ' + config.key
  return headers
}

async function request(
  config: ProviderConfig,
  path: string,
  signal: AbortSignal,
  body?: object,
): Promise<unknown> {
  const base = validateConfig(config)
  const timeout = AbortSignal.timeout(90_000)
  let response: Response
  try {
    response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: requestHeaders(config),
      body: body && JSON.stringify(body),
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, timeout]),
    })
  } catch {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    if (timeout.aborted) throw new EstimateError('timeout')
    throw new EstimateError(config.provider === 'ollama' ? 'ollama' : 'network')
  }
  if (response.status === 401 || response.status === 403) throw new EstimateError('auth')
  if (response.status === 429) throw new EstimateError('limit')
  if (!response.ok) throw new EstimateError('provider')
  try {
    return JSON.parse(await readLimitedText(response))
  } catch {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    if (timeout.aborted) throw new EstimateError('timeout')
    throw new EstimateError('output')
  }
}

const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).nonempty(),
})
const messages = z.object({
  content: z.array(
    z.object({
      type: z.string(),
      name: z.string().optional(),
      input: z.unknown().optional(),
      text: z.string().optional(),
    }),
  ),
})
const generated = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })),
        }),
      }),
    )
    .nonempty(),
})

export async function estimateMeal(config: ProviderConfig, input: MealInput, signal: AbortSignal) {
  const adapter =
    config.provider === 'anthropic'
      ? anthropicRequest
      : config.provider === 'gemini'
        ? geminiRequest
        : openaiRequest
  const { path, body } = adapter(config, input)
  const raw = await request(config, path, signal, body)
  if (config.provider === 'anthropic') {
    const result = messages.safeParse(raw)
    const blocks = result.data?.content ?? []
    return parseMeal(
      blocks.find((b) => b.type === 'tool_use' && b.name === 'record_estimate')?.input ??
        blocks.find((b) => b.type === 'text')?.text,
    )
  }
  if (config.provider === 'gemini') {
    const result = generated.safeParse(raw)
    return parseMeal(
      result.data?.candidates[0].content.parts
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join(''),
    )
  }
  return parseMeal(completion.safeParse(raw).data?.choices[0].message.content)
}

export async function testConnection(config: ProviderConfig, signal: AbortSignal) {
  // OpenRouter's public model catalog does not authenticate a key.
  const path = config.provider === 'openrouter' ? '/key' : '/models'
  await request(config, path, signal)
}
