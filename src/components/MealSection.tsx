import { FoodLabel } from './FoodIcon'
import { useEffect, useRef, useState } from 'react'
import { Apple, ChevronDown, Copy, Moon, Plus, Sun, Sunrise, Trash2 } from './Pixels'
import { mealError } from '../domain/mealError'
import { db } from '../db/client'
import { slots } from '../domain/types'
import type { Entry, Locale, MealSlot, Units } from '../domain/types'
import { macroLine, t, mass, number, slotName } from '../i18n/strings'
import { sumNutrition } from '../domain/nutrition'

const icons = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snacks: Apple }
interface Props {
  jump?: number
  slot: MealSlot
  date: string
  locale: Locale
  units: Units
  entries: Entry[]
  onAdd: () => void
  changed: () => void
  remove: (e: Entry) => Promise<void>
  notice: (s: string) => void
}
export default function MealSection({
  jump,
  slot,
  date,
  locale,
  units,
  entries,
  onAdd,
  changed,
  remove,
  notice,
}: Props) {
  const [editing, setEditing] = useState<string>()
  useEffect(() => {
    setEditing(undefined)
  }, [date])
  const [amount, setAmount] = useState('')
  const [expanded, setExpanded] = useState(true)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!jump || !toggle.current) return
    setExpanded(true)
    toggle.current.focus({ preventScroll: true })
    const section = toggle.current.closest('section')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    section?.scrollIntoView({ block: 'center', behavior: reduce ? 'instant' : 'smooth' })
    const animation = reduce
      ? null
      : section?.animate(
          [{ backgroundColor: 'var(--accent-primary-soft)' }, { backgroundColor: 'transparent' }],
          { duration: 760, easing: 'ease-out' },
        )
    return () => animation?.cancel()
  }, [jump])
  const [busy, setBusy] = useState(false)
  const Icon = icons[slot],
    total = sumNutrition(entries),
    name = slotName(locale, slot)
  async function change(action: () => Promise<unknown>, after = changed) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      setEditing(undefined)
      after()
    } catch (error) {
      notice(String(error).includes('batch-capacity') ? mealError(locale, error) : String(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={'panel meal ' + slot} aria-label={name}>
      <header className="meal-head">
        <button
          ref={toggle}
          className="meal-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="meal-symbol">
            <Icon size={20} />
          </span>
          <span>
            <strong>{name}</strong>
            <small>
              {number(total.kcal, locale)} kcal <i>·</i> {number(total.protein_g, locale, 1)} g{' '}
              {t(locale, 'proteinLowercase')}
            </small>
          </span>
          <ChevronDown size={14} className={expanded ? '' : 'closed'} />
        </button>
        <div className="meal-actions">
          <button
            className="icon-button"
            disabled={busy}
            title={t(locale, 'copyFromYesterday')}
            aria-label={t(locale, 'copyFromYesterday') + ' · ' + name}
            onClick={() =>
              change(async () => {
                const yesterday = await db.copyYesterday(date, slot)
                if (yesterday === 0) notice(t(locale, 'noEntriesInThisMealYesterday'))
              })
            }
          >
            <Copy size={16} />
          </button>
          <button
            className="icon-button add-small"
            onClick={onAdd}
            aria-label={t(locale, 'addFood') + ' · ' + name}
          >
            <Plus size={18} />
          </button>
        </div>
      </header>
      {expanded && (
        <div className="meal-body">
          {entries.length === 0 ? (
            <button className="empty-add" onClick={onAdd}>
              <Plus size={14} />
              {t(locale, 'logAFood')}
            </button>
          ) : (
            entries.map((e) => (
              <div key={e.id}>
                <button
                  className="food-line"
                  onClick={() => {
                    setEditing(e.id === editing ? undefined : e.id)
                    setAmount(
                      String(units === 'metric' ? e.grams : Number((e.grams / 28.349523125).toFixed(3))),
                    )
                  }}
                >
                  <FoodLabel icon={e.icon} name={e.food_name} recipe={e.logged_via === 'recipe'}>
                    <strong>{e.food_name}</strong>
                    <small>
                      {mass(e.grams, units, locale)}
                      {e.brand ? ' · ' + e.brand : ''}
                    </small>
                  </FoodLabel>
                  <span className="food-values">
                    <b>{number(e.kcal, locale)} kcal</b>
                    <small>{macroLine(locale, e.protein_g, e.carbs_g, e.fat_g, 0)}</small>
                  </span>
                </button>
                {e.id === editing && (
                  <form
                    className="edit-line"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void change(() =>
                        db.editEntry(e.id, Number(amount) * (units === 'metric' ? 1 : 28.349523125)),
                      )
                    }}
                  >
                    <label>
                      {units === 'metric' ? t(locale, 'grams') : t(locale, 'ounces')}
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        required
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        autoFocus
                      />
                    </label>
                    <button className="button primary" disabled={busy}>
                      {t(locale, 'save')}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={busy}
                      aria-label={t(locale, 'duplicateEntry')}
                      onClick={() => change(() => db.duplicateEntry(e.id))}
                    >
                      <Copy size={16} />
                    </button>
                    <label>
                      {t(locale, 'moveTo')}
                      <select
                        disabled={busy}
                        value={slot}
                        onChange={(ev) => {
                          const dest = ev.target.value as MealSlot
                          void change(() => db.moveEntry(e.id, dest))
                        }}
                      >
                        {slots.map((dest) => (
                          <option key={dest} value={dest}>
                            {slotName(locale, dest)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="icon-button danger"
                      disabled={busy}
                      aria-label={t(locale, 'deleteEntry')}
                      onClick={() => {
                        setEditing(undefined)
                        void remove(e)
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}
