import { afterEach, describe, expect, it, vi } from 'vitest'
import fixture from './fixtures/off-product.json'
import { normalizeProduct, resolveBarcode, validBarcode, OffError } from '../../src/services/openFoodFacts'
import type { Food } from '../../src/domain/types'

// Selected fields from https://world.openfoodfacts.org/api/v2/product/3017620422003.json (Open Food Facts, ODbL).
describe('Open Food Facts nutrition labels', () => {
  it('reads the complete nutrition panel and falls back to 100 g', () => {
    expect(normalizeProduct(fixture, 'en')).toMatchObject({
      id: 'off:3017620422003',
      kcal_per_100g: 539,
      protein_per_100g: 6.3,
      default_serving_g: 100,
    })
  })
  it('reads normalized sodium in grams, and keeps missing sugar separate from zero', () => {
    const normalize = (values: Record<string, number>) =>
      normalizeProduct({ ...fixture, nutriments: { 'energy-kcal_100g': 15, ...values } }, 'en')
    expect(normalize({ sodium_100g: 0.04, sugars_100g: 0 })).toMatchObject({
      sodium_mg_per_100g: 40,
      sugar_per_100g: 0,
    })
    expect(normalize({ salt_100g: 1 }).sodium_mg_per_100g).toBe(400)
    expect(normalize({}).sugar_per_100g).toBeUndefined()
  })
  it('prefers the requested language and validates serving quantity', () => {
    const product = {
      ...fixture,
      product_name_es: 'Crema',
      serving_quantity: '15',
      serving_size: '1 cuchara',
    }
    expect(normalizeProduct(product, 'es')).toMatchObject({
      name: 'Crema',
      default_serving_g: 15,
      default_serving_label: '1 cuchara',
    })
    expect(normalizeProduct({ ...product, serving_quantity: 2001 }, 'en')).toMatchObject({
      name: 'Nutella',
      default_serving_g: 100,
    })
  })
  it('cleans localized product text, limits label length and preserves the original product name as a fallback', () => {
    const raw = {
      ...fixture,
      product_name_fr: '  Cafe' + String.fromCodePoint(0x301, 0x202e) + ' noir ',
      brands: 'A'.repeat(250),
    }
    const localized = normalizeProduct(raw, 'fr')
    expect(localized.name).toBe('Café noir')
    expect(localized.brand).toHaveLength(160)
    expect(normalizeProduct({ ...raw, product_name_fr: null }, 'fr').name).toBe(fixture.product_name)
  })
  it('converts kJ and tolerates missing or negative macro data', () => {
    const product = { ...fixture, nutriments: { 'energy-kj_100g': '418.4', proteins_100g: -8 } }
    const food = normalizeProduct(product, 'en')
    expect(food.kcal_per_100g).toBeCloseTo(100, 8)
    expect(food).toMatchObject({ protein_per_100g: 0, estimated_kcal: 0 })
  })
  it('estimates energy when only macronutrients are supplied', () => {
    expect(
      normalizeProduct({ ...fixture, nutriments: { carbohydrates_100g: 10, fat_100g: 2 } }, 'en'),
    ).toMatchObject({ kcal_per_100g: 58, estimated_kcal: 1 })
  })
  it.each([
    { 'energy-kcal_100g': 951 },
    { proteins_100g: 80, carbohydrates_100g: 40 },
    { 'energy-kcal_100g': 100, fiber_100g: 500 },
    {},
  ])('rejects unusable labels', (nutriments) => {
    expect(() => normalizeProduct({ ...fixture, nutriments }, 'en')).toThrow(OffError)
  })
  it('accepts retail EAN/UPC lengths and rejects URLs or arbitrary identifiers', () => {
    for (const code of ['12345678', '012345678905', '3017620422003']) expect(validBarcode(code)).toBe(true)
    for (const code of ['', '0001', '1234abcd', '123456789', 'http://example.test/'])
      expect(validBarcode(code)).toBe(false)
  })
})

describe('cache-first barcode resolution', () => {
  afterEach(() => vi.unstubAllGlobals())
  const code = fixture.code
  const food = normalizeProduct(fixture, 'en')
  it('returns a local product offline without fetching', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const result = await resolveBarcode(
      code,
      'en',
      { foodByBarcode: async () => food, saveFood: vi.fn() },
      new AbortController().signal,
      false,
    )
    expect(result).toEqual({ food, cached: true })
    expect(fetch).not.toHaveBeenCalled()
  })
  it('fetches and stores the product once, then serves it offline', async () => {
    let saved: Food | null = null
    const store = {
      foodByBarcode: async () => saved,
      saveFood: async (value: Food) => {
        saved = value
      },
    }
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: 1, product: fixture }))
    vi.stubGlobal('fetch', fetch)
    expect((await resolveBarcode(code, 'en', store, new AbortController().signal, true)).cached).toBe(false)
    expect((await resolveBarcode(code, 'en', store, new AbortController().signal, false)).cached).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('reports an uncached offline barcode and never stores a missing product', async () => {
    const store = { foodByBarcode: async () => null, saveFood: vi.fn() }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 0 })))
    await expect(
      resolveBarcode(code, 'en', store, new AbortController().signal, false),
    ).rejects.toMatchObject({ kind: 'offline' })
    await expect(resolveBarcode(code, 'en', store, new AbortController().signal, true)).rejects.toMatchObject(
      { kind: 'missing' },
    )
    expect(store.saveFood).not.toHaveBeenCalled()
  })
})
