import { useEffect, useState } from 'react'
import { db } from '../db/client'
import type { Locale, Units } from '../domain/types'
import { number, shiftDay, t } from '../i18n/strings'
import { Flame, Plus, Scale } from './Pixels'
import { LocalDialog } from './LocalDialog'

type Period = '90D' | '6M' | '1Y' | 'ALL'
function firstDate(end: string, period: Period) {
  if (period === 'ALL') return '0000-01-01'
  if (period === '90D') return shiftDay(end, -89)
  const d = new Date(end + 'T12:00:00'),
    day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() - (period === '6M' ? 6 : 12))
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export default function WeightProgress({
  date,
  locale,
  units,
  streak,
  version,
  changed,
  notice,
}: {
  date: string
  locale: Locale
  units: Units
  streak: number
  version: number
  changed: () => void
  notice: (msg: string) => void
}) {
  const [period, setPeriod] = useState<Period>('90D'),
    [history, setHistory] = useState<Awaited<ReturnType<typeof db.weightSeries>>>([])
  const [editor, setEditor] = useState(false),
    [amount, setAmount] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    db.weightSeries(date, '0000-01-01')
      .then((rows) => {
        if (alive) setHistory(rows)
      })
      .catch((e) => {
        if (alive) notice(String(e))
      })
    return () => {
      alive = false
    }
  }, [date, version, notice])
  const latest = history.at(-1),
    scale = units === 'metric' ? 1 : 2.20462262,
    unit = units === 'metric' ? 'kg' : 'lb'
  const start = firstDate(date, period),
    rows = history.filter((r) => r.date >= start)
  const short = (d: string) =>
    new Date(d + 'T12:00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  const startTime = Date.parse(rows[0]?.date ?? date),
    end = Date.parse(rows.at(-1)?.date ?? date)
  let begin = 0,
    sum = 0
  const means = history
    .map((r, i) => {
      sum += r.kg
      const cutoff = shiftDay(r.date, -6)
      while (history[begin].date < cutoff) sum -= history[begin++].kg
      return { date: r.date, kg: sum / (i - begin + 1) }
    })
    .filter((r) => r.date >= start)
  const vals = [...rows, ...means].map((r) => r.kg * scale)
  const lo = vals.length ? vals.reduce((a, b) => Math.min(a, b)) - 0.3 : 0,
    hi = vals.length ? vals.reduce((a, b) => Math.max(a, b)) + 0.3 : 1
  const x = (d: string) =>
    Math.round(10 + (260 * (Date.parse(d) - startTime)) / Math.max(86400000, end - startTime))
  const y = (kg: number) => Math.round(104 - ((kg * scale - lo) / (hi - lo)) * 92)
  const line = rows.map((r, i) => (i ? 'H' : 'M') + x(r.date) + (i ? 'V' : ' ') + y(r.kg)).join(' ')
  return (
    <>
      <div className="progress-stats">
        <section className="mac-window">
          <Scale size={23} />
          <h2>{t(locale, 'yourWeight')}</h2>
          <strong>
            {latest ? number(latest.kg * scale, locale, 1) : '—'}
            <small> {unit}</small>
          </strong>
          <button
            className="button"
            onClick={() => {
              setAmount('')
              setEditor(true)
            }}
          >
            <Plus size={13} />
            {t(locale, 'logWeight')}
          </button>
        </section>
        <section className="mac-window streak-stat">
          <Flame size={25} />
          <h2>{t(locale, 'dayStreak')}</h2>
          <strong>
            {streak} <small>{t(locale, 'days')}</small>
          </strong>
        </section>
      </div>
      <section className="mac-window weight-window">
        <h2>{t(locale, 'weightProgress')}</h2>
        <div className="weight-ranges">
          {(['90D', '6M', '1Y', 'ALL'] as const).map((v) => (
            <button key={v} onClick={() => setPeriod(v)} aria-pressed={period === v}>
              {v === 'ALL' ? t(locale, 'allDates') : v === '1Y' ? t(locale, 'shortYear') : v}
            </button>
          ))}
        </div>
        {rows.length ? (
          <>
            <svg
              className="weight-plot"
              viewBox="0 0 310 118"
              role="img"
              aria-label={
                t(locale, 'weight') +
                ' · ' +
                rows.map((r) => short(r.date) + ' ' + number(r.kg * scale, locale, 1) + ' ' + unit).join(', ')
              }
            >
              {[20, 55, 90].map((v) => (
                <g key={v}>
                  <path d={'M8 ' + v + 'H275'} stroke="var(--plot-grid)" strokeDasharray="2 4" />
                  <text x="279" y={v + 3}>
                    {number(lo + ((104 - v) * (hi - lo)) / 92, locale, 1)}
                  </text>
                </g>
              ))}
              <path
                className="weight-average"
                d={means.map((r, i) => (i ? 'L' : 'M') + x(r.date) + ' ' + y(r.kg)).join(' ')}
                stroke="var(--plot-average)"
                strokeDasharray="3 3"
                fill="none"
                strokeWidth="1.5"
              />
              <path
                key={period + line}
                pathLength="1"
                d={line}
                className="weight-step"
                fill="none"
                stroke="var(--ink-primary)"
                strokeWidth="2"
                shapeRendering="crispEdges"
              />
              {rows.map((r) => (
                <rect
                  key={r.date}
                  x={x(r.date) - 2}
                  y={y(r.kg) - 2}
                  width="5"
                  height="5"
                  fill="var(--lcd-active)"
                  stroke="var(--ink-primary)"
                >
                  <title>
                    {short(r.date)} · {number(r.kg * scale, locale, 1)} {unit}
                  </title>
                </rect>
              ))}
            </svg>
            <div className="chart-caption">
              <span>{short(rows[0].date)}</span>
              <span>{short(rows[rows.length - 1].date)}</span>
            </div>
            <small>{t(locale, 'weightChartLegend')}</small>
          </>
        ) : (
          <p className="weight-empty">{t(locale, 'weightEmpty')}</p>
        )}
      </section>
      {editor && (
        <LocalDialog title={t(locale, 'logWeight')} locale={locale} close={() => setEditor(false)}>
          <form
            className="mac-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              setBusy(true)
              try {
                await db.weight(date, Number(amount) / scale)
                changed()
                setEditor(false)
              } catch (err) {
                notice(String(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              {t(locale, 'weightFor', { date: short(date) })} ({unit})
              <input
                autoFocus
                type="number"
                step="any"
                min=".1"
                max={1000 * scale}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <button className="button primary" disabled={busy}>
              {t(locale, 'save')}
            </button>
          </form>
        </LocalDialog>
      )}
    </>
  )
}
