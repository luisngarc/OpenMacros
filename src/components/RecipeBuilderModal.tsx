import { FoodLabel, IconPicker } from './FoodIcon'
import { t } from '../i18n/strings'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Plus, X } from './Pixels'
import type { Food, Locale } from '../domain/types'
import { db } from '../db/client'

interface Row {
  food: Food
  grams: string
}
interface Props {
  locale: Locale
  food?: Food
  onBack: () => void
  onCreated: (food: Food) => void
}
export default function RecipeBuilderModal({ locale, food, onBack, onCreated }: Props) {
  const [icon, setIcon] = useState<string | null>(food?.icon ?? null)
  const [name, setName] = useState(food?.name || '')
  const [cooked, setCooked] = useState(food?.cooked_g ? String(food.cooked_g) : '')
  const [servings, setServings] = useState('1')
  const [rows, setRows] = useState<Row[]>([])
  const [foods, setFoods] = useState<Food[]>([])
  const [ingredient, setIngredient] = useState('')
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    async function read() {
      const [catalog, ingredients] = await Promise.all([
        db.ingredientCatalog(),
        food ? db.recipeItems(food.id) : Promise.resolve([]),
      ])
      const byId = new Map(catalog.map((f) => [f.id, f]))
      const saved = await Promise.all(
        ingredients.map(async (i) => {
          const item = byId.get(i.ingredient_food_id) ?? (await db.foodById(i.ingredient_food_id))
          if (!item) throw new Error('Missing ingredient')
          return { food: item, grams: String(i.grams) }
        }),
      )
      if (active) {
        setFoods(catalog)
        setRows(saved)
        if (food)
          setServings(
            String(
              Number(
                (
                  (food.cooked_g ?? saved.reduce((sum, row) => sum + Number(row.grams), 0)) /
                  food.default_serving_g
                ).toFixed(5),
              ),
            ),
          )
        setReady(true)
      }
    }
    void read().catch(() => {
      if (active) setError(t(locale, 'ingredientsCouldNotBeLoaded'))
    })
    return () => {
      active = false
    }
  }, [food, locale])
  const totalGrams = cooked ? Number(cooked) : rows.reduce((sum, row) => sum + Number(row.grams), 0)
  function nutrient(
    key:
      | 'kcal_per_100g'
      | 'protein_per_100g'
      | 'carbs_per_100g'
      | 'fat_per_100g'
      | 'fiber_per_100g'
      | 'sugar_per_100g'
      | 'sodium_mg_per_100g',
  ) {
    return rows.reduce((sum, row) => sum + ((row.food[key] ?? 0) * Number(row.grams)) / 100, 0)
  }
  const available = foods.filter((f) => !rows.some((r) => r.food.id === f.id))
  function add() {
    const item = available.find((f) => f.id === ingredient)
    if (item) {
      setRows([...rows, { food: item, grams: String(item.default_serving_g) }])
      setIngredient('')
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !rows.length || busy || !ready || totalGrams <= 0 || Number(servings) <= 0) return
    setError('')
    setBusy(true)
    const per100 = 100 / totalGrams
    const saved: Food = {
      icon,
      id: food?.id || crypto.randomUUID(),
      barcode: null,
      name: name.trim(),
      brand: null,
      source: 'recipe',
      cooked_g: cooked ? Number(cooked) : null,
      kcal_per_100g: nutrient('kcal_per_100g') * per100,
      protein_per_100g: nutrient('protein_per_100g') * per100,
      carbs_per_100g: nutrient('carbs_per_100g') * per100,
      fat_per_100g: nutrient('fat_per_100g') * per100,
      ...(rows.every((r) => r.food.sugar_known)
        ? { sugar_per_100g: nutrient('sugar_per_100g') * per100 }
        : {}),
      ...(rows.every((r) => r.food.sodium_known)
        ? { sodium_mg_per_100g: nutrient('sodium_mg_per_100g') * per100 }
        : {}),
      fiber_per_100g: nutrient('fiber_per_100g') * per100,
      default_serving_g: totalGrams / Number(servings),
      default_serving_label: t(locale, 'oneServing'),
      is_favorite: food?.is_favorite || 0,
      use_count: food?.use_count || 0,
    }
    try {
      await db.saveRecipe(
        saved,
        rows.map((r) => ({ ingredient_food_id: r.food.id, grams: Number(r.grams) })),
        Boolean(food),
      )
      onCreated(saved)
    } catch {
      setError(t(locale, 'theRecipeCouldNotBeSaved'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="om-editor" onSubmit={save}>
      <button className="om-back" type="button" onClick={onBack}>
        <ArrowLeft size={16} />
        {t(locale, 'back')}
      </button>
      <h3>{food ? t(locale, 'editRecipe') : t(locale, 'createRecipe')}</h3>
      <IconPicker name={name} icon={icon} change={setIcon} locale={locale} recipe={true} />
      <label>
        {t(locale, 'recipeName')}
        <input autoFocus required value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        {t(locale, 'numberOfServings')}
        <input
          type="number"
          step="any"
          min="0.001"
          required
          value={servings}
          onChange={(e) => setServings(e.target.value)}
        />
      </label>
      <label>
        {t(locale, 'cookedYield')}
        <input
          type="number"
          step="any"
          min="0.001"
          placeholder="1800"
          value={cooked}
          onChange={(e) => setCooked(e.target.value)}
        />
      </label>
      {food?.cooked_g && <small className="om-hint">{t(locale, 'batchEditHint')}</small>}
      <div className="om-inline-action">
        <label>
          {t(locale, 'ingredients')}
          <select value={ingredient} onChange={(e) => setIngredient(e.target.value)}>
            <option value="">{t(locale, 'chooseAFood')}</option>
            {available.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="button"
          aria-label={t(locale, 'addIngredient')}
          type="button"
          disabled={!ingredient}
          onClick={add}
        >
          <Plus size={19} />
        </button>
      </div>
      {ready && !foods.length && <p className="om-hint">{t(locale, 'saveIngredientFirst')}</p>}
      {rows.map((row, index) => (
        <div className="om-ingredient" key={row.food.id}>
          <FoodLabel icon={row.food.icon} name={row.food.name} size={20} />
          <input
            aria-label={row.food.name + ' (g)'}
            type="number"
            min="0.001"
            step="any"
            required
            value={row.grams}
            onChange={(e) => setRows(rows.map((r, i) => (i === index ? { ...r, grams: e.target.value } : r)))}
          />
          <small>g</small>
          <button
            type="button"
            className="icon-button"
            aria-label={t(locale, 'remove', { name: row.food.name })}
            onClick={() => setRows(rows.filter((r) => r !== row))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {rows.length > 0 && Number(servings) > 0 && (
        <p className="om-recipe-total">
          {t(locale, 'perServing')}{' '}
          <strong>{Math.round(nutrient('kcal_per_100g') / Number(servings))} kcal</strong> ·{' '}
          {Math.round(totalGrams / Number(servings))} g
        </p>
      )}
      {error && (
        <p role="alert" className="om-error">
          {error}
        </p>
      )}
      <button className="button primary om-submit" disabled={!rows.length || !ready || busy}>
        {t(locale, 'saveRecipe')}
      </button>
    </form>
  )
}
