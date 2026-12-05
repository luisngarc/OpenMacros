export type { Locale } from '../i18n/languages'
import type { Locale } from '../i18n/languages'
export type Units = 'metric' | 'imperial'
export const slots = ['breakfast', 'lunch', 'dinner', 'snacks'] as const
export type MealSlot = (typeof slots)[number]
export type Via = 'search' | 'barcode' | 'ai_text' | 'ai_photo' | 'recipe' | 'quick' | 'copy'
export interface Nutrition {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fiber_g: number
}
export type FoodFilter = 'all' | 'favorites' | 'recipe' | 'custom'
export type LogReceipt = {
  date: string
  slot: MealSlot
  name: string
  entries: { id: string; grams: number }[]
}
export interface Food {
  icon?: string | null
  id: string
  barcode: string | null
  name: string
  brand: string | null
  source: 'custom' | 'recipe' | 'off' | 'ai'
  kcal_per_100g: number
  protein_per_100g: number
  carbs_per_100g: number
  fat_per_100g: number
  fiber_per_100g: number
  sugar_per_100g?: number
  sodium_mg_per_100g?: number
  sugar_known?: number
  sodium_known?: number
  default_serving_g: number
  default_serving_label: string
  is_favorite: number
  use_count: number
  last_used_at?: string | null
  cooked_g?: number | null
  estimated_kcal?: number
}
export interface Entry extends Nutrition {
  icon?: string | null
  is_demo?: number
  capture_id?: string | null
  capture_title?: string | null
  thumbnail?: string | null
  sugar_g?: number | null
  sodium_mg?: number | null
  batch_id?: string | null
  id: string
  date: string
  meal_slot: MealSlot
  food_id: string | null
  food_name: string
  brand: string | null
  grams: number
  serving_label: string | null
  logged_via: Via
  created_at: string
}
export interface Targets {
  kcal_target: number
  protein_g_target: number
  carbs_g_target: number
  fat_g_target: number
  fiber_g_target: number
  water_ml_target: number
}
export interface WeekPlan {
  training_mask: number
  training_delta: number
  rest_delta: number
  goal_offset: number
}
export interface ActivityLog {
  steps: number
  steps_goal: number
  walk_kcal: number
  exercise_kcal: number
}
export interface Day {
  base_targets?: Targets
  activity?: ActivityLog
  entries: Entry[]
  targets: Targets
  water_ml: number
  weight_kg: number | null
}
export interface Trend extends Nutrition {
  entry_count: number
  carbs_g_target?: number
  fat_g_target?: number
  date: string
  weight_kg: number | null
  kcal_target: number
  protein_g_target: number
}
export interface Portion {
  food: Food
  grams: number
}
export interface Ingredient {
  ingredient_food_id: string
  grams: number
}
export interface LogProps {
  date: string
  slot: MealSlot
  locale: Locale
  units: Units
  onClose: () => void
  onSaved: () => void
}
