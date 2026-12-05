import { IconPicker } from './FoodIcon'
import { t } from '../i18n/strings'
import LabelReader from './LabelReader'
import { useState, type FormEvent } from 'react'
import { ArrowLeft } from './Pixels'
import { db } from '../db/client'
import type { Food, Locale } from '../domain/types'
import { validBarcode } from '../services/openFoodFacts'

interface Props {
  locale: Locale
  food?: Food
  readLabel?: boolean
  barcode?: string
  onBack: () => void
  onCreated: (food: Food) => void
}
const nutrients = [
  ['kcal_per_100g', 'energyKcal'],
  ['protein_per_100g', 'proteinG'],
  ['carbs_per_100g', 'carbsG'],
  ['fat_per_100g', 'fatG'],
  ['fiber_per_100g', 'fiberG'],
  ['sugar_per_100g', 'sugarG'],
  ['sodium_mg_per_100g', 'sodiumMg'],
] as const

export default function FoodEditorModal({ locale, food, barcode, readLabel, onBack, onCreated }: Props) {
  const [basis, setBasis] = useState('100')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [icon, setIcon] = useState<string | null>(food?.icon ?? null)
  const [name, setName] = useState(food?.name || '')
  const [brand, setBrand] = useState(food?.brand || '')
  const [code, setCode] = useState(food?.barcode || barcode || '')
  const [serving, setServing] = useState(String(food?.default_serving_g || 100))
  const [label, setLabel] = useState(food?.default_serving_label || '')
  const [values, setValues] = useState<string[]>(
    nutrients.map(([nutrient]) =>
      food &&
      food[nutrient] != null &&
      !(nutrient === 'sugar_per_100g' && food.sugar_known === 0) &&
      !(nutrient === 'sodium_mg_per_100g' && food.sodium_known === 0)
        ? String(food[nutrient])
        : '',
    ),
  )
  function changeBasis(next: string) {
    const factor = next === 'serving' ? Number(serving) / 100 : 100 / Number(serving)
    if (!Number.isFinite(factor) || factor <= 0) return
    setValues(
      values.map((value) => (value === '' ? '' : String(Number((Number(value) * factor).toFixed(6))))),
    )
    setBasis(next)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!name.trim() || (code.trim() && !validBarcode(code.trim()))) {
      setError(t(locale, 'invalidFoodNameOrBarcode'))
      return
    }
    const factor = basis === '100' ? 1 : 100 / Number(serving)
    const [kcal, protein, carbs, fat, fiber] = values.map((value) => Number(value) * factor)
    if (kcal > 950 || protein + carbs + fat > 105 || fiber > 105) {
      setError(t(locale, 'invalidNutrientDensity'))
      return
    }
    setBusy(true)
    const saved: Food = {
      icon,
      id: food?.id || crypto.randomUUID(),
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: code.trim() || null,
      source: food?.source || 'custom',
      default_serving_g: Number(serving),
      default_serving_label: label.trim() || serving + ' g',
      kcal_per_100g: kcal,
      protein_per_100g: protein,
      carbs_per_100g: carbs,
      fat_per_100g: fat,
      ...(values[5] ? { sugar_per_100g: Number(values[5]) * factor } : {}),
      ...(values[6] ? { sodium_mg_per_100g: Number(values[6]) * factor } : {}),
      fiber_per_100g: fiber,
      is_favorite: food?.is_favorite || 0,
      use_count: food?.use_count || 0,
      last_used_at: food?.last_used_at,
    }
    try {
      if (saved.barcode) {
        const existing = await db.foodByBarcode(saved.barcode)
        if (existing && existing.id !== saved.id) {
          setError(t(locale, 'barcodeAlreadyUsed'))
          return
        }
      }
      await db.saveFood(saved)
      onCreated(saved)
    } catch {
      setError(t(locale, 'theFoodCouldNotBeSaved'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="om-editor" onSubmit={submit}>
      <button className="om-back" type="button" onClick={onBack}>
        <ArrowLeft size={16} />
        {t(locale, 'back')}
      </button>
      <h3>{food ? t(locale, 'editFood') : t(locale, 'createFood')}</h3>
      <IconPicker name={name} icon={icon} change={setIcon} locale={locale} recipe={false} />
      <label>
        {t(locale, 'foodName')}
        <input
          autoFocus={!readLabel}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={160}
        />
      </label>
      <div className="om-fields">
        <label>
          {t(locale, 'brandOptional')}
          <input value={brand} onChange={(e) => setBrand(e.target.value)} />
        </label>
        <label>
          {t(locale, 'barcodeOptional')}
          <input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
      </div>
      <div className="om-fields">
        <label>
          {t(locale, 'usualServingG')}
          <input
            type="number"
            step="any"
            min="0.001"
            required
            value={serving}
            onChange={(e) => setServing(e.target.value)}
          />
        </label>
        <label>
          {t(locale, 'servingNameOptional')}
          <input
            placeholder={t(locale, 'onePiece')}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
      </div>
      <LabelReader
        focus={readLabel}
        locale={locale}
        apply={(read, next, weight) => {
          setBasis(next)
          setValues(read)
          if (next === 'serving') setServing(weight)
        }}
      />
      <fieldset className="om-nutrition">
        <legend>{t(locale, 'nutritionLabel')}</legend>
        <div className="om-segment" aria-label={t(locale, 'nutritionBasis')}>
          {['100', 'serving'].map((value, i) => (
            <button
              type="button"
              key={value}
              aria-pressed={basis === value}
              onClick={() => changeBasis(value)}
            >
              {i ? t(locale, 'perServing') : t(locale, 'per100G')}
            </button>
          ))}
        </div>
        <div className="om-fields">
          {nutrients.map(([key, label], index) => (
            <label key={key}>
              {t(locale, label)}
              <input
                type="number"
                min="0"
                step="any"
                placeholder="0"
                required={index < 4}
                value={values[index]}
                onChange={(e) =>
                  setValues((prev) => prev.map((value, i) => (index === i ? e.target.value : value)))
                }
              />
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="om-error">
          {error}
        </p>
      )}
      <button className="button primary om-submit" disabled={busy}>
        {t(locale, 'saveFood')}
      </button>
    </form>
  )
}
