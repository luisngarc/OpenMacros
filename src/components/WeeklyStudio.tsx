import { useEffect, useState } from 'react'
import { db } from '../db/client'
import { dayOffset, localDate, weekStart } from '../domain/nutrition'
import { defaultPlan } from '../domain/planning'
import type { Locale, Trend } from '../domain/types'
import { number, t } from '../i18n/strings'
import { WeeklyTicket } from './WeeklyTicket'

export default function WeeklyStudio({
  locale,
  date,
  version,
  changed,
  notice,
}: {
  locale: Locale
  date: string
  version: number
  changed: () => void
  notice: (msg: string) => void
}) {
  const [streak, setStreak] = useState(0)
  const [rows, setRows] = useState<Trend[]>([]),
    [review, setReview] = useState<Awaited<ReturnType<typeof db.energyReview>>>()
  const [plan, setPlan] = useState(defaultPlan),
    [ticket, setTicket] = useState(false),
    [busy, setBusy] = useState(false)
  const monday = weekStart(date)
  useEffect(() => {
    let alive = true
    Promise.all([
      db.trends(dayOffset(monday, 6), 7),
      db.energyReview(date),
      db.streak(dayOffset(monday, 6) < localDate() ? dayOffset(monday, 6) : localDate()),
    ])
      .then(([week, r, s]) => {
        if (alive) {
          setStreak(s)
          setRows(week)
          setReview(r)
          setPlan(r.plan)
        }
      })
      .catch((e) => {
        if (alive) notice(String(e))
      })
    return () => {
      alive = false
    }
  }, [monday, date, version, notice])
  async function save(apply: boolean) {
    if (busy) return
    setBusy(true)
    try {
      if (apply) await db.applyEnergyReview(date)
      else await db.savePlan(date, plan)
      changed()
      notice(t(locale, 'targetsSaved'))
    } catch (e) {
      notice(String(e))
    } finally {
      setBusy(false)
    }
  }
  if (!review || !rows.length) return null
  const logged = rows.reduce((n, r) => n + r.kcal, 0),
    budget = rows.reduce((n, r) => n + r.kcal_target, 0)
  return (
    <>
      <section className="mac-window weekly-studio">
        <h2>{t(locale, 'weeklyBalance')}</h2>
        <p>
          {monday} — {dayOffset(monday, 6)}
        </p>
        <dl className="plan-metrics">
          {(
            [
              ['weeklyGoal', budget],
              ['consumed', logged],
              ['available', budget - logged],
            ] as const
          ).map(([key, v]) => (
            <div key={key}>
              <dt>{t(locale, key)}</dt>
              <dd>{number(v, locale)} kcal</dd>
            </div>
          ))}
        </dl>
        <details>
          <summary>{t(locale, 'trainPlan')}</summary>
          <form
            className="mac-form"
            onSubmit={(e) => {
              e.preventDefault()
              void save(false)
            }}
          >
            <div className="training-days">
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date(dayOffset(monday, i) + 'T12:00:00')
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={!!(plan.training_mask & (1 << i))}
                    aria-label={d.toLocaleDateString(locale, { weekday: 'long' })}
                    onClick={() => setPlan({ ...plan, training_mask: plan.training_mask ^ (1 << i) })}
                  >
                    {d.toLocaleDateString(locale, { weekday: 'narrow' })}
                  </button>
                )
              })}
            </div>
            {(['training_delta', 'rest_delta'] as const).map((k, i) => (
              <label key={k}>
                {t(locale, i ? 'restDelta' : 'trainingDelta')}
                <input
                  type="number"
                  step="1"
                  required
                  min={Math.max(-1000, 1 - review.base.kcal_target)}
                  max="1000"
                  value={plan[k]}
                  onChange={(e) => setPlan({ ...plan, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <label>
              {t(locale, 'goal')}
              <select
                value={plan.goal_offset}
                onChange={(e) => setPlan({ ...plan, goal_offset: Number(e.target.value) })}
              >
                {(['cut', 'maintain', 'gain'] as const).map((k, i) => (
                  <option key={k} value={[-250, 0, 250][i]}>
                    {t(locale, k)}
                  </option>
                ))}
              </select>
            </label>
            <button className="button" disabled={busy}>
              {t(locale, 'save')}
            </button>
          </form>
        </details>
        <button className="button" onClick={() => setTicket(true)}>
          {t(locale, 'weekTicket')}
        </button>
      </section>
      <details className="mac-window weekly-studio">
        <summary>{t(locale, 'adaptive')}</summary>
        <p>{t(locale, 'reviewMethod')}</p>
        {review.estimate ? (
          <>
            <strong>
              ≈ {number(review.estimate.expenditure, locale)} kcal / {t(locale, 'perDay')}
            </strong>
            <p>
              {t(locale, 'suggested')} · {review.estimate.change > 0 ? '+' : ''}
              {review.estimate.change} kcal
            </p>
            {review.reviewed ? (
              <p>{t(locale, 'alreadyReviewed')}</p>
            ) : (
              date === localDate() &&
              review.estimate.change !== 0 && (
                <button className="button" disabled={busy} onClick={() => void save(true)}>
                  {t(locale, 'applyReview')}
                </button>
              )
            )}
          </>
        ) : (
          <p>{t(locale, 'insufficient')}</p>
        )}
      </details>
      {ticket && <WeeklyTicket rows={rows} locale={locale} streak={streak} close={() => setTicket(false)} />}
    </>
  )
}
