import { describe, expect, it } from 'vitest'
import {
  defaultSlotForNow,
  movingWeight,
  proportionalTargets,
  macrosFromPercent,
  nutritionFor,
  sumNutrition,
  tdee,
} from '../../src/domain/nutrition'

describe('nutrition', () => {
  const values = {
    kcal_per_100g: 389,
    protein_per_100g: 16.9,
    carbs_per_100g: 66.3,
    fat_per_100g: 6.9,
    fiber_per_100g: 10.6,
  }
  it('scales partial and zero portions without rounding stored values', () => {
    expect(nutritionFor(values, 0).kcal).toBe(0)
    const half = nutritionFor(values, 50.5)
    expect(half.protein_g).toBeCloseTo(8.5345, 10)
    expect(sumNutrition([half, half]).carbs_g).toBeCloseTo(66.963, 10)
    expect(sumNutrition([]).kcal).toBe(0)
  })
  it('balances macro targets by energy density', () => {
    expect(macrosFromPercent(1800, 30, 45, 25)).toEqual({ protein_g: 135, carbs_g: 202.5, fat_g: 50 })
    expect(() => macrosFromPercent(1800, 30, 45, 30)).toThrow()
  })
  it('selects meal slots at the local hour boundaries', () => {
    for (const [hour, minute, slot] of [
      [0, 0, 'breakfast'],
      [10, 59, 'breakfast'],
      [11, 0, 'lunch'],
      [15, 59, 'lunch'],
      [16, 0, 'dinner'],
      [20, 59, 'dinner'],
      [21, 0, 'snacks'],
      [23, 59, 'snacks'],
    ] as const)
      expect(defaultSlotForNow(new Date(2026, 0, 1, hour, minute))).toBe(slot)
  })
  it('averages only measured weights within seven calendar days', () => {
    expect(
      movingWeight([
        { date: '2026-11-01', weight_kg: null },
        { date: '2026-11-02', weight_kg: 70 },
        { date: '2026-11-05', weight_kg: 72 },
        { date: '2026-11-08', weight_kg: null },
        { date: '2026-11-09', weight_kg: 74 },
        { date: '2026-11-20', weight_kg: null },
      ]),
    ).toEqual([null, 70, 71, 71, 73, null])
  })
  it('scales gram targets to TDEE with the same energy shares', () => {
    const old = {
      kcal_target: 2000,
      protein_g_target: 100,
      carbs_g_target: 200,
      fat_g_target: 50,
      fiber_g_target: 30,
      water_ml_target: 2000,
    }
    const result = proportionalTargets(old, 1980)
    expect(result).toEqual({
      ...old,
      kcal_target: 1980,
      protein_g_target: 120,
      carbs_g_target: 240,
      fat_g_target: 60,
    })
    expect(
      proportionalTargets({ ...old, protein_g_target: 0, carbs_g_target: 0, fat_g_target: 0 }, 1900)
        .fat_g_target,
    ).toBe(0)
  })
  it('applies both Mifflin-St Jeor constants and activity factors', () => {
    expect(tdee('male', 75, 180, 30, 1.2)).toBe(2076)
    expect(tdee('female', 75, 180, 30, 1.55)).toBeCloseTo(2424.2)
  })
})
