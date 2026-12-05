import { useEffect, useState } from 'react'
import { db } from '../db/client'
import { LocalDialog } from './LocalDialog'
import { recipeLink } from '../domain/recipeLink'
import type { Food, Locale } from '../domain/types'
import { number, t } from '../i18n/strings'
export type Exchange = { mode: 'share'; food: Food } | { mode: 'import'; json: string }
export default function RecipeExchange({
  locale,
  action,
  close,
  done,
}: {
  locale: Locale
  action: Exchange
  close: () => void
  done: () => void
}) {
  const [qr, setQR] = useState(''),
    [json, setJson] = useState(''),
    [qrWidth, setQrWidth] = useState(320),
    [fileOnly, setFileOnly] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof db.previewRecipe>>>()
  useEffect(() => {
    let active = true
    async function read() {
      if (action.mode === 'share') {
        const data = await db.shareRecipe(action.food.id)
        if (!active) return
        setJson(data)
        try {
          const link = recipeLink(data)
          if (link.length > 2100) throw Error('capacity')
          const qr = await import('qrcode')
          const options = { margin: 4, errorCorrectionLevel: 'M' as const }
          const modules = qr.create(link, options).modules.size + 2 * options.margin
          const pixelsPerModule = Math.floor(320 / modules)
          if (pixelsPerModule < 3) throw Error('capacity')
          const width = pixelsPerModule * modules
          const img = await qr.toDataURL(link, { ...options, scale: 2 * pixelsPerModule })
          if (active) {
            setQR(img)
            setQrWidth(width)
          }
        } catch {
          if (active) setFileOnly(true)
        }
      } else {
        const p = await db.previewRecipe(action.json)
        if (active) setPreview(p)
      }
    }
    void read().catch(() => {
      if (active) setError(t(locale, 'invalidRecipeFile'))
    })
    return () => {
      active = false
    }
  }, [action, locale])
  const root = preview?.bundle.foods.at(-1)
  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'openmacros-recipe.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <LocalDialog
      title={t(locale, action.mode === 'share' ? 'shareRecipe' : 'importRecipe')}
      locale={locale}
      close={close}
    >
      <div className="om-editor">
        {error && <p role="alert">{error}</p>}
        {action.mode === 'share' ? (
          <>
            <h3>{action.food.name}</h3>
            {qr && (
              <>
                <img className="recipe-qr" style={{ width: qrWidth }} src={qr} alt={t(locale, 'recipeQR')} />
                <label>
                  {t(locale, 'recipeLink')}
                  <input readOnly value={recipeLink(json)} onFocus={(e) => e.target.select()} />
                </label>
              </>
            )}
            {fileOnly && <p>{t(locale, 'recipeFileFallback')}</p>}
            {json && (
              <button className="button" onClick={download}>
                {t(locale, 'downloadRecipe')}
              </button>
            )}
          </>
        ) : preview && root ? (
          <>
            <h3>{root.name}</h3>
            <p>
              {t(locale, 'perServing')} · {number(root.serving, locale, 1)} g ·{' '}
              {number((root.values[0] * root.serving) / 100, locale)} kcal
            </p>
            {root.cooked != null && (
              <small>
                {t(locale, 'cookedYield')} · {number(root.cooked, locale)} g
              </small>
            )}
            {preview.bundle.foods.map(
              (recipe, index) =>
                recipe.items.length > 0 && (
                  <div className="draft-row" key={index}>
                    <strong>{recipe.name}</strong>
                    {recipe.items.map(([i, g], j) => (
                      <p key={j}>
                        {preview.bundle.foods[i].name} · {number(g, locale, 1)} g{' '}
                        <small>{t(locale, preview.existing[i] ? 'inCatalog' : 'newIngredient')}</small>
                      </p>
                    ))}
                  </div>
                ),
            )}
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                if (busy) return
                setBusy(true)
                try {
                  await db.importRecipe(action.json)
                  done()
                } catch {
                  setError(t(locale, 'invalidRecipeFile'))
                } finally {
                  setBusy(false)
                }
              }}
            >
              {t(locale, 'importRecipe')}
            </button>
          </>
        ) : (
          !error && <p role="status">{t(locale, 'loading')}</p>
        )}
      </div>
    </LocalDialog>
  )
}
