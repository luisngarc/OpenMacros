import { useState } from 'react'
import { ArrowDownRight, ChevronDown, ChartNoAxesColumn } from './Pixels'
import type { Entry, Locale, MealSlot } from '../domain/types'
import { slots } from '../domain/types'
import { number, slotName, t } from '../i18n/strings'
import { sumNutrition } from '../domain/nutrition'
export default function MealDistribution({
  locale,
  entries,
  openMeal,
}: {
  locale: Locale
  entries: Record<MealSlot, Entry[]>
  openMeal: (slot: MealSlot) => void
}) {
  const [metric, setMetric] = useState<'kcal' | 'protein_g'>('kcal')
  const rows = slots.map((slot) => ({ slot, value: sumNutrition(entries[slot])[metric] })),
    total = rows.reduce((n, r) => n + r.value, 0)
  const unit = metric === 'kcal' ? 'kcal' : 'g'
  return (
    <details className="meal-distribution">
      <summary>
        <ChartNoAxesColumn size={17} />
        <span>{t(locale, 'mealDistribution')}</span>
        <span aria-hidden="true" className="mix-strip">
          {rows.map((r) => (
            <i
              key={r.slot}
              data-slot={r.slot}
              style={{ width: total ? (100 * r.value) / total + '%' : '0' }}
            />
          ))}
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="mix-detail">
        <div className="mix-metric" aria-label={t(locale, 'mealDistribution')}>
          <button aria-pressed={metric === 'kcal'} onClick={() => setMetric('kcal')}>
            {t(locale, 'calories')}
          </button>
          <button aria-pressed={metric === 'protein_g'} onClick={() => setMetric('protein_g')}>
            {t(locale, 'protein')}
          </button>
        </div>
        {total === 0 && <p className="om-hint">{t(locale, 'emptyMix')}</p>}
        {rows.map((r) => (
          <button className="mix-row" key={r.slot} onClick={() => openMeal(r.slot)}>
            <span>{slotName(locale, r.slot)}</span>
            <i className="mix-level" aria-hidden="true">
              <i data-slot={r.slot} style={{ transform: 'scaleX(' + (total ? r.value / total : 0) + ')' }} />
            </i>
            <b>
              {number(r.value, locale, metric === 'kcal' ? 0 : 1)} {unit}
            </b>
            <small>{number(total ? (100 * r.value) / total : 0, locale)}%</small>
            <ArrowDownRight size={14} />
          </button>
        ))}
      </div>
    </details>
  )
}
