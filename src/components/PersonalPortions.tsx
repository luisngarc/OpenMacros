import { useEffect, useState } from 'react'
import { db } from '../db/client'
import { t, number } from '../i18n/strings'
import type { Food, Locale } from '../domain/types'
export function PersonalPortions({
  food,
  grams,
  select,
  locale,
  onLast,
}: {
  onLast: (grams: number | null) => void
  food: Food
  grams: number
  select: (g: number) => void
  locale: Locale
}) {
  const [rows, setRows] = useState<{ name: string; grams: number }[]>([]),
    [batch, setBatch] = useState<Awaited<ReturnType<typeof db.batch>>>(null)
  const [name, setName] = useState(''),
    [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [exists, setExists] = useState(false)
  useEffect(() => {
    let live = true
    db.portionDetails(food.id)
      .then((details) => {
        if (live) {
          setExists(details.exists)
          setRows(details.measures)
          setBatch(details.batch)
          onLast(details.last)
        }
      })
      .catch(() => {
        if (live) setError(t(locale, 'theLocalCatalogCouldNotBeRead'))
      })
    return () => {
      live = false
    }
  }, [food.id, version, locale, onLast])
  async function change(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      setName('')
      setVersion((v) => v + 1)
    } catch {
      setError(t(locale, 'theFoodCouldNotBeSaved'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {batch && (
        <div className="batch-info">
          <strong>
            {t(locale, 'batchLeft', {
              left: number(batch.remaining, locale, 1),
              total: number(batch.total_g, locale, 1),
            })}
          </strong>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => {
              if (!batch.remaining || confirm(t(locale, 'replaceBatch')))
                void change(() => db.startBatch(food.id))
            }}
          >
            {t(locale, 'newBatch')}
          </button>
        </div>
      )}
      {exists && (
        <details className="portion-measures">
          <summary>{t(locale, 'myMeasures')}</summary>
          {rows.map((m) => (
            <div key={m.name}>
              <strong>
                {m.name} · {number(m.grams, locale, 1)} g
              </strong>
              <div className="om-chips">
                {[0.5, 1, 2].map((n) => (
                  <button type="button" key={n} onClick={() => select(n * m.grams)}>
                    {number(n, locale, 1)}×
                  </button>
                ))}
              </div>
            </div>
          ))}
          <label>
            {t(locale, 'measureName')}
            <input maxLength={70} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button
            type="button"
            className="button"
            disabled={busy || !name.trim() || !(grams > 0)}
            onClick={() => change(() => db.saveMeasure(food.id, name, grams))}
          >
            {t(locale, 'saveMeasure', { grams: number(grams, locale, 1) })}
          </button>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
