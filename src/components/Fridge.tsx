import { useEffect, useRef, useState } from 'react'
import { db } from '../db/client'
import { FoodLabel } from './FoodIcon'
import type { Locale, MealSlot } from '../domain/types'
import { slots } from '../domain/types'
import { defaultSlotForNow } from '../domain/nutrition'
import { mealError } from '../domain/mealError'
import { t, number, slotName } from '../i18n/strings'

export function Fridge({
  date,
  locale,
  version,
  changed,
}: {
  date: string
  locale: Locale
  version: number
  changed: () => void
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof db.fridge>>>()
  const [slot, setSlot] = useState(defaultSlotForNow),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const lock = useRef(false)
  useEffect(() => {
    let active = true
    db.fridge()
      .then((items) => {
        if (active) setRows(items)
      })
      .catch((e) => {
        if (active) setError(mealError(locale, e))
      })
    return () => {
      active = false
    }
  }, [version, locale])
  async function take(row: NonNullable<typeof rows>[number]) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await db.logFromFridge(
        date,
        slot,
        row.food_id,
        row.id,
        Math.min(row.serving, row.remaining),
        row.remaining,
      )
      changed()
    } catch (e) {
      setError(mealError(locale, e))
      changed()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <section className="mac-window fridge">
      <h2>{t(locale, 'fridge')}</h2>
      {error && <p role="alert">{error}</p>}
      {!rows ? (
        <p role="status">{t(locale, 'loading')}</p>
      ) : !rows.length ? (
        <p>{t(locale, 'fridgeEmpty')}</p>
      ) : (
        <>
          <label>
            <time dateTime={date}>
              {new Date(date + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
            </time>
            {t(locale, 'meal')}{' '}
            <select value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
              {slots.map((s) => (
                <option key={s} value={s}>
                  {slotName(locale, s)}
                </option>
              ))}
            </select>
          </label>
          {rows.map((row) => (
            <article key={row.id}>
              <FoodLabel name={row.name} icon={row.icon} recipe size={32}>
                <strong>{row.name}</strong>
                <small>
                  {t(locale, 'remainingStock', { g: number(row.remaining, locale, 1) })}
                  {row.remaining >= row.serving &&
                    ' · ' +
                      t(
                        locale,
                        Math.floor(row.remaining / row.serving) === 1 ? 'oneServingLeft' : 'fullServings',
                        {
                          n: Math.floor(row.remaining / row.serving),
                          g: number(row.serving, locale, 1),
                        },
                      )}
                </small>
              </FoodLabel>
              <button className="button" disabled={busy} onClick={() => void take(row)}>
                {t(locale, row.remaining >= row.serving ? 'logServing' : 'logRemainder')}
              </button>
            </article>
          ))}
        </>
      )}
    </section>
  )
}
