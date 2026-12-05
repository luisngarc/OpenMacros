import type { Targets, Trend, WeekPlan } from './types'

export const defaultPlan: WeekPlan = { training_mask: 0, training_delta: 0, rest_delta: 0, goal_offset: 0 }

export function applyProfile(targets: Targets, plan: WeekPlan, date: string): Targets {
  const weekday = (new Date(date + 'T12:00:00').getDay() + 6) % 7
  const delta = plan.training_mask & (1 << weekday) ? plan.training_delta : plan.rest_delta
  if (!delta) return targets
  const kcal = Math.max(1, targets.kcal_target + delta)
  const scale = kcal / targets.kcal_target
  return {
    ...targets,
    kcal_target: kcal,
    protein_g_target: targets.protein_g_target * scale,
    carbs_g_target: targets.carbs_g_target * scale,
    fat_g_target: targets.fat_g_target * scale,
  }
}

// Compare two seven-day averages at their actual mean observation dates. This
// is an energy-balance approximation over the logged period, not a forecast.
export function adaptiveEstimate(rows: Trend[], base: number, plan: WeekPlan) {
  const history = rows.slice(-21)
  const logged = history.filter((r) => r.kcal > 0)
  if (history.length < 21 || logged.length < 18) return null
  const weights = (rows: Trend[]) =>
    rows.flatMap((r) =>
      r.weight_kg === null ? [] : [{ kg: r.weight_kg, day: Date.parse(r.date) / 86400000 }],
    )
  const first = weights(history.slice(0, 7)),
    last = weights(history.slice(-7))
  if (first.length < 3 || last.length < 3) return null
  const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length
  const slope =
    (mean(last.map((r) => r.kg)) - mean(first.map((r) => r.kg))) /
    (mean(last.map((r) => r.day)) - mean(first.map((r) => r.day)))
  const expenditure = Math.round(mean(logged.map((r) => r.kcal)) - slope * 7700)
  if (!Number.isFinite(expenditure) || expenditure < 1000 || expenditure > 6000 || Math.abs(slope) > 0.2)
    return null
  const trainingDays = Array.from({ length: 7 }, (_, i) => (plan.training_mask >> i) & 1).reduce(
    (a, b) => a + b,
    0,
  )
  const weeklyOffset = (trainingDays * plan.training_delta + (7 - trainingDays) * plan.rest_delta) / 7
  const desired = expenditure + plan.goal_offset - weeklyOffset
  const change = Math.max(-100, Math.min(100, Math.round((desired - base) / 25) * 25))
  return { expenditure, change: base + change >= 1200 ? change : 0, logged: logged.length, kgWeek: slope * 7 }
}
