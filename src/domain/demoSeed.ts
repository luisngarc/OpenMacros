import type { Food, MealSlot } from './types'
import { dayOffset } from './nutrition'

export type DemoFood =
  | 'Rolled oats'
  | 'Greek yogurt'
  | 'Blueberries'
  | 'Grilled chicken breast'
  | 'Steamed brown rice'
  | 'Roasted salmon'
  | 'Baked sweet potato'
  | 'Baby spinach'
  | 'Roasted almonds'
  | 'Honeycrisp apple'
  | 'Blueberry oat bowl'
export type DemoNames = Record<DemoFood, string>

const demoIcons: Record<DemoFood, string> = {
  'Rolled oats': 'grain',
  'Greek yogurt': 'yogurt',
  Blueberries: 'berry',
  'Grilled chicken breast': 'chicken',
  'Steamed brown rice': 'rice',
  'Roasted salmon': 'fish',
  'Baked sweet potato': 'potato',
  'Baby spinach': 'leaf',
  'Roasted almonds': 'nut',
  'Honeycrisp apple': 'apple',
  'Blueberry oat bowl': 'bowl',
}
function food(
  names: DemoNames | undefined,
  name: DemoFood,
  kcal: number,
  p: number,
  c: number,
  f: number,
  fiber: number,
  serving: number,
): Food {
  return {
    id: 'demo:' + name.toLowerCase().replaceAll(' ', '-'),
    name: names?.[name] ?? name,
    icon: demoIcons[name],
    brand: null,
    barcode: null,
    source: 'custom',
    kcal_per_100g: kcal,
    protein_per_100g: p,
    carbs_per_100g: c,
    fat_per_100g: f,
    fiber_per_100g: fiber,
    default_serving_g: serving,
    default_serving_label: serving + ' g',
    is_favorite: 0,
    use_count: 0,
  }
}

export function demoSeed(today: string, names?: DemoNames) {
  const oats = food(names, 'Rolled oats', 389, 16.9, 66.3, 6.9, 10.6, 50)
  const yogurt = food(names, 'Greek yogurt', 73, 9.9, 3.9, 2, 0, 170)
  const berries = food(names, 'Blueberries', 57, 0.74, 14.5, 0.33, 2.4, 80)
  const chicken = food(names, 'Grilled chicken breast', 165, 31, 0, 3.6, 0, 160)
  const rice = food(names, 'Steamed brown rice', 123, 2.7, 25.6, 1, 1.6, 180)
  const salmon = food(names, 'Roasted salmon', 206, 22, 0, 12, 0, 150)
  const potato = food(names, 'Baked sweet potato', 90, 2, 20.7, 0.15, 3.3, 180)
  const spinach = food(names, 'Baby spinach', 23, 2.9, 3.6, 0.4, 2.2, 60)
  const almond = food(names, 'Roasted almonds', 598, 21, 21, 53, 12, 30)
  const apple = food(names, 'Honeycrisp apple', 52, 0.3, 14, 0.2, 2.4, 160)
  const recipe = { ...food(names, 'Blueberry oat bowl', 0, 0, 0, 0, 0, 300), source: 'recipe' as const }
  const ingredients = [oats, yogurt, berries].map((item) => ({
    ingredient_food_id: item.id,
    grams: item.default_serving_g,
  }))
  for (const key of [
    'kcal_per_100g',
    'protein_per_100g',
    'carbs_per_100g',
    'fat_per_100g',
    'fiber_per_100g',
  ] as const) {
    recipe[key] =
      [oats, yogurt, berries].reduce(
        (sum, ingredient) => sum + ingredient[key] * ingredient.default_serving_g,
        0,
      ) / recipe.default_serving_g
  }
  const foods = [oats, yogurt, berries, chicken, rice, salmon, potato, spinach, almond, apple, recipe]
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = dayOffset(today, i - 6)
    const meals: { slot: MealSlot; food: Food; grams: number }[] = []
    function add(slot: MealSlot, item: Food, grams: number) {
      meals.push({ slot, food: item, grams })
    }
    if (i % 2) add('breakfast', recipe, 300)
    else {
      add('breakfast', yogurt, 180)
      add('breakfast', oats, 55 + i * 2)
      add('breakfast', berries, 85)
    }
    add('lunch', i % 2 ? salmon : chicken, 180 + i * 3)
    add('lunch', rice, 200 + i * 2)
    add('lunch', spinach, 65)
    if (i < 6) {
      add('dinner', i % 2 ? chicken : salmon, 200)
      add('dinner', potato, 240)
      add('dinner', spinach, 90)
    }
    add('snacks', i % 2 ? apple : almond, i % 2 ? 150 : 35)
    return {
      date,
      meals,
      water: [1750, 2000, 2250, 1750, 2500, 2000, 1250][i],
      weight: [72.6, 72.4, 72.5, 72.2, 72.3, 72.1, 72.2][i],
    }
  })
  return { foods, recipe, ingredients, days }
}
