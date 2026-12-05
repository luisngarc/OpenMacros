import type { Food, Nutrition, MealSlot, Targets, Trend } from './types'

export const zeroNutrition: Nutrition = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 }
type Density = Pick<
  Food,
  'kcal_per_100g' | 'protein_per_100g' | 'carbs_per_100g' | 'fat_per_100g' | 'fiber_per_100g'
>

export function nutritionFor(food: Density, grams: number): Nutrition {
  const scale = grams / 100
  return {
    kcal: food.kcal_per_100g * scale,
    protein_g: food.protein_per_100g * scale,
    carbs_g: food.carbs_per_100g * scale,
    fat_g: food.fat_per_100g * scale,
    fiber_g: food.fiber_per_100g * scale,
  }
}

export function sumNutrition(items: Nutrition[]): Nutrition {
  return items.reduce(
    (sum, item) => ({
      kcal: sum.kcal + item.kcal,
      protein_g: sum.protein_g + item.protein_g,
      carbs_g: sum.carbs_g + item.carbs_g,
      fat_g: sum.fat_g + item.fat_g,
      fiber_g: sum.fiber_g + item.fiber_g,
    }),
    { ...zeroNutrition },
  )
}

export function macrosFromPercent(kcal: number, protein: number, carbs: number, fat: number) {
  if (
    Math.abs(protein + carbs + fat - 100) > 0.0001 ||
    [kcal, protein, carbs, fat].some((n) => !Number.isFinite(n) || n < 0)
  ) {
    throw new Error('Macro percentages must total 100')
  }
  return { protein_g: (kcal * protein) / 400, carbs_g: (kcal * carbs) / 400, fat_g: (kcal * fat) / 900 }
}

export function tdee(sex: 'male' | 'female', kg: number, cm: number, years: number, factor: number) {
  return (10 * kg + 6.25 * cm - 5 * years + (sex === 'male' ? 5 : -161)) * factor
}

export function localDate(day = new Date()): string {
  return [
    String(day.getFullYear()).padStart(4, '0'),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-')
}

export function dayOffset(date: string, offset: number): string {
  const day = new Date(date + 'T12:00:00')
  day.setDate(day.getDate() + offset)
  return localDate(day)
}

export function defaultSlotForNow(now = new Date()): MealSlot {
  const hour = now.getHours()
  if (hour < 11) return 'breakfast'
  if (hour < 16) return 'lunch'
  if (hour < 21) return 'dinner'
  return 'snacks'
}

export function weekStart(date: string) {
  return dayOffset(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
}

export function proportionalTargets(targets: Targets, kcal: number): Targets {
  const energy = 4 * (targets.protein_g_target + targets.carbs_g_target) + 9 * targets.fat_g_target
  const factor = energy ? kcal / energy : 0
  return {
    ...targets,
    kcal_target: kcal,
    protein_g_target: targets.protein_g_target * factor,
    carbs_g_target: targets.carbs_g_target * factor,
    fat_g_target: targets.fat_g_target * factor,
  }
}

// Each result uses observations from the preceding six calendar days and the date itself.
export function movingWeight(rows: Pick<Trend, 'date' | 'weight_kg'>[]) {
  return rows.map(({ date }, i) => {
    const start = dayOffset(date, -6)
    const weights = rows
      .slice(Math.max(0, i - 6), i + 1)
      .flatMap((row) => (row.date >= start && row.weight_kg !== null ? [row.weight_kg] : []))
    return weights.length ? weights.reduce((sum, kg) => sum + kg, 0) / weights.length : null
  })
}
