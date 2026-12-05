import { z } from 'zod'
import { maxBackupBytes } from '../domain/backupLimits'
import type { Entry } from '../domain/types'
import { slots } from '../domain/types'

const text = z.string()
const id = text.min(1)
const date = z.iso.date()
const maybeText = text.nullable()
const nonnegative = z.number().nonnegative()
const positive = z.number().positive()
const flag = z.union([z.literal(0), z.literal(1)])
const food = z.strictObject({
  id,
  icon: text.max(32).nullable().default(null),
  barcode: maybeText,
  name: id,
  brand: maybeText,
  source: z.enum(['off', 'custom', 'recipe', 'ai']),
  kcal_per_100g: nonnegative,
  protein_per_100g: nonnegative,
  carbs_per_100g: nonnegative,
  fat_per_100g: nonnegative,
  fiber_per_100g: nonnegative,
  sugar_known: flag.default(0),
  sodium_known: flag.default(0),
  sugar_per_100g: nonnegative,
  sodium_mg_per_100g: nonnegative,
  default_serving_g: positive,
  default_serving_label: text,
  is_favorite: flag,
  use_count: nonnegative.int(),
  last_used_at: maybeText,
  cooked_g: positive.nullable().default(null),
  estimated_kcal: flag,
  is_demo: flag,
  created_at: text,
  updated_at: text,
})
const entry = z.strictObject({
  id,
  date,
  meal_slot: z.enum(slots),
  icon: text.max(32).nullable().default(null),
  capture_id: maybeText.default(null),
  capture_title: maybeText.default(null),
  thumbnail: z
    .string()
    .max(80000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
    .nullable()
    .default(null),
  food_id: id.nullable(),
  batch_id: id.nullable().default(null),
  food_name: id,
  brand: maybeText,
  grams: positive,
  serving_label: maybeText,
  kcal: nonnegative,
  protein_g: nonnegative,
  carbs_g: nonnegative,
  fat_g: nonnegative,
  fiber_g: nonnegative,
  sugar_g: nonnegative.nullable().default(null),
  sodium_mg: nonnegative.nullable().default(null),
  logged_via: z.enum(['search', 'barcode', 'ai_text', 'ai_photo', 'recipe', 'quick', 'copy']),
  created_at: text,
  is_demo: flag,
})
export const tableNames = [
  'foods',
  'recipe_items',
  'measures',
  'recipe_batches',
  'meal_templates',
  'template_items',
  'diary_entries',
  'daily_targets',
  'daily_metrics',
  'app_settings',
  'week_plans',
  'energy_reviews',
] as const
const backupSchema = z.strictObject({
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  tables: z.strictObject({
    foods: z.array(food),
    measures: z.array(z.strictObject({ food_id: id, name: id, grams: positive })).default([]),
    recipe_batches: z.array(z.strictObject({ id, food_id: id, total_g: positive })).default([]),
    meal_templates: z
      .array(
        z.strictObject({
          id,
          name: id,
          pin: z.number().int().min(1).max(3).nullable().default(null),
          slot: z.enum(slots),
        }),
      )
      .default([]),
    template_items: z.array(z.strictObject({ template_id: id, food_id: id, grams: positive })).default([]),
    recipe_items: z.array(
      z.strictObject({ id, recipe_food_id: id, ingredient_food_id: id, grams: positive }),
    ),
    diary_entries: z.array(entry),
    daily_targets: z.array(
      z.strictObject({
        effective_from: date,
        kcal_target: positive,
        protein_g_target: nonnegative,
        carbs_g_target: nonnegative,
        fat_g_target: nonnegative,
        fiber_g_target: nonnegative,
        water_ml_target: positive.int(),
        is_demo: flag,
      }),
    ),
    daily_metrics: z.array(
      z.strictObject({
        date,
        water_ml: nonnegative.int(),
        weight_kg: positive.nullable(),
        notes: maybeText,
        steps_goal: positive.int().default(10000),
        steps: nonnegative.int().default(0),
        walk_kcal: nonnegative.int().default(0),
        exercise_kcal: nonnegative.int().default(0),
        demo_water_ml: nonnegative.int(),
        demo_weight_kg: positive.nullable(),
      }),
    ),
    week_plans: z
      .array(
        z.strictObject({
          effective_from: date,
          training_mask: nonnegative.int().max(127),
          training_delta: z.number().int().min(-1000).max(1000),
          rest_delta: z.number().int().min(-1000).max(1000),
          goal_offset: z.number().int().min(-500).max(500),
        }),
      )
      .default([]),
    energy_reviews: z.array(z.strictObject({ week: date })).default([]),
    app_settings: z.array(z.strictObject({ key: z.literal('demo'), value_json: z.literal('true') })),
  }),
})

export function parseBackup(json: string) {
  if (json.length > maxBackupBytes) throw Error('OpenMacros JSON backups support up to 64 MiB.')
  const raw = JSON.parse(json)
  if (
    raw?.version >= 2 &&
    raw.version <= 5 &&
    !(raw.version >= 4 ? tableNames : tableNames.slice(0, -2)).every((name) =>
      Array.isArray(raw.tables?.[name]),
    )
  )
    throw new Error('Incomplete OpenMacros backup')
  if (raw?.version < 4 && Array.isArray(raw.tables?.foods))
    for (const f of raw.tables.foods) {
      if (f && typeof f === 'object') {
        f.sugar_known = Number(f.sugar_per_100g > 0)
        f.sodium_known = Number(f.sodium_mg_per_100g > 0)
      }
    }
  const result = backupSchema.safeParse(raw)
  if (!result.success) throw new Error('Invalid or unsupported OpenMacros backup')
  return result.data
}

export function diaryCsv(entries: Entry[]) {
  const columns = [
    'date',
    'meal_slot',
    'food_name',
    'brand',
    'grams',
    'serving_label',
    'kcal',
    'protein_g',
    'carbs_g',
    'fat_g',
    'fiber_g',
    'logged_via',
    'sugar_g',
    'sodium_mg',
  ] as const
  function cell(value: string | number | null | undefined) {
    const raw = String(value ?? '')
    // Keep formula-like catalog labels as text, including full-width Japanese operators.
    let safe = raw
    if (typeof value === 'string') {
      if (/^\s*[=+@＝＋－＠-]/u.test(raw)) safe = '\t' + raw
      else if (/^[\t\r\n]/.test(raw)) safe = "'" + raw
    }
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return (
    [columns.join(','), ...entries.map((item) => columns.map((col) => cell(item[col])).join(','))].join(
      '\r\n',
    ) + '\r\n'
  )
}
