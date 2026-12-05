import { z } from 'zod'
import type { Locale, Nutrition, Portion } from '../../domain/types'

export const AiMealItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    estimated_grams: z.number().positive().max(5000),
    serving_note: z.string().max(80).optional(),
    kcal: z.number().min(0).max(5000),
    protein_g: z.number().min(0).max(500),
    carbs_g: z.number().min(0).max(1000),
    fat_g: z.number().min(0).max(500),
    fiber_g: z.number().min(0).max(200).default(0),
    confidence: z.enum(['high', 'medium', 'low']),
    assumptions: z.string().max(160).optional(),
  })
  .strict()

export const AiMealParseResultSchema = z
  .object({
    meal_summary: z.string().max(120),
    items: z.array(AiMealItemSchema).min(1).max(20),
    warnings: z.array(z.string().max(160)).max(20).default([]),
  })
  .strict()

export type AiMealItem = z.infer<typeof AiMealItemSchema>
export type MealEstimate = z.infer<typeof AiMealParseResultSchema>
export type MealInput = { locale: Locale; text: string; image?: string; correction?: boolean }
export const nutrientKeys = [
  'kcal',
  'protein_g',
  'carbs_g',
  'fat_g',
  'fiber_g',
] as const satisfies readonly (keyof Nutrition)[]

export type Failure =
  | 'config'
  | 'destination'
  | 'auth'
  | 'limit'
  | 'ollama'
  | 'network'
  | 'provider'
  | 'output'
  | 'empty'
  | 'image'
  | 'save'
  | 'timeout'
export class EstimateError extends Error {
  code: Failure
  constructor(code: Failure) {
    super(code)
    this.code = code
  }
}

export function parseMeal(value: unknown): MealEstimate {
  let payload = value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    const fence = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed)
    try {
      payload = JSON.parse(fence ? fence[1] : trimmed)
    } catch {
      throw new EstimateError('output')
    }
  }
  if (
    payload &&
    typeof payload === 'object' &&
    'items' in payload &&
    Array.isArray(payload.items) &&
    payload.items.length === 0
  ) {
    throw new EstimateError('empty')
  }
  const parsed = AiMealParseResultSchema.safeParse(payload)
  if (!parsed.success) throw new EstimateError('output')
  return parsed.data
}

export function energyMismatch(item: AiMealItem): boolean {
  const fromMacros = 4 * (item.protein_g + item.carbs_g) + 9 * item.fat_g
  return item.kcal > 30 && Math.abs(fromMacros - item.kcal) / item.kcal > 0.2
}

export function scaleItem(item: AiMealItem, grams: number): AiMealItem {
  const scaled = { ...item, estimated_grams: grams }
  for (const key of nutrientKeys) scaled[key] = item[key] * (grams / item.estimated_grams)
  return scaled
}

export function toPortion(item: AiMealItem, source: 'custom' | 'ai' = 'ai'): Portion {
  const per100 = scaleItem(item, 100)
  return {
    grams: item.estimated_grams,
    food: {
      id: crypto.randomUUID(),
      name: item.name,
      source,
      barcode: null,
      brand: null,
      is_favorite: 0,
      use_count: 0,
      default_serving_g: item.estimated_grams,
      default_serving_label: item.serving_note || `${item.estimated_grams} g`,
      kcal_per_100g: per100.kcal,
      protein_per_100g: per100.protein_g,
      carbs_per_100g: per100.carbs_g,
      fat_per_100g: per100.fat_g,
      fiber_per_100g: per100.fiber_g,
      estimated_kcal: source === 'ai' ? 1 : 0,
    },
  }
}
