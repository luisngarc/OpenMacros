import {
  clearDraft,
  writeDraft,
  type ScannerDraft,
  type Review,
  type ReviewRow,
} from '../services/scannerDraft'
import { FoodIcon } from './FoodIcon'
import { t, slotName, number, macroLine } from '../i18n/strings'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Sparkles, Trash2 } from './Pixels'
import type { Locale, LogProps } from '../domain/types'
import { db } from '../db/client'
import { preparePhoto } from '../services/imagePreprocess'
import { loadConfig, providerNames } from '../services/ai/keyVault'
import { errorCode, errorText } from '../services/ai/errors'
import { example } from '../services/ai/examples'
import {
  AiMealItemSchema,
  energyMismatch,
  nutrientKeys,
  scaleItem,
  toPortion,
  type AiMealItem,
  type Failure,
  type MealEstimate,
} from '../services/ai/types'
import { zeroNutrition } from '../domain/nutrition'
import { VoiceEntry } from './VoiceEntry'
import { MealComposer } from './MealComposer'
import { MealViewfinder } from './MealViewfinder'
import OllamaHelp from './OllamaHelp'
import '../styles/ai.css'

function forReview(estimate: MealEstimate, photo?: string, text?: string, manual = false): Review {
  return {
    summary: estimate.meal_summary,
    manual,
    warnings: estimate.warnings,
    photo,
    text,
    rows: estimate.items.map((basis) => ({
      id: crypto.randomUUID(),
      basis,
      grams: String(basis.estimated_grams),
    })),
  }
}
function reviewed(row: ReviewRow) {
  return scaleItem(row.basis, Number(row.grams))
}
function nutritionLine(kcal: number, protein_g: number, carbs_g: number, fat_g: number, locale: Locale) {
  return number(kcal, locale, 1) + ' kcal · ' + macroLine(locale, protein_g, carbs_g, fat_g)
}
function IngredientReview({
  row,
  manual,
  locale,
  onChange,
  onDelete,
}: {
  row: ReviewRow
  manual: boolean
  locale: Locale
  onChange: (row: ReviewRow) => void
  onDelete: () => void
}) {
  const item = reviewed(row)
  const nutrition = {
    kcal: t(locale, 'calories'),
    protein_g: t(locale, 'protein'),
    carbs_g: t(locale, 'carbs'),
    fat_g: t(locale, 'fat'),
    fiber_g: t(locale, 'fiber'),
    high: t(locale, 'high'),
    medium: t(locale, 'medium'),
    low: t(locale, 'estimated'),
  }
  return (
    <article className="om-ai-item">
      <div className="om-ai-row">
        <FoodIcon name={row.basis.name} size={20} />
        <input
          className="om-ai-name"
          aria-label={t(locale, 'ingredientName')}
          value={row.basis.name}
          required
          maxLength={120}
          onChange={(event) => onChange({ ...row, basis: { ...row.basis, name: event.target.value } })}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={t(locale, 'remove', { name: row.basis.name })}
          onClick={onDelete}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div className="om-ai-row">
        <label className="om-ai-weight">
          {t(locale, 'grams')}
          <input
            type="number"
            step="any"
            min="0.001"
            max="5000"
            required
            inputMode="decimal"
            value={row.grams}
            onChange={(event) => onChange({ ...row, grams: event.target.value })}
          />
        </label>
        {!Number(row.grams) && <small>{t(locale, 'missingAmount')}</small>}
        {!manual && (
          <span className="om-ai-confidence">
            {t(locale, 'confidence')} · {nutrition[row.basis.confidence]}
          </span>
        )}
      </div>
      {row.basis.assumptions && <small>{row.basis.assumptions}</small>}
      {row.basis.serving_note && <small>{row.basis.serving_note}</small>}
      <details className="om-ai-nutrients" open={manual || undefined}>
        <summary>{nutritionLine(item.kcal, item.protein_g, item.carbs_g, item.fat_g, locale)}</summary>
        <div className="om-ai-grid">
          {nutrientKeys.map((key) => (
            <label key={key} className="field">
              {nutrition[key]} ({key === 'kcal' ? 'kcal' : 'g'})
              <input
                key={row.grams}
                type="number"
                min="0"
                max={{ kcal: 5000, protein_g: 500, carbs_g: 1000, fat_g: 500, fiber_g: 200 }[key]}
                step="any"
                required
                inputMode="decimal"
                disabled={item.estimated_grams <= 0}
                defaultValue={Number(item[key].toFixed(3))}
                onChange={(event) => {
                  if (event.target.validity.valid && item.estimated_grams > 0) {
                    const value = Number(event.target.value)
                    if (value !== Number(item[key].toFixed(3)))
                      onChange({ ...row, basis: { ...item, [key]: value } })
                  }
                }}
              />
            </label>
          ))}
        </div>
      </details>
      {energyMismatch(item) && <small className="om-ai-warning">{t(locale, 'energyMismatch')}</small>}
    </article>
  )
}

export default function AiMealLoggerSheet({
  date,
  slot,
  locale,
  onSaved,
  barcode,
  initialImage,
  draft,
  savingState,
  label,
}: LogProps & {
  savingState: (saving: boolean) => void
  draft?: ScannerDraft
  initialImage?: File
  barcode: () => void
  label: () => void
}) {
  const [correction, setCorrection] = useState(draft?.correction ?? ''),
    [previousReview, setPreviousReview] = useState<Review>()
  const [localCompose, setLocalCompose] = useState(false)
  const [config] = useState(loadConfig)
  const [text, setText] = useState(draft?.review.text ?? '')
  const [photo, setPhoto] = useState<string | undefined>(draft?.review.photo)
  const [review, setReview] = useState<Review | undefined>(draft?.review)
  const [keepThumb, setKeepThumb] = useState(draft?.keepThumb ?? false)
  const [checkedId, setCheckedId] = useState(draft?.checkedId)
  useLayoutEffect(() => {
    if (review) writeDraft(date, { slot, review, keepThumb, correction, checkedId })
  }, [date, slot, review, keepThumb, correction, checkedId])
  const [sample, setSample] = useState(0)
  const [busy, setBusy] = useState<'photo' | 'request' | 'saving'>()
  const [error, setError] = useState<Failure>()
  const abort = useRef<AbortController | null>(null)
  const photoSequence = useRef(0)
  const saving = useRef(false)
  const description = useRef<HTMLTextAreaElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const readyHeading = useRef<HTMLHeadingElement>(null)
  useEffect(
    () => () => {
      abort.current?.abort()
      photoSequence.current++
    },
    [],
  )
  const reviewing = !!review
  useEffect(() => {
    if (reviewing) readyHeading.current?.focus()
  }, [reviewing])
  async function addPhoto(file?: File) {
    if (!file) return
    const sequence = ++photoSequence.current
    setBusy('photo')
    setError(undefined)
    try {
      const image = await preparePhoto(file)
      if (sequence === photoSequence.current) setPhoto(image)
    } catch (reason) {
      if (sequence === photoSequence.current) setError(errorCode(reason, 'image'))
    } finally {
      if (sequence === photoSequence.current) setBusy(undefined)
    }
  }
  function cancelEstimate() {
    abort.current?.abort()
    setBusy(undefined)
  }
  useEffect(() => {
    if (initialImage && !draft) void addPhoto(initialImage)
  }, [initialImage])
  async function correct() {
    if (!review || !correction.trim() || busy) return
    const original = review
    const active = new AbortController()
    abort.current = active
    setBusy('request')
    setError(undefined)
    try {
      const { estimateMeal } = await import('../services/ai/providers')
      const input = JSON.stringify({
        instruction: correction.trim(),
        ingredients: review.rows.map((row, i) => ({ line: i + 1, ...reviewed(row) })),
      })
      const patch = await estimateMeal(config, { text: input, locale, correction: true }, active.signal)
      if (active.signal.aborted) return
      const updated = [...original.rows]
      const seen = new Set<number>()
      for (const item of patch.items) {
        const match = /^#(\d+)$/.exec(item.serving_note ?? '')
        const index = match ? Number(match[1]) - 1 : -1
        if (!updated[index] || seen.has(index)) throw Error('Invalid ingredient reference')
        seen.add(index)
        updated[index] = {
          ...updated[index],
          basis: { ...item, serving_note: updated[index].basis.serving_note },
          grams: String(item.estimated_grams),
        }
      }
      setPreviousReview(original)
      setReview({ ...original, rows: updated })
      setCorrection('')
    } catch (reason) {
      if (!active.signal.aborted) setError(errorCode(reason, 'output'))
    } finally {
      if (abort.current === active) setBusy(undefined)
    }
  }
  async function estimate() {
    const active = new AbortController()
    abort.current?.abort()
    abort.current = active
    setBusy('request')
    setError(undefined)
    try {
      const { estimateMeal } = await import('../services/ai/providers')
      const result = await estimateMeal(config, { text: text.trim(), image: photo, locale }, active.signal)
      if (!active.signal.aborted) setReview(forReview(result, photo, text))
    } catch (reason) {
      if (!active.signal.aborted) setError(errorCode(reason, 'network'))
    } finally {
      if (abort.current === active) setBusy(undefined)
    }
  }
  async function save() {
    if (!review || !review.rows.length || saving.current || busy) return
    const items: AiMealItem[] = []
    for (const row of review.rows) {
      const checked = AiMealItemSchema.safeParse(reviewed(row))
      if (!checked.success) {
        setError('output')
        return
      }
      items.push(checked.data)
    }
    saving.current = true
    savingState(true)
    setBusy('saving')
    setError(undefined)
    try {
      let thumbnail: string | undefined
      if (keepThumb && review.photo) {
        const img = new Image()
        img.src = review.photo
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 144
        const short = Math.min(img.naturalWidth, img.naturalHeight)
        canvas
          .getContext('2d')!
          .drawImage(
            img,
            (img.naturalWidth - short) / 2,
            (img.naturalHeight - short) / 2,
            short,
            short,
            0,
            0,
            144,
            144,
          )
        thumbnail = canvas.toDataURL('image/jpeg', 0.72)
      }
      const portions = items.map((item) => toPortion(item, review.manual ? 'custom' : 'ai'))
      await db.log(date, slot, portions, review.manual ? 'quick' : review.photo ? 'ai_photo' : 'ai_text', {
        title:
          review.manual && !review.text?.trim() ? items.map((item) => item.name).join(', ') : review.summary,
        thumbnail,
      })
      clearDraft(date)
      onSaved()
    } catch (reason) {
      setError(errorCode(reason, 'save'))
    } finally {
      saving.current = false
      savingState(false)
      setBusy(undefined)
    }
  }
  const visibleError = error && (
    <div>
      <p role="alert" className="om-ai-error">
        {errorText(error, locale)}
      </p>
      {error === 'ollama' && <OllamaHelp locale={locale} />}
    </div>
  )
  if (localCompose)
    return (
      <>
        <button type="button" className="button" onClick={() => setLocalCompose(false)}>
          {t(locale, 'back')}
        </button>
        <MealComposer date={date} locale={locale} slot={slot} text={text} natural done={onSaved} />
      </>
    )
  if (review) {
    const totals = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
    for (const row of review.rows) {
      const item = reviewed(row)
      totals.kcal += item.kcal
      totals.protein_g += item.protein_g
      totals.carbs_g += item.carbs_g
      totals.fat_g += item.fat_g
    }
    const uncertain = review.manual
      ? undefined
      : review.rows
          .filter((row) => row.basis.confidence === 'low' && row.basis.estimated_grams > 0)
          .sort((a, b) => b.basis.kcal - a.basis.kcal)[0]
    const count = review.rows.length
    return (
      <form
        className="om-ai"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div className="om-ai-review-header">
          {review.photo && (
            <div className="review-frame">
              <img className="food-exposure" src={review.photo} alt={t(locale, 'mealPhoto')} />
              <div className="ingredient-tags">
                {review.rows.slice(0, 4).map((row) => (
                  <span key={row.id}>
                    {row.basis.name} · {row.grams} g
                  </span>
                ))}
              </div>
            </div>
          )}
          <div>
            <h3 ref={readyHeading} tabIndex={-1}>
              {t(locale, 'reviewIngredients')}
            </h3>
            <p>{review.summary}</p>
          </div>
        </div>
        <small className="om-hint">{t(locale, 'savedDraftHint')}</small>
        {uncertain && uncertain.id !== checkedId && (
          <fieldset className="amount-question" disabled={!!busy}>
            <legend>
              {t(locale, 'confirmAmount', {
                name: locale === 'es' ? uncertain.basis.name.toLocaleLowerCase(locale) : uncertain.basis.name,
              })}
            </legend>
            <label>
              {t(locale, 'grams')}{' '}
              <input
                aria-label={t(locale, 'grams') + ' · ' + uncertain.basis.name}
                type="number"
                step="any"
                min="0.001"
                max="5000"
                required
                value={uncertain.grams}
                onChange={(e) => {
                  const grams = e.target.value
                  setReview({
                    ...review,
                    rows: review.rows.map((row) => (row.id === uncertain.id ? { ...row, grams } : row)),
                  })
                }}
              />
            </label>
            <small aria-live="polite">
              {Number(uncertain.grams) > 0
                ? Math.round(reviewed(uncertain).kcal) + ' kcal'
                : t(locale, 'missingAmount')}
            </small>
            <button
              className="button"
              type="button"
              disabled={!(Number(uncertain.grams) > 0 && Number(uncertain.grams) <= 5000)}
              onClick={() => setCheckedId(uncertain.id)}
            >
              {t(locale, 'applyGrams')}
            </button>
          </fieldset>
        )}
        {review.photo && (
          <label className="keep-thumb">
            <input type="checkbox" checked={keepThumb} onChange={(e) => setKeepThumb(e.target.checked)} />
            {t(locale, 'keepThumb')}
          </label>
        )}
        {review.text && <small>{review.text}</small>}
        {review.warnings.map((w, i) => (
          <p key={i} className="om-ai-warning">
            {w}
          </p>
        ))}
        {config.provider !== 'off' && !review.manual && (
          <details className="phrase-editor">
            <summary>{t(locale, 'correctPhrase')}</summary>
            <label>
              {t(locale, 'correctPhrase')}
              <textarea
                value={correction}
                disabled={!!busy}
                maxLength={1000}
                placeholder={t(locale, 'correctHint')}
                onChange={(e) => setCorrection(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="button"
              disabled={!!busy || !correction.trim()}
              onClick={() => void correct()}
            >
              {t(locale, 'applyCorrection')}
            </button>
            {previousReview && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => {
                  setReview(previousReview)
                  setPreviousReview(undefined)
                }}
              >
                {t(locale, 'undoCorrection')}
              </button>
            )}
          </details>
        )}
        <fieldset disabled={!!busy} className="om-ai-items">
          {review.rows.map((row) => (
            <IngredientReview
              key={row.id}
              row={row}
              manual={review.manual}
              locale={locale}
              onChange={(next) =>
                setReview(
                  (prev) => prev && { ...prev, rows: prev.rows.map((r) => (r.id === row.id ? next : r)) },
                )
              }
              onDelete={() =>
                setReview((prev) => prev && { ...prev, rows: prev.rows.filter((r) => r.id !== row.id) })
              }
            />
          ))}
          <button
            type="button"
            className="button"
            onClick={() =>
              setReview(
                (prev) =>
                  prev && {
                    ...prev,
                    rows: [
                      ...prev.rows,
                      {
                        id: crypto.randomUUID(),
                        grams: '100',
                        basis: { name: '', ...zeroNutrition, estimated_grams: 100, confidence: 'low' },
                      },
                    ],
                  },
              )
            }
          >
            {t(locale, 'addIngredient')}
          </button>
        </fieldset>
        {visibleError}
        <div className="om-ai-foot">
          <strong aria-live="polite">
            {nutritionLine(totals.kcal, totals.protein_g, totals.carbs_g, totals.fat_g, locale)}
          </strong>
          <div className="om-ai-actions">
            <button
              type="button"
              className="button"
              disabled={!!busy}
              onClick={() => {
                setPreviousReview(undefined)
                setCorrection('')
                clearDraft(date)
                setReview(undefined)
                setError(undefined)
              }}
            >
              {t(locale, 'back')}
            </button>
            <button type="submit" className="button primary" disabled={!count || !!busy}>
              {t(locale, count === 1 ? 'addOneToSlot' : 'addManyToSlot', {
                count,
                slot: slotName(locale, slot),
              })}
            </button>
          </div>
        </div>
      </form>
    )
  }
  return (
    <section
      className="om-ai"
      onPaste={(event) => {
        const f = Array.from(event.clipboardData.files).find((file) => file.type.startsWith('image/'))
        if (f && !busy) {
          event.preventDefault()
          void addPhoto(f)
        }
      }}
    >
      <MealViewfinder
        locale={locale}
        photo={photo}
        busy={!!busy}
        analyzing={busy === 'request' && !!photo}
        cancel={cancelEstimate}
        choose={() => upload.current?.click()}
        native={() => camera.current?.click()}
        remove={() => setPhoto(undefined)}
        onPhoto={addPhoto}
        barcode={barcode}
        label={label}
        sample={() => {
          const chosen = example(2, locale)
          setError(undefined)
          setReview(forReview(chosen.result, chosen.image, chosen.text))
        }}
      />
      <div>
        <h3>{t(locale, 'estimateAMeal')}</h3>
        <p>
          {config.provider === 'off'
            ? t(locale, 'connectProviderHint')
            : `${providerNames[config.provider]} · ${config.model}`}
        </p>
      </div>
      <label className="field">
        {t(locale, 'describeYourMeal')}
        <textarea
          ref={description}
          rows={3}
          maxLength={6000}
          disabled={!!busy}
          value={text}
          placeholder={t(locale, 'mealDescriptionExample')}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <VoiceEntry
        focusText={() => description.current?.focus()}
        locale={locale}
        disabled={!!busy}
        append={(s) => setText((v) => (v + ' ' + s).trim().slice(0, 6000))}
      />
      {config.provider === 'off' && text.trim() && (
        <button type="button" className="button" onClick={() => setLocalCompose(true)}>
          {t(locale, 'manualReview')}
        </button>
      )}
      <input
        type="file"
        ref={upload}
        hidden
        accept="image/*"
        onChange={(e) => {
          void addPhoto(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        type="file"
        ref={camera}
        hidden
        capture="environment"
        accept="image/*"
        onChange={(e) => {
          void addPhoto(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {visibleError}
      {config.provider === 'off' && photo && (
        <button
          className="button primary"
          onClick={() => {
            const title = text.trim().slice(0, 120) || slotName(locale, slot)
            setReview(
              forReview(
                {
                  meal_summary: title,
                  warnings: [],
                  items: [
                    {
                      name: title,
                      estimated_grams: 100,
                      ...zeroNutrition,
                      confidence: 'low',
                      assumptions: '',
                      serving_note: '',
                    },
                  ],
                },
                photo,
                text,
                true,
              ),
            )
          }}
        >
          {t(locale, 'manualReview')}
        </button>
      )}
      {config.provider !== 'off' && (
        <div className="om-ai-actions">
          <button
            type="button"
            className="button primary"
            disabled={!!busy || (!text.trim() && !photo)}
            onClick={estimate}
          >
            <Sparkles size={16} />
            {busy === 'request' ? t(locale, 'estimating') : t(locale, 'estimateMeal')}
          </button>
          {busy === 'request' && !photo && (
            <button type="button" className="button" onClick={cancelEstimate}>
              {t(locale, 'cancel')}
            </button>
          )}
        </div>
      )}
      <div className="om-ai-demo">
        <label className="field">
          {t(locale, 'exampleMeal')}
          <select value={sample} disabled={!!busy} onChange={(e) => setSample(Number(e.target.value))}>
            <option value={0}>{t(locale, 'foodYogurtWithOatsAndBerries')}</option>
            <option value={1}>{t(locale, 'foodTomatoToastWithOliveOil')}</option>
            <option value={2}>{t(locale, 'photoChickenAndRiceBowl')}</option>
          </select>
        </label>
        <button
          type="button"
          className="button"
          disabled={!!busy}
          onClick={() => {
            const chosen = example(sample, locale)
            setError(undefined)
            setReview(forReview(chosen.result, chosen.image, chosen.text))
          }}
        >
          <Sparkles size={16} />
          {t(locale, 'tryAIDemoNoAPIKey')}
        </button>
      </div>
    </section>
  )
}
