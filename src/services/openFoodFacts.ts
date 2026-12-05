import { z } from 'zod'
import { t } from '../i18n/strings'
import { readLimitedText } from './readLimitedText'
import type { Food, Locale } from '../domain/types'

const origin = 'https://world.openfoodfacts.org'
const fields = (locale: Locale) =>
  'code,product_name,product_name_' + locale + ',brands,serving_size,serving_quantity,nutriments'

function labelText(value: unknown, limit: number): string {
  return typeof value === 'string'
    ? value
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, limit)
        .trimEnd()
    : ''
}

const productSchema = z.object({
  code: z.string(),
  product_name: z.string().nullish(),
  brands: z.string().nullish(),
  serving_size: z.string().nullish(),
  serving_quantity: z.unknown().optional(),
  nutriments: z.record(z.string(), z.unknown()),
})
const lookupSchema = z.object({ status: z.union([z.number(), z.string()]), product: z.unknown().optional() })
const searchSchema = z.object({ products: z.array(z.unknown()) })

export class OffError extends Error {
  constructor(public kind: 'invalid' | 'missing' | 'offline' | 'label' | 'network' | 'limit') {
    super(kind)
  }
}

export function validBarcode(value: string) {
  return /^(?:\d{8}|\d{12}|\d{13})$/.test(value)
}

function labelNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function normalizeProduct(input: unknown, locale: Locale): Food {
  const result = productSchema.safeParse(input)
  if (!result.success || !validBarcode(result.data.code)) throw new OffError('label')
  const p = result.data
  const localized = (input as Record<string, unknown>)['product_name_' + locale]
  const nutrients = p.nutriments
  const protein = Math.max(0, labelNumber(nutrients.proteins_100g) ?? 0)
  const carbs = Math.max(0, labelNumber(nutrients.carbohydrates_100g) ?? 0)
  const fat = Math.max(0, labelNumber(nutrients.fat_100g) ?? 0)
  const fiber = Math.max(0, labelNumber(nutrients.fiber_100g) ?? 0)
  const kcalLabel = labelNumber(nutrients['energy-kcal_100g'])
  const kjLabel = labelNumber(nutrients['energy-kj_100g']) ?? labelNumber(nutrients.energy_100g)
  let kcal: number
  let estimated = false
  if (kcalLabel !== undefined && kcalLabel >= 0) kcal = kcalLabel
  else if (kjLabel !== undefined && kjLabel >= 0) kcal = kjLabel / 4.184
  else {
    const hasMacros = ['proteins_100g', 'carbohydrates_100g', 'fat_100g'].some(
      (key) => labelNumber(nutrients[key]) !== undefined,
    )
    if (!hasMacros) throw new OffError('label')
    kcal = 4 * (protein + carbs) + 9 * fat
    estimated = true
  }
  if (kcal > 950 || protein + carbs + fat > 105 || fiber > 105) throw new OffError('label')
  const sugar = labelNumber(nutrients.sugars_100g)
  const salt = labelNumber(nutrients.salt_100g)
  const sodium = labelNumber(nutrients.sodium_100g) ?? (salt == null ? undefined : salt / 2.5)
  const serving = labelNumber(p.serving_quantity)
  const validServing = serving !== undefined && serving > 0 && serving <= 2000
  return {
    id: 'off:' + p.code,
    barcode: p.code,
    name:
      labelText(localized, 160) ||
      labelText(p.product_name, 160) ||
      t(locale, 'productCode', { code: p.code }),
    brand: labelText(p.brands, 160) || null,
    source: 'off',
    kcal_per_100g: kcal,
    estimated_kcal: Number(estimated),
    protein_per_100g: protein,
    carbs_per_100g: carbs,
    fat_per_100g: fat,
    ...(sugar != null && sugar >= 0 && sugar <= 100 ? { sugar_per_100g: sugar } : {}),
    ...(sodium != null && sodium >= 0 && sodium <= 100 ? { sodium_mg_per_100g: sodium * 1000 } : {}),
    fiber_per_100g: fiber,
    default_serving_g: validServing ? serving : 100,
    default_serving_label: validServing ? labelText(p.serving_size, 100) || serving + ' g' : '100 g',
    is_favorite: 0,
    use_count: 0,
  }
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

// Space request starts, including searches from a second open sheet in this tab.
let nextRead = 0
const reads: number[] = []
const searches: number[] = []
async function request(url: URL, signal: AbortSignal, search = false) {
  signal.throwIfAborted()
  let wait = nextRead - Date.now()
  while (wait > 0) {
    await pause(wait, signal)
    signal.throwIfAborted()
    wait = nextRead - Date.now()
  }
  const now = Date.now()
  const starts = search ? searches : reads
  while (starts.length && starts[0] <= now - 60_000) starts.shift()
  if (starts.length >= (search ? 10 : 15)) throw new OffError('limit')
  starts.push(now)
  nextRead = now + 600
  // Browsers control User-Agent. Include the application name without a user identifier.
  url.searchParams.set('app_name', 'OpenMacros')
  const response = await fetch(url, {
    signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  })
  if (response.status === 404) throw new OffError('missing')
  if (response.status === 429) throw new OffError('limit')
  if (!response.ok) throw new OffError('network')
  return JSON.parse(await readLimitedText(response)) as unknown
}

interface BarcodeStore {
  foodByBarcode(code: string): Promise<Food | null | undefined>
  saveFood(food: Food): Promise<unknown>
}
export async function resolveBarcode(
  code: string,
  locale: Locale,
  store: BarcodeStore,
  signal: AbortSignal,
  online: boolean,
) {
  if (!validBarcode(code)) throw new OffError('invalid')
  const local = await store.foodByBarcode(code)
  signal.throwIfAborted()
  if (local) return { food: local, cached: true }
  if (!online) throw new OffError('offline')
  const url = new URL('/api/v2/product/' + code + '.json', origin)
  url.searchParams.set('fields', fields(locale))
  const response = lookupSchema.parse(await request(url, signal))
  if (Number(response.status) !== 1) throw new OffError('missing')
  // OFF can return a canonicalized UPC. Keep the scanned digits for repeat offline lookups.
  const product = z.object({}).passthrough().parse(response.product)
  const food = normalizeProduct({ ...product, code }, locale)
  signal.throwIfAborted()
  await store.saveFood(food)
  return { food, cached: false }
}

export async function searchOpenFoodFacts(query: string, locale: Locale, signal: AbortSignal) {
  if (!query.trim()) return []
  const url = new URL('/cgi/search.pl', origin)
  url.search = new URLSearchParams({
    search_terms: query.trim(),
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '20',
    fields: fields(locale),
    lc: locale,
  }).toString()
  const response = searchSchema.parse(await request(url, signal, true))
  const products: Food[] = []
  for (const raw of response.products) {
    try {
      products.push(normalizeProduct(raw, locale))
    } catch (error) {
      if (!(error instanceof OffError)) throw error
    }
  }
  return products
}
