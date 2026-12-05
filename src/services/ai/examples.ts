import { t, type MessageKey } from '../../i18n/strings'
import type { Locale } from '../../domain/types'
import { parseMeal, type AiMealItem } from './types'

type FoodKey = Extract<MessageKey, `food${string}`>
type ExampleRow = [FoodKey, number, number, number, number, number, number, AiMealItem['confidence']]
const examples: { title: FoodKey; text?: 'demoYogurtText' | 'demoToastText'; items: ExampleRow[] }[] = [
  {
    title: 'foodYogurtWithOatsAndBerries',
    text: 'demoYogurtText',
    items: [
      ['foodPlainGreekYogurt', 170, 100, 17, 6, 0.6, 0, 'high'],
      ['foodRolledOats', 35, 133, 4.6, 23.7, 2.4, 3.5, 'medium'],
      ['foodBlueberries', 50, 29, 0.4, 7.3, 0.2, 1.2, 'medium'],
    ],
  },
  {
    title: 'foodTomatoToastWithOliveOil',
    text: 'demoToastText',
    items: [
      ['foodWholeWheatBread', 60, 148, 7.8, 24.6, 2.1, 4.1, 'medium'],
      ['foodGratedTomato', 40, 7, 0.4, 1.6, 0.1, 0.5, 'medium'],
      ['foodOliveOil', 5, 45, 0, 0, 5, 0, 'low'],
    ],
  },
  {
    title: 'foodChickenAndRiceBowl',
    items: [
      ['foodGrilledChickenBreast', 150, 248, 46.5, 0, 5.4, 0, 'medium'],
      ['foodCookedBrownRice', 140, 172, 3.8, 35.8, 1.4, 2.2, 'medium'],
      ['foodAvocado', 45, 72, 0.9, 3.8, 6.6, 3, 'low'],
      ['foodCherryTomatoes', 55, 10, 0.5, 2.1, 0.1, 0.7, 'medium'],
    ],
  },
]
export function example(index: number, locale: Locale) {
  const sample = examples[index]
  return {
    text: sample.text ? t(locale, sample.text) : '',
    image: index === 2 ? '/images/chicken-bowl.jpg' : undefined,
    result: parseMeal({
      meal_summary: t(locale, sample.title),
      warnings: [],
      items: sample.items.map(
        ([key, estimated_grams, kcal, protein_g, carbs_g, fat_g, fiber_g, confidence]) => ({
          name: t(locale, key),
          estimated_grams,
          kcal,
          protein_g,
          carbs_g,
          fat_g,
          fiber_g,
          confidence,
        }),
      ),
    }),
  }
}
