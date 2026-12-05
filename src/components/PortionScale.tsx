import { FoodLabel } from './FoodIcon'
import { useRef, useState } from 'react'
import { ChevronRight, RotateCcw, Search } from './Pixels'
import type { Food, Locale, Units } from '../domain/types'
import { slots } from '../domain/types'
import { defaultSlotForNow, nutritionFor } from '../domain/nutrition'
import { mealError } from '../domain/mealError'
import { db } from '../db/client'
import { number, slotName, t } from '../i18n/strings'
import { useFoodSearch } from './useFoodSearch'
import FoodEditorModal from './FoodEditorModal'
import { WeightDial } from './WeightDial'
import '../styles/scale.css'

export default function PortionScale({
  date,
  locale,
  units,
  done,
}: {
  date: string
  locale: Locale
  units: Units
  done: () => void
}) {
  const [query, setQuery] = useState(''),
    [food, setFood] = useState<Food | null>(null),
    [creating, setCreating] = useState(false),
    [revision, setRevision] = useState(0)
  const [gross, setGross] = useState('0'),
    [tare, setTare] = useState(0),
    [target, setTarget] = useState(''),
    [slot, setSlot] = useState(defaultSlotForNow),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const search = useFoodSearch(query, 'all', revision),
    lock = useRef(false)
  const unit = units === 'metric' ? 'g' : 'oz',
    factor = unit === 'g' ? 1 : 28.349523125,
    step = unit === 'g' ? 1 : 0.05
  const weight = Number(gross),
    validWeight = gross.trim() !== '' && Number.isFinite(weight) && weight >= 0
  const net = validWeight ? Math.max(0, weight - tare) : 0,
    grams = net * factor
  const nutrition = food && Number.isFinite(grams) ? nutritionFor(food, grams) : null
  const canLog =
    validWeight && grams > 0 && nutrition !== null && Object.values(nutrition).every(Number.isFinite)
  function changeWeight(n: number) {
    setGross(String(Number(n.toFixed(3))))
    setError('')
  }
  function choose(f: Food) {
    setFood(f)
    setTare(0)
    setTarget('')
    changeWeight(f.default_serving_g / factor)
  }
  async function save() {
    if (!food || !canLog || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await db.logCatalog(date, slot, [{ food_id: food.id, grams }])
      done()
    } catch (reason) {
      setError(mealError(locale, reason))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  if (creating)
    return (
      <FoodEditorModal
        locale={locale}
        onBack={() => setCreating(false)}
        onCreated={(f) => {
          choose(f)
          setCreating(false)
          setRevision((n) => n + 1)
        }}
      />
    )
  if (!food)
    return (
      <div className="scale-picker om-editor">
        <label className="om-search-input">
          <Search size={18} />
          <input
            autoFocus
            type="search"
            value={query}
            aria-label={t(locale, 'searchFoods')}
            placeholder={t(locale, 'searchFoodsPlaceholder')}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {search.error && <p role="alert">{t(locale, 'theLocalCatalogCouldNotBeRead')}</p>}
        {search.rows.map((f) => (
          <button key={f.id} className="scale-choice" onClick={() => choose(f)}>
            <FoodLabel icon={f.icon} name={f.name} recipe={f.source === 'recipe'} size={28}>
              <strong>{f.name}</strong>
              <small>
                {f.brand ? f.brand + ' · ' : ''}
                {number(f.kcal_per_100g, locale)} kcal / 100 g
              </small>
            </FoodLabel>
            <ChevronRight size={17} />
          </button>
        ))}
        {search.more && (
          <button className="button" onClick={search.loadMore}>
            {t(locale, 'loadMore')}
          </button>
        )}
        {!search.rows.length && <p className="om-hint">{t(locale, 'noMatchingFoodsOnThisDevice')}</p>}
        <button className="button" onClick={() => setCreating(true)}>
          {t(locale, 'createFood')}
        </button>
      </div>
    )
  return (
    <div className="portion-scale om-editor">
      <div className="scale-food">
        <h3>
          <FoodLabel icon={food.icon} name={food.name} recipe={food.source === 'recipe'} />
        </h3>
        <button
          className="button"
          onClick={() => {
            setFood(null)
            setQuery('')
          }}
        >
          {t(locale, 'chooseAFood')}
        </button>
      </div>
      <div className="scale-instrument">
        <div className="scale-live">
          <small>{t(locale, 'netWeight')}</small>
          <div>
            <strong className="digital-reading">{number(net, locale, unit === 'g' ? 1 : 2)}</strong>
            <b>{unit}</b>
          </div>
        </div>
        <WeightDial
          value={validWeight ? weight : 0}
          step={step}
          unit={unit}
          locale={locale}
          onChange={changeWeight}
        />
      </div>
      <div className="scale-weight-controls">
        <label>
          {t(locale, 'grossWeight')} ({unit})
          <input
            type="number"
            step="any"
            min="0"
            value={gross}
            onChange={(e) => {
              setGross(e.target.value)
              setError('')
            }}
          />
        </label>
        <div>
          <button className="button" disabled={!validWeight || weight <= 0} onClick={() => setTare(weight)}>
            {t(locale, 'setTare')}
          </button>
          {tare > 0 && (
            <button className="button" aria-label={t(locale, 'clearTare')} onClick={() => setTare(0)}>
              <RotateCcw size={15} />
            </button>
          )}
        </div>
      </div>
      <small className="om-hint">
        {tare > 0
          ? t(locale, 'tareExplanation', { value: number(tare, locale, 2) + ' ' + unit })
          : t(locale, 'setTareHint')}
      </small>
      {nutrition && (
        <div className="scale-nutrients">
          {(
            [
              ['energy', nutrition.kcal, 'kcal'],
              ['protein', nutrition.protein_g, 'g'],
              ['carbs', nutrition.carbs_g, 'g'],
              ['fat', nutrition.fat_g, 'g'],
            ] as const
          ).map(([label, n, u]) => (
            <div key={label}>
              <small>{t(locale, label)}</small>
              <b>
                {number(n, locale, u === 'kcal' ? 0 : 1)} {u}
              </b>
            </div>
          ))}
        </div>
      )}
      {food.protein_per_100g > 0 && (
        <details className="portion-measures">
          <summary>{t(locale, 'portionByProtein')}</summary>
          <div className="scale-weight-controls">
            <label>
              {t(locale, 'proteinG')}
              <input
                type="number"
                min="0"
                step="any"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </label>
            <button
              className="button"
              disabled={!(Number(target) > 0 && Number.isFinite(Number(target)))}
              onClick={() => changeWeight(tare + (Number(target) * 100) / food.protein_per_100g / factor)}
            >
              {t(locale, 'calculate')}
            </button>
          </div>
        </details>
      )}
      <fieldset className="scale-slots">
        <legend>{t(locale, 'meal')}</legend>
        <div>
          {slots.map((meal) => (
            <label key={meal}>
              <input
                type="radio"
                tabIndex={slot === meal ? 0 : -1}
                name="scale-meal"
                checked={slot === meal}
                onChange={() => setSlot(meal)}
              />
              <span>{slotName(locale, meal)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button className="button primary" disabled={!canLog || busy} onClick={save}>
        {t(locale, 'addToMeal', { slot: slotName(locale, slot).toLocaleLowerCase(locale) })}
      </button>
    </div>
  )
}
