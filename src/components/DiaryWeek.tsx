import { ChevronLeft, ChevronRight } from './Pixels'
import type { Locale, Trend } from '../domain/types'
import { t, shiftDay } from '../i18n/strings'

type Props = {
  date: string
  today: string
  firstDay: string
  weekTotals: readonly Trend[]
  locale: Locale
  setDate: (date: string) => void
}

export function DiaryWeek({ date, today, firstDay, weekTotals, locale, setDate }: Props) {
  return (
    <nav className="week-strip" aria-label={t(locale, 'diaryWeek')}>
      <button
        className="week-arrow"
        aria-label={t(locale, 'previousWeek')}
        onClick={() => setDate(shiftDay(date, -7))}
      >
        <ChevronLeft size={14} />
      </button>
      {Array.from({ length: 7 }, (_, i) => {
        const iso = shiftDay(firstDay, i)
        const day = new Date(iso + 'T12:00:00')
        const weekday = day.toLocaleDateString(locale, { weekday: 'narrow' })
        const stat = weekTotals.find((row) => row.date === iso)
        const logged = (stat?.entry_count ?? 0) > 0
        const state =
          iso > today
            ? 'future'
            : !logged
              ? 'empty'
              : stat && stat.kcal > stat.kcal_target
                ? 'over'
                : 'logged'
        const label =
          day.toLocaleDateString(locale, { dateStyle: 'full' }) + (logged ? ' · ' + t(locale, 'logged') : '')
        const content = (
          <>
            <span className="weekday">{weekday}</span> <b>{day.getDate()}</b>
            <i aria-hidden="true" />
          </>
        )
        return iso === date ? (
          <label
            key={iso}
            className="week-chip week-active"
            aria-current="date"
            data-logged={logged}
            data-state={state}
            title={t(locale, 'chooseDate')}
          >
            {content}
            <input
              type="date"
              aria-label={t(locale, 'chooseDate')}
              aria-description={label}
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
              }}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker()
                } catch {
                  /* Native picker. */
                }
              }}
            />
          </label>
        ) : (
          <button
            key={iso}
            className="week-chip"
            data-date={iso}
            data-logged={logged}
            data-state={state}
            onClick={() => setDate(iso)}
            aria-description={label}
          >
            {content}
          </button>
        )
      })}
      <button
        className="week-arrow"
        aria-label={t(locale, 'nextWeek')}
        onClick={() => setDate(shiftDay(date, 7))}
      >
        <ChevronRight size={14} />
      </button>
    </nav>
  )
}
