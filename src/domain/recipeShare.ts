import { z } from 'zod'
export const densityColumns = [
  'kcal_per_100g',
  'protein_per_100g',
  'carbs_per_100g',
  'fat_per_100g',
  'fiber_per_100g',
] as const
const positive = z.number().positive()
const value = z.number().nonnegative()
const sharedFood = z.strictObject({
  name: z.string().trim().min(1).max(240),
  brand: z.string().max(240).nullable(),
  barcode: z
    .string()
    .regex(/^\d{8,14}$/)
    .nullable(),
  values: z.tuple([value, value, value, value, value]),
  serving: positive,
  label: z.string().max(240),
  cooked: positive.nullable(),
  items: z.array(z.tuple([z.number().int().nonnegative(), positive])).max(500),
})
const schema = z.strictObject({ openmacrosRecipe: z.literal(1), foods: z.array(sharedFood).min(2).max(500) })
export type SharedFood = z.infer<typeof sharedFood>
export type RecipeBundle = z.infer<typeof schema>
export function parseRecipe(json: string): RecipeBundle {
  if (json.length > 1_000_000) throw Error('recipe-invalid')
  const bundle = schema.parse(JSON.parse(json))
  const used = new Set<number>()
  bundle.foods.forEach((f, i) => {
    for (const [child] of f.items) {
      if (child >= i) throw Error('recipe-invalid')
      used.add(child)
    }
  })
  if (used.size !== bundle.foods.length - 1) throw Error('recipe-invalid')
  return bundle
}
