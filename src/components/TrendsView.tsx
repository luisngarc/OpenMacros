import { useEffect, useId, useRef, useState } from 'react'
import { Activity, Flame, Target } from './Pixels'
import { MealCalendar } from './MealCalendar'
import WeeklyStudio from './WeeklyStudio'
import WeightProgress from './WeightProgress'
import { db } from '../db/client'
import type { Locale, Trend, Units } from '../domain/types'
import { t, number, slotName, shiftDay } from '../i18n/strings'

type Props = {
  weekCount: number
  streak: number
  date: string
  locale: Locale
  units: Units
  openDay: (date: string) => void
  version: number
  changed: () => void
  notice: (msg: string) => void
}
export default function TrendsView({
  streak,
  weekCount,
  date,
  locale,
  units,
  version,
  changed,
  notice,
  openDay,
}: Props) {
  const patternId = useId()
  const fills = ['var(--lcd-ink)', 'url(#' + patternId + '-lines)', 'url(#' + patternId + '-dots)']
  const [range, setRange] = useState(7),
    [history, setHistory] = useState<{ date: string; range: number; rows: Trend[] }>(),
    [selected, setSelected] = useState<string>()
  useEffect(() => {
    let active = true
    db.trends(date, range + 6)
      .then((x) => {
        if (active) setHistory({ date, range, rows: x })
      })
      .catch((e) => {
        if (active) notice(String(e))
      })
    return () => {
      active = false
    }
  }, [date, range, version, notice])
  const [detail, setDetail] = useState(false),
    [meals, setMeals] = useState<Awaited<ReturnType<typeof db.proteinMeals>>>([])
  useEffect(() => {
    let live = true
    setMeals([])
    if (detail)
      db.proteinMeals(shiftDay(date, 1 - range), date)
        .then((v) => {
          if (live) setMeals(v)
        })
        .catch((e) => {
          if (live) notice(String(e))
        })
    return () => {
      live = false
    }
  }, [detail, date, range, version, notice])
  const [mode, setMode] = useState<'kcal' | 'protein' | 'split'>('kcal')
  const ready = history?.date === date && history.range === range
  const rows = ready ? history.rows.slice(-range) : []
  const tracked = rows.filter((r) => r.kcal > 0 || r.protein_g > 0)
  const proteinDays = rows.filter((r) => r.protein_g > 0)
  const proteinMean = proteinDays.length
    ? proteinDays.reduce((sum, r) => sum + r.protein_g, 0) / proteinDays.length
    : 0
  const average = (key: 'kcal' | 'protein_g') =>
    tracked.length ? tracked.reduce((t, r) => t + r[key], 0) / tracked.length : 0
  const value = (r: Trend) => (mode === 'protein' ? r.protein_g : r.kcal)
  const goal = (r: Trend) => (mode === 'protein' ? r.protein_g_target : r.kcal_target)
  const peak =
    mode === 'split' ? 100 : Math.ceil(Math.max(1, ...rows.map((r) => Math.max(value(r), goal(r)))) / 10) * 10
  const chartElement = useRef<SVGSVGElement>(null)
  const [w, setChartWidth] = useState(700)
  useEffect(() => {
    const svg = chartElement.current
    if (!svg) return
    const resize = new ResizeObserver(([entry]) => {
      setChartWidth(Math.max(200, Math.min(900, Math.round(entry.contentRect.width))))
    })
    resize.observe(svg)
    return () => resize.disconnect()
  }, [])
  const h = 140,
    left = 46,
    step = (w - left) / Math.max(1, rows.length)
  const selectedRow = rows.find((r) => r.date === selected)
  const modes = [
    ['kcal', t(locale, 'calories')],
    ['protein', t(locale, 'protein')],
    ['split', t(locale, 'macroSplit')],
  ] as const
  const chartUnit = mode === 'kcal' ? 'kcal' : mode === 'protein' ? 'g' : '%'
  const describe = (r: Trend) =>
    mode === 'split'
      ? [r.protein_g, r.carbs_g, r.fat_g]
          .map((n, i) => number(n, locale, 1) + ' g ' + t(locale, (['protein', 'carbs', 'fat'] as const)[i]))
          .join(' · ')
      : number(value(r), locale, 1) + ' ' + chartUnit
  const shortDate = (date: string) =>
    new Date(date + 'T12:00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  return (
    <div className="view-stack">
      <WeightProgress
        date={date}
        locale={locale}
        units={units}
        streak={streak}
        version={version}
        changed={changed}
        notice={notice}
      />
      <section className="average-window mac-window" aria-labelledby="average-heading">
        <h2 className="averages-title" id="average-heading">
          {t(locale, 'averageCalories')}
        </h2>
        <div className="range-switch" aria-label={t(locale, 'range')}>
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n)
                setSelected(undefined)
              }}
            >
              {n} {t(locale, 'days')}
            </button>
          ))}
        </div>
        <div className="stat-grid" aria-busy={!ready}>
          {[
            [<Flame />, t(locale, 'averageCalories'), number(average('kcal'), locale) + ' kcal'],
            [<Activity />, t(locale, 'averageProtein'), number(proteinMean, locale, 1) + ' g'],
            [
              <Target />,
              t(locale, 'daysOnTarget'),
              tracked.filter((r) => Math.abs(r.kcal - r.kcal_target) <= r.kcal_target * 0.1).length +
                ' / ' +
                tracked.length,
            ],
          ].map(([icon, label, value]) => (
            <div className="panel stat" key={String(label)}>
              <span>
                {icon}
                {label}
              </span>
              <strong>{ready ? value : '—'}</strong>
            </div>
          ))}
        </div>
      </section>
      <details className="panel protein-detail" onToggle={(e) => setDetail(e.currentTarget.open)}>
        <summary>
          {t(locale, 'proteinDays', {
            count: proteinDays.length,
            range,
            mean: number(proteinMean, locale, 1),
          })}
        </summary>
        {[...proteinDays].reverse().map((row) => (
          <div key={row.date}>
            <button className="om-back" onClick={() => openDay(row.date)}>
              {shortDate(row.date)} · {number(row.protein_g, locale, 1)} g ↗
            </button>
            <small>
              {meals
                .filter((m) => m.date === row.date)
                .map((m) => slotName(locale, m.slot) + ' ' + number(m.protein, locale, 1) + ' g')
                .join(' · ')}
            </small>
          </div>
        ))}
      </details>
      <section className="panel chart">
        <h2>{mode === 'kcal' ? t(locale, 'dailyCalories') : modes.find(([key]) => key === mode)?.[1]}</h2>
        <div className="range-switch">
          {modes.map(([key, label]) => (
            <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
              {label}
            </button>
          ))}
        </div>
        <p className="small muted">{t(locale, 'calorieTargetTolerance')}</p>
        <div className="chart-legend">
          {(mode === 'split'
            ? [t(locale, 'protein'), t(locale, 'carbs'), t(locale, 'fat')]
            : [t(locale, 'onTarget'), t(locale, 'below'), t(locale, 'above')]
          ).map((label, i) => (
            <span key={label} data-fill={i}>
              {label}
            </span>
          ))}
        </div>
        <svg
          ref={chartElement}
          viewBox={`0 0 ${w} ${h + 10}`}
          role="group"
          aria-label={modes.find(([key]) => key === mode)?.[1]}
        >
          <defs>
            <pattern id={patternId + '-lines'} patternUnits="userSpaceOnUse" width="6" height="6">
              <rect width="6" height="6" fill="var(--lcd-mid)" />
              <path d="M-1 1L1 -1M0 6L6 0M5 7L7 5" stroke="var(--lcd-secondary)" strokeWidth="2" />
            </pattern>
            <pattern id={patternId + '-dots'} patternUnits="userSpaceOnUse" width="5" height="5">
              <rect width="5" height="5" fill="var(--lcd-mid)" />
              <rect width="2" height="2" fill="var(--lcd-ink)" />
            </pattern>
          </defs>
          {[0, 0.5, 1].map((tick) => (
            <g key={tick}>
              <text
                x={left - 5}
                y={Math.max(11, h - h * tick)}
                textAnchor="end"
                fill="currentColor"
                fontSize="12"
              >
                {number(peak * tick, locale)}
              </text>
              <line x1={left} x2={w} y1={h - h * tick} y2={h - h * tick} stroke="var(--border-strong)" />
            </g>
          ))}
          {rows.map((r, i) => {
            const barX = left + i * step,
              barWidth = Math.max(1, step - 2)
            const grams = [r.protein_g * 4, r.carbs_g * 4, r.fat_g * 9]
            const total = grams.reduce((sum, n) => sum + n, 0)
            const fill = value(r) > goal(r) * 1.1 ? fills[2] : value(r) < goal(r) * 0.9 ? fills[1] : fills[0]
            return (
              <g key={r.date}>
                {mode === 'split' ? (
                  total > 0 &&
                  grams.map((n, j) => (
                    <rect
                      key={j}
                      x={barX + 1}
                      width={barWidth}
                      y={h - (h * grams.slice(0, j + 1).reduce((sum, g) => sum + g, 0)) / total}
                      height={(h * n) / total}
                      fill={fills[j]}
                    />
                  ))
                ) : (
                  <>
                    <rect
                      x={barX + 1}
                      width={barWidth}
                      y={h - (h * value(r)) / peak}
                      height={(h * value(r)) / peak}
                      fill={fill}
                      rx="2"
                    />
                    <line
                      x1={barX}
                      x2={barX + step}
                      y1={h - (h * goal(r)) / peak}
                      y2={h - (h * goal(r)) / peak}
                      stroke="var(--ink-secondary)"
                      strokeDasharray="3 3"
                    />
                  </>
                )}
                <rect
                  x={barX}
                  y={0}
                  width={step}
                  height={h}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={r.date + ' · ' + describe(r)}
                  onFocus={() => setSelected(r.date)}
                  onMouseEnter={() => setSelected(r.date)}
                  onClick={() => openDay(r.date)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openDay(r.date)
                    }
                  }}
                >
                  <title>{r.date + ' · ' + describe(r)}</title>
                </rect>
              </g>
            )
          })}
        </svg>
        <div className="chart-caption">
          <span>{rows[0] && shortDate(rows[0].date)}</span>
          <strong>
            {selectedRow
              ? shortDate(selectedRow.date) + ' · ' + describe(selectedRow)
              : mode === 'split'
                ? '%'
                : t(locale, 'targetLine')}
          </strong>
          <span>{shortDate(date)}</span>
        </div>
      </section>
      <p className="week-note">
        {t(locale, weekCount === 1 ? 'oneDayThisWeek' : 'dayCount', { n: weekCount })}
      </p>
      <MealCalendar key={date.slice(0, 7)} date={date} locale={locale} version={version} openDay={openDay} />
      <WeeklyStudio key={date} {...{ date, locale, version, changed, notice }} />
    </div>
  )
}
