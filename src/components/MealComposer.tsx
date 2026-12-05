import { useEffect, useRef, useState } from 'react'
import { Plus, X } from './Pixels'
import { db } from '../db/client'
import { parseMealText } from '../domain/mealText'
import { mealError } from '../domain/mealError'
import type { Food, Day, Locale, MealSlot } from '../domain/types'
import { nutritionFor, sumNutrition } from '../domain/nutrition'
import { t, number, slotName } from '../i18n/strings'

type Input = { food_id: string; grams: number; name: string }
interface Props {
  locale: Locale
  date: string
  slot: MealSlot
  text?: string
  natural?: boolean
  items?: Input[]
  day?: Day
  done: () => void
}
type Row = { key: number; query: string; food: Food | null; grams: string; portions?: number; units?: number }
function IngredientRow({
  row,
  locale,
  update,
  remove,
  simulating,
}: {
  simulating: boolean
  row: Row
  locale: Locale
  update: (changes: Partial<Row>) => void
  remove: () => void
}) {
  const [results, setResults] = useState<Food[]>([]),
    [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setResults([])
    setError(false)
    if (!row.food)
      void db
        .search(row.query, 'all', 0, 20)
        .then((rows) => {
          if (active) setResults(rows)
        })
        .catch(() => {
          if (active) setError(true)
        })
    return () => {
      active = false
    }
  }, [row.query, row.food])
  return (
    <div className="draft-row">
      <div className="draft-fields">
        <label>
          {t(locale, 'foodName')}
          <input value={row.query} onChange={(e) => update({ query: e.target.value, food: null })} />
        </label>
        <label>
          {t(locale, 'amount')} (g)
          <input
            type="number"
            step="any"
            min="0.001"
            required
            value={row.grams}
            onChange={(e) => update({ grams: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="icon-button"
          aria-label={t(locale, 'remove', { name: row.query })}
          onClick={remove}
        >
          <X size={16} />
        </button>
      </div>
      {!row.food && (
        <label>
          {t(locale, 'chooseAFood')}
          <select
            value=""
            onChange={(e) => {
              const f = results.find((i) => i.id === e.target.value)
              if (f)
                update({
                  food: f,
                  query: f.name,
                  grams: row.grams || (row.units ? '' : String((row.portions ?? 1) * f.default_serving_g)),
                })
            }}
          >
            <option value="">
              {results.length ? t(locale, 'chooseAFood') : t(locale, 'noMatchingFoodsOnThisDevice')}
            </option>
            {results.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.brand ? ' · ' + f.brand : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {row.units && (
        <small>
          {row.units} {t(locale, 'confirmItemWeight')}
        </small>
      )}
      {row.portions && (
        <small>
          {row.portions} × {t(locale, 'catalogServing')}
        </small>
      )}
      {error && <p role="alert">{t(locale, 'theLocalCatalogCouldNotBeRead')}</p>}
      {simulating && row.food && (
        <div className="om-chips">
          {[200, 300].map((g) => (
            <button
              type="button"
              key={g}
              aria-pressed={Number(row.grams) === g}
              onClick={() => update({ grams: String(g) })}
            >
              {g} g
            </button>
          ))}
        </div>
      )}
      {row.food && (
        <small className="muted">
          {row.food.brand} {number(row.food.kcal_per_100g, locale)} kcal / 100 g
        </small>
      )}
    </div>
  )
}
export function MealComposer({ locale, date, slot, text, natural = false, items, day, done }: Props) {
  const [rows, setRows] = useState<Row[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const serial = useRef(0)
  useEffect(() => {
    let active = true
    const make = async () => {
      if (items)
        return Promise.all(
          items.map(async (i) => ({
            key: serial.current++,
            query: i.name,
            food: await db.foodById(i.food_id),
            grams: String(i.grams),
          })),
        )
      return Promise.all(
        parseMealText(text ?? '', natural, locale).map(async (p) => {
          const foods = p.query ? await db.search(p.query, 'all', 0, 20) : []
          const f = foods.length === 1 ? foods[0] : null
          return {
            key: serial.current++,
            query: f?.name ?? p.query,
            food: f,
            portions: p.portions,
            units: p.units,
            grams: String(p.grams ?? (f && !p.units ? (p.portions ?? 1) * f.default_serving_g : '')),
          }
        }),
      )
    }
    void make()
      .then((result) => {
        if (active) setRows(result)
      })
      .catch(() => {
        if (active) setError(t(locale, 'theLocalCatalogCouldNotBeRead'))
      })
    return () => {
      active = false
    }
  }, [items, text, locale, natural])
  const valid =
    rows.length > 0 && rows.every((r) => r.food && Number.isFinite(Number(r.grams)) && Number(r.grams) > 0)
  const meal = sumNutrition(rows.flatMap((r) => (r.food ? [nutritionFor(r.food, Number(r.grams) || 0)] : [])))
  const before = day ? sumNutrition(day.entries) : null
  return (
    <form
      className="om-editor meal-composer"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || busy) return
        setBusy(true)
        setError('')
        try {
          await db.logCatalog(
            date,
            slot,
            rows.map((r) => ({ food_id: r.food!.id, grams: Number(r.grams) })),
          )
          done()
        } catch (reason) {
          setError(mealError(locale, reason))
        } finally {
          setBusy(false)
        }
      }}
    >
      {rows.map((row) => (
        <IngredientRow
          simulating={Boolean(day)}
          key={row.key}
          row={row}
          locale={locale}
          update={(changes) =>
            setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, ...changes } : r)))
          }
          remove={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
        />
      ))}
      <button
        type="button"
        className="button"
        onClick={() =>
          setRows((prev) => [...prev, { key: serial.current++, query: '', food: null, grams: '' }])
        }
      >
        <Plus size={16} />
        {t(locale, 'addIngredient')}
      </button>
      {day && before ? (
        <div className="simulation">
          <h4>{t(locale, 'projectedDay')}</h4>
          <table>
            <thead>
              <tr>
                <th></th>
                <th>{t(locale, 'consumed')}</th>
                <th>{t(locale, 'withDinner')}</th>
                <th>{t(locale, 'target')}</th>
              </tr>
            </thead>
            <tbody>
              {(['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'] as const).map((k, i) => (
                <tr key={k}>
                  <th>
                    {i ? t(locale, (['protein', 'carbs', 'fat', 'fiber'] as const)[i - 1]) + ' (g)' : 'kcal'}
                  </th>
                  <td>{number(before[k], locale, 1)}</td>
                  <td>{number(before[k] + meal[k], locale, 1)}</td>
                  <td>{number(day.targets[(k + '_target') as keyof Day['targets']], locale, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <strong>
          {number(meal.kcal, locale)} kcal · {number(meal.protein_g, locale, 1)} g{' '}
          {t(locale, 'protein').toLowerCase()}
        </strong>
      )}
      {error && (
        <p role="alert" className="om-error">
          {error}
        </p>
      )}
      <button className="button primary" disabled={!valid || busy}>
        {t(locale, 'addToMeal', { slot: slotName(locale, slot).toLocaleLowerCase(locale) })}
      </button>
    </form>
  )
}
