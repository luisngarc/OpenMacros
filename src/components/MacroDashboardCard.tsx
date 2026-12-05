import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Droplets, Fat, Flame, Minus, Pencil, Plus, Protein, Carbs, Steps } from './Pixels'
import type { ActivityLog, Day, Locale, Units } from '../domain/types'
import { number, t } from '../i18n/strings'
import { sumNutrition } from '../domain/nutrition'
import { db } from '../db/client'
import EnergyReading from './EnergyReading'
import { PixelRing } from './PixelRing'
import { LocalDialog } from './LocalDialog'

export const macroIcons = { protein: Protein, carbs: Carbs, fat: Fat }
export const macroKeys = ['protein', 'carbs', 'fat'] as const
const shortLabels = { protein: 'protein', carbs: 'carbsShort', fat: 'fatShort' } as const
const activityFields = {
  steps: 'stepsToday',
  steps_goal: 'dailyStepsGoal',
  walk_kcal: 'walking',
  exercise_kcal: 'exercise',
} as const

export default function MacroDashboardCard({
  day,
  date,
  locale,
  units,
  onWater,
  changed,
  notice,
}: {
  day: Day
  date: string
  locale: Locale
  units: Units
  onWater: (delta: number) => void
  changed: () => void
  notice: (m: string) => void
}) {
  const values = sumNutrition(day.entries)
  const remaining = day.targets.kcal_target - values.kcal
  const activity = day.activity ?? { steps: 0, steps_goal: 10000, walk_kcal: 0, exercise_kcal: 0 }
  const [page, setPage] = useState(0)
  const [details, setDetails] = useState(false)
  const [editing, setEditing] = useState<ActivityLog>()
  const [saving, setSaving] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const stripId = useId()
  const fraction = values.kcal / day.targets.kcal_target
  const status = !day.entries.length
    ? 'noMealsYet'
    : fraction > 1
      ? 'exceeded'
      : fraction === 1
        ? 'onTrack'
        : 'loggedToday'
  const sweep = date
  useLayoutEffect(() => setExpanded(false), [date])
  const imperial = units === 'imperial'
  const volumeScale = imperial ? 29.5735295625 : 1000
  function go(index: number) {
    const el = track.current
    if (!el) return
    // Keep button and keyboard navigation in sync with the slide that accepts focus.
    el.scrollTo({ left: el.clientWidth * index, behavior: 'instant' })
    setPage(index)
  }
  return (
    <section className="daily-carousel" data-carousel aria-label={t(locale, 'dailyLogTitle')}>
      <div
        className="daily-slides"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget
          if (el.clientWidth) setPage(Math.max(0, Math.min(1, Math.round(el.scrollLeft / el.clientWidth))))
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            e.stopPropagation()
            go(e.key === 'ArrowRight' ? 1 : 0)
          }
        }}
      >
        <div className="daily-slide" inert={page !== 0}>
          <button
            type="button"
            className="energy-window mac-window"
            aria-expanded={expanded}
            aria-controls={stripId}
            onClick={() => setExpanded(!expanded)}
          >
            <span className="mac-title">
              <span>{t(locale, 'dailyLogTitle')}</span>
              <span className="lcd-status" data-status={status}>
                <i />
                {t(locale, status)}
              </span>
            </span>
            <span className="energy-main">
              <span className="energy-copy">
                <EnergyReading remaining={remaining} locale={locale} />
                <span className="energy-label">
                  {t(locale, remaining < 0 ? 'kcalOverTarget' : 'kcalRemaining')}
                </span>
              </span>
              <PixelRing key={sweep} sweep={sweep} value={fraction}>
                <Flame size={25} />
              </PixelRing>
            </span>
            <span className="energy-strip" id={stripId} aria-hidden={!expanded}>
              <span className="strip-clip">
                <span className="strip-content">
                  <span>
                    {t(locale, 'consumed')} <b>{number(values.kcal, locale)} kcal</b>
                  </span>
                  <span>
                    {t(locale, 'target')} <b>{number(day.targets.kcal_target, locale)} kcal</b>
                  </span>
                </span>
              </span>
            </span>
          </button>
          <div className="macro-cards">
            {macroKeys.map((key) => {
              const value = values[`${key}_g`],
                target = day.targets[`${key}_g_target`],
                delta = target - value,
                Icon = macroIcons[key]
              return (
                <button
                  key={key}
                  className={'macro-row macro-card ' + key}
                  data-over={delta < 0}
                  onClick={() => setDetails(true)}
                >
                  <EnergyReading remaining={delta} locale={locale} macro />
                  <span className="macro-label">{t(locale, shortLabels[key])}</span>
                  <span className="sr-only">{t(locale, delta < 0 ? 'over' : 'left')}</span>
                  <PixelRing
                    key={sweep}
                    sweep={sweep}
                    value={target > 0 ? value / target : Number(value > 0)}
                    color={'var(--macro-' + key + ')'}
                  >
                    <Icon size={20} />
                  </PixelRing>
                  <span className="sr-only">
                    {t(locale, 'consumed')} {number(value, locale, 1)} g / {number(target, locale)} g
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="daily-slide activity-slide" inert={page !== 1}>
          <div className="activity-cards">
            <button className="activity-card mac-window" onClick={() => setEditing({ ...activity })}>
              <span>{t(locale, 'stepsToday')}</span>
              <strong>{number(activity.steps, locale)}</strong>
              <PixelRing value={activity.steps / activity.steps_goal} color="var(--lcd-active)">
                <Steps size={20} />
              </PixelRing>
              <small>/ {number(activity.steps_goal, locale)}</small>
            </button>
            <button className="activity-card mac-window" onClick={() => setEditing({ ...activity })}>
              <span>{t(locale, 'burned')}</span>
              <strong>
                {number(activity.walk_kcal + activity.exercise_kcal, locale)}
                <small> kcal</small>
              </strong>
              <span>
                {t(locale, 'walking')} · {activity.walk_kcal}
              </span>
              <span>
                {t(locale, 'exercise')} · {activity.exercise_kcal}
              </span>
              <Pencil size={16} />
            </button>
          </div>
          <section className="water-card mac-window">
            <span className="water-icon">
              <Droplets size={23} />
            </span>
            <div>
              <h2>{t(locale, 'water')}</h2>
              <span>
                {number(day.water_ml / volumeScale, locale, 2)} /{' '}
                {number(day.targets.water_ml_target / volumeScale, locale, 2)} {imperial ? 'fl oz' : 'L'}
              </span>
              <progress
                aria-label={t(locale, 'water')}
                max={day.targets.water_ml_target}
                value={day.water_ml}
              />
            </div>
            <div className="water-actions">
              {[-250, 250, 500].map((delta) => (
                <button
                  key={delta}
                  disabled={delta < 0 && !day.water_ml}
                  onClick={() => onWater(delta)}
                  aria-label={
                    (delta > 0 ? '+' : '−') +
                    number(Math.abs(delta) / (imperial ? 29.5735295625 : 1), locale, 1) +
                    (imperial ? ' fl oz' : ' ml')
                  }
                >
                  {delta === 500 ? '++' : delta > 0 ? <Plus size={14} /> : <Minus size={14} />}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
      <div className="slide-dots">
        {(['nutritionPage', 'activityPage'] as const).map((label, i) => (
          <button key={label} aria-label={t(locale, label)} aria-pressed={page === i} onClick={() => go(i)}>
            <i />
          </button>
        ))}
      </div>
      {details && (
        <LocalDialog title={t(locale, 'nutrientDetail')} locale={locale} close={() => setDetails(false)}>
          <div className="metric-lines">
            <p>
              <span>{t(locale, 'consumed')}</span>
              <b>{number(values.kcal, locale)} kcal</b>
            </p>
            <p>
              <span>{t(locale, 'target')}</span>
              <b>{number(day.targets.kcal_target, locale)} kcal</b>
            </p>
            {([...macroKeys, 'fiber'] as const).map((key) => (
              <p key={key}>
                <span>{t(locale, key)}</span>
                <b>
                  {number(values[`${key}_g`], locale, 1)} / {number(day.targets[`${key}_g_target`], locale)} g
                </b>
              </p>
            ))}
            <details className="micro-detail">
              <summary>
                {t(locale, 'sugarG')} · {t(locale, 'sodiumMg')}
              </summary>
              {(['sugar_g', 'sodium_mg'] as const).map((field, i) => {
                const known = day.entries.flatMap((e) => (e[field] == null ? [] : [e[field]!]))
                return (
                  <p key={field}>
                    <span>
                      {t(locale, i ? 'sodiumMg' : 'sugarG')}
                      <small>
                        {t(locale, 'nutrientCoverage')} {known.length}/{day.entries.length}
                      </small>
                    </span>
                    <b>
                      {known.length
                        ? number(
                            known.reduce((a, b) => a + b, 0),
                            locale,
                            1,
                          )
                        : '—'}
                    </b>
                  </p>
                )
              })}
            </details>
          </div>
        </LocalDialog>
      )}
      {editing && (
        <LocalDialog title={t(locale, 'activityLog')} locale={locale} close={() => setEditing(undefined)}>
          <form
            className="mac-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (saving) return
              setSaving(true)
              try {
                await db.setActivity(date, editing)
                changed()
                setEditing(undefined)
              } catch (err) {
                notice(String(err))
              } finally {
                setSaving(false)
              }
            }}
          >
            <p>{t(locale, 'manualActivity')}</p>
            {(Object.keys(activityFields) as (keyof ActivityLog)[]).map((key) => (
              <label key={key}>
                {t(locale, activityFields[key])}
                {key.endsWith('kcal') ? ' (kcal)' : ''}
                <input
                  type="number"
                  step="1"
                  min={key === 'steps_goal' ? 1 : 0}
                  max="1000000"
                  required
                  value={Number.isNaN(editing[key]) ? '' : editing[key]}
                  onChange={(e) => setEditing({ ...editing, [key]: e.target.valueAsNumber })}
                />
              </label>
            ))}
            <button className="button primary" disabled={saving}>
              {t(locale, 'save')}
            </button>
          </form>
        </LocalDialog>
      )}
    </section>
  )
}
