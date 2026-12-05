import { useEffect, useRef, useState } from 'react'
import { ScanLine } from './Pixels'
import { t } from '../i18n/strings'
import type { Locale } from '../domain/types'
import type { recognizeLabel } from '../services/labelOcr'
type Result = Awaited<ReturnType<typeof recognizeLabel>>
export default function LabelReader({
  locale,
  apply,
  focus,
}: {
  locale: Locale
  focus?: boolean
  apply: (v: string[], basis: string, serving: string) => void
}) {
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<Result>(),
    [error, setError] = useState(''),
    [progress, setProgress] = useState<number | null>(null),
    [basis, setBasis] = useState(''),
    [serving, setServing] = useState(''),
    [column, setColumn] = useState(0),
    [values, setValues] = useState<string[]>([])
  useEffect(() => () => controller.current?.abort(), [])
  function selectColumn(data: Result, col: number) {
    setColumn(col)
    setValues(
      Array.from({ length: 7 }, (_, i) => String(data.rows.find((r) => r.index === i)?.values[col] ?? '')),
    )
  }
  async function scan(file: File) {
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setError('')
    setResult(undefined)
    setProgress(0)
    try {
      const { recognizeLabel } = await import('../services/labelOcr')
      const data = await recognizeLabel(file, abort.signal, setProgress, locale)
      if (abort.signal.aborted) return
      if (!data.rows.length) throw Error()
      setResult(data)
      setBasis(data.basis)
      setServing(data.serving)
      selectColumn(data, 0)
    } catch {
      if (!abort.signal.aborted) setError(t(locale, 'ocrFailed'))
    } finally {
      if (!abort.signal.aborted) setProgress(null)
    }
  }
  return (
    <div className="label-reader">
      <button
        autoFocus={focus}
        className="button"
        type="button"
        disabled={progress !== null}
        onClick={() => input.current?.click()}
      >
        <ScanLine size={17} />
        {t(locale, 'readLabel')}
      </button>
      <input
        hidden
        ref={input}
        type="file"
        accept="image/*"
        aria-label={t(locale, 'labelPhoto')}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void scan(f)
        }}
      />
      <small className="om-hint">{t(locale, 'ocrLocal')}</small>
      {progress !== null && (
        <div role="status">
          {t(locale, 'readingLabel')} {progress}%{' '}
          <button
            type="button"
            className="om-back"
            onClick={() => {
              controller.current?.abort()
              setProgress(null)
            }}
          >
            {t(locale, 'cancel')}
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div className="ocr-review">
          <h4>{t(locale, 'reviewLabel')}</h4>
          <details>
            <summary>{t(locale, 'labelPhoto')}</summary>
            <img src={result.photo} alt={t(locale, 'labelPhoto')} />
          </details>
          <label>
            {t(locale, 'nutritionBasis')}
            <select value={basis} onChange={(e) => setBasis(e.target.value)}>
              <option value="">—</option>
              <option value="100">{t(locale, 'per100G')}</option>
              <option value="serving">{t(locale, 'perServing')}</option>
            </select>
          </label>
          {basis === 'serving' && (
            <label>
              {t(locale, 'portionWeight')} (g)
              <input
                type="number"
                step="any"
                min="0.001"
                value={serving}
                onChange={(e) => setServing(e.target.value)}
              />
            </label>
          )}
          {result.rows.some((r) => r.values.length > 1) && (
            <label>
              {t(locale, 'labelColumn')}
              <select value={column} onChange={(e) => selectColumn(result, Number(e.target.value))}>
                {Array.from({ length: Math.max(...result.rows.map((r) => r.values.length)) }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(['energyKcal', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'sugarG', 'sodiumMg'] as const).map(
            (key, i) => {
              const row = result.rows.find((r) => r.index === i)
              return (
                <div className="ocr-value" key={key}>
                  <label>
                    {t(locale, key)}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={values[i] ?? ''}
                      onChange={(e) =>
                        setValues((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                      }
                    />
                  </label>
                  {row ? <img src={row.crop} alt={row.source} /> : <small>{t(locale, 'unreadValue')}</small>}
                </div>
              )
            },
          )}
          <button
            className="button"
            type="button"
            disabled={!basis || (basis === 'serving' && !(Number(serving) > 0))}
            onClick={() => {
              apply(values, basis, serving)
              setResult(undefined)
            }}
          >
            {t(locale, 'useLabel')}
          </button>
        </div>
      )}
    </div>
  )
}
