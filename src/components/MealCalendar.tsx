import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { db } from '../db/client'
import { localDate, dayOffset } from '../domain/nutrition'
import type { Locale } from '../domain/types'
import { t } from '../i18n/strings'
import { ChevronLeft, ChevronRight } from './Pixels'
import { FoodIcon } from './FoodIcon'

export function MealCalendar({
  date,
  locale,
  version,
  openDay,
}: {
  date: string
  locale: Locale
  version: number
  openDay: (day: string) => void
}) {
  const [month, setMonth] = useState(date.slice(0, 7) + '-01'),
    [result, setResult] = useState<{ month: string; meals: Awaited<ReturnType<typeof db.calendarMeals>> }>(),
    [error, setError] = useState(false)
  const [focusDay, setFocusDay] = useState(date)
  const dayGrid = useRef<HTMLDivElement>(null)
  const focusRequested = useRef(false)
  useLayoutEffect(() => {
    if (!focusRequested.current) return
    focusRequested.current = false
    dayGrid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
  }, [focusDay, month])
  function moveFocus(iso: string, offset: number) {
    const target = dayOffset(iso, offset)
    focusRequested.current = true
    setFocusDay(target)
    setMonth(target.slice(0, 7) + '-01')
  }
  const first = new Date(month + 'T12:00:00')
  const move = (n: number) => localDate(new Date(first.getFullYear(), first.getMonth() + n, 1, 12))
  const end = dayOffset(move(1), -1)
  useEffect(() => {
    let active = true
    setError(false)
    db.calendarMeals(month, end)
      .then((meals) => {
        if (active) setResult({ month, meals })
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [month, end, version])
  const records = new Map((result?.month === month ? result.meals : []).map((r) => [r.date, r]))
  const offset = (first.getDay() + 6) % 7
  return (
    <section className="mac-window meal-calendar">
      <h2>{t(locale, 'mealCalendar')}</h2>
      <div className="calendar-month">
        <button className="button" aria-label={t(locale, 'prevMonth')} onClick={() => setMonth(move(-1))}>
          <ChevronLeft />
        </button>
        <strong aria-live="polite">
          {first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
        </strong>
        <button className="button" aria-label={t(locale, 'nextMonth')} onClick={() => setMonth(move(1))}>
          <ChevronRight />
        </button>
      </div>
      {error && <p role="alert">{t(locale, 'couldNotOpenYourDiary')}</p>}
      <div className="month-grid" ref={dayGrid}>
        {Array.from({ length: 7 }, (_, i) => (
          <small key={'wd' + i} aria-hidden="true">
            {new Date(2026, 0, 5 + i, 12).toLocaleDateString(locale, { weekday: 'short' })}
          </small>
        ))}
        {Array.from({ length: Number(end.slice(-2)) }, (_, i) => {
          const iso = dayOffset(month, i),
            meal = records.get(iso)
          const desc =
            new Date(iso + 'T12:00:00').toLocaleDateString(locale, { dateStyle: 'full' }) +
            ' · ' +
            (meal?.name || t(locale, 'noMealsYet'))
          return (
            <button
              key={iso}
              style={i === 0 ? { gridColumn: offset + 1 } : undefined}
              className="calendar-day"
              tabIndex={iso === (focusDay.slice(0, 7) === month.slice(0, 7) ? focusDay : month) ? 0 : -1}
              onFocus={() => setFocusDay(iso)}
              onKeyDown={(e) => {
                const offsets: Record<string, number> = {
                  ArrowLeft: -1,
                  ArrowRight: 1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                }
                if (e.key in offsets) {
                  e.preventDefault()
                  e.stopPropagation()
                  moveFocus(iso, offsets[e.key])
                }
              }}
              aria-current={iso === localDate() ? 'date' : undefined}
              aria-label={desc}
              title={desc}
              onClick={() => openDay(iso)}
            >
              <span>{i + 1}</span>
              {meal && <FoodIcon name={meal.food_name} icon={meal.icon} size={20} />}
            </button>
          )
        })}
      </div>
    </section>
  )
}
