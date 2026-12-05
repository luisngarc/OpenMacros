import { useEffect, useState } from 'react'
import { db } from '../db/client'
import { MealComposer } from './MealComposer'
import type { Day, Locale, MealSlot } from '../domain/types'
import { slots } from '../domain/types'
import { t, slotName, number } from '../i18n/strings'
import { mealError } from '../domain/mealError'
type Item = { food_id: string; grams: number; name: string }
export default function HabitualMeals({
  date,
  locale,
  day,
  done,
  pinsChanged,
}: {
  date: string
  locale: Locale
  day: Day
  pinsChanged: () => void
  done: () => void
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof db.habitualMeals>>>(),
    [version, setVersion] = useState(0)
  const [edit, setEdit] = useState<{ items: Item[]; slot: MealSlot }>(),
    [draft, setDraft] = useState<{ items: Item[]; slot: MealSlot }>(),
    [name, setName] = useState('')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true
    db.habitualMeals(date)
      .then((v) => {
        if (active) setData(v)
      })
      .catch(() => {
        if (active) setError(t(locale, 'theLocalCatalogCouldNotBeRead'))
      })
    return () => {
      active = false
    }
  }, [date, version, locale, day])
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (reason) {
      setError(mealError(locale, reason))
    } finally {
      setBusy(false)
    }
  }
  const describe = (items: Item[]) =>
    items.map((i) => i.name + ' · ' + number(i.grams, locale, 1) + ' g').join(' + ')
  function begin(slot: MealSlot, items: Item[]) {
    setName('')
    setDraft({ slot, items })
  }
  if (edit)
    return (
      <>
        <button className="om-back" onClick={() => setEdit(undefined)}>
          {t(locale, 'back')}
        </button>
        <MealComposer date={date} locale={locale} slot={edit.slot} items={edit.items} done={done} />
      </>
    )
  return (
    <div className="om-editor">
      {error && <p role="alert">{error}</p>}
      {draft ? (
        <form
          className="om-editor"
          onSubmit={(e) => {
            e.preventDefault()
            void perform(async () => {
              await db.saveMeal(name, draft.slot, draft.items)
              setDraft(undefined)
              setVersion((v) => v + 1)
            })
          }}
        >
          <label>
            {t(locale, 'mealName')}
            <input
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p>{describe(draft.items)}</p>
          <button disabled={busy || !name.trim()} className="button primary">
            {t(locale, 'saveHabit')}
          </button>
          <button type="button" className="om-back" onClick={() => setDraft(undefined)}>
            {t(locale, 'back')}
          </button>
        </form>
      ) : (
        <>
          {!data ? (
            <p role="status">{t(locale, 'loading')}</p>
          ) : (
            <>
              {!data.saved.length && <p className="om-hint">{t(locale, 'habitHint')}</p>}
              {data.saved.map((m) => (
                <article className="draft-row" key={m.id}>
                  <small>{slotName(locale, m.slot)}</small>
                  <h3>{m.name}</h3>
                  <p>{describe(m.items)}</p>
                  <div className="meal-actions">
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() =>
                        perform(async () => {
                          await db.logCatalog(date, m.slot, m.items, m.name)
                          done()
                        })
                      }
                    >
                      {t(locale, 'addToMeal', { slot: slotName(locale, m.slot).toLocaleLowerCase(locale) })}
                    </button>
                    <button
                      className="button"
                      disabled={busy}
                      aria-pressed={m.pin !== null}
                      onClick={() =>
                        perform(async () => {
                          await db.pinMeal(m.id, m.pin === null)
                          setVersion((v) => v + 1)
                          pinsChanged()
                        })
                      }
                    >
                      {t(locale, m.pin === null ? 'pinMeal' : 'unpinMeal')}
                    </button>
                    <button className="button" onClick={() => setEdit(m)}>
                      {t(locale, 'adjustToday')}
                    </button>
                    <button
                      className="om-back"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(t(locale, 'deleteHabit')))
                          void perform(async () => {
                            await db.deleteMeal(m.id)
                            pinsChanged()
                            setVersion((v) => v + 1)
                          })
                      }}
                    >
                      {t(locale, 'delete')}
                    </button>
                  </div>
                </article>
              ))}
              {data.suggestions.map((m, i) => (
                <article className="draft-row" key={i}>
                  <strong>
                    {t(locale, 'repeatedMeal', { slot: slotName(locale, m.slot), days: m.days })}
                  </strong>
                  <p>{describe(m.items)}</p>
                  <button className="button" onClick={() => begin(m.slot, m.items)}>
                    {t(locale, 'saveHabit')}
                  </button>
                </article>
              ))}
            </>
          )}
          {slots.map((slot) => {
            const entries = day.entries.filter((e) => e.meal_slot === slot)
            return (
              entries.length > 0 &&
              entries.every((e) => e.food_id) && (
                <button
                  key={slot}
                  className="button"
                  onClick={() =>
                    begin(
                      slot,
                      entries.map((e) => ({ food_id: e.food_id!, grams: e.grams, name: e.food_name })),
                    )
                  }
                >
                  {t(locale, 'saveTodaysMeal', { slot: slotName(locale, slot) })}
                </button>
              )
            )
          })}
        </>
      )}
    </div>
  )
}
