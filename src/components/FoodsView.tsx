import { LocalDialog } from './LocalDialog'
import { Fridge } from './Fridge'
import { FoodLabel, IconPicker } from './FoodIcon'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BookOpen, Share2, Pencil, Search, Upload, Star, Trash2 } from './Pixels'
import { useFoodSearch } from './useFoodSearch'
import { db } from '../db/client'
import type { Food, Locale } from '../domain/types'
import { macroLine, t, number } from '../i18n/strings'
import type { Exchange } from './RecipeExchange'
import { recipeFromHash } from '../domain/recipeLink'
const RecipeExchange = lazy(() => import('./RecipeExchange'))
export default function FoodsView({
  locale,
  version,
  date,
  changed,
  edit,
  create,
  notice,
}: {
  locale: Locale
  date: string
  changed: () => void
  version: number
  edit: (food: Food) => void
  create: () => void
  notice: (s: string) => void
}) {
  const [iconFood, setIconFood] = useState<Food>()
  const [iconBusy, setIconBusy] = useState(false)
  const [query, setQuery] = useState(''),
    [refresh, setRefresh] = useState(0),
    [filter, setFilter] = useState<'all' | 'favorites' | 'recipe' | 'custom' | 'fridge'>('all')
  const [exchange, setExchange] = useState<Exchange>(),
    file = useRef<HTMLInputElement>(null)
  function closeExchange() {
    setExchange(undefined)
    if (location.hash.startsWith('#recipe=')) history.replaceState(null, '', '#foods')
  }
  useEffect(() => {
    function check() {
      if (location.hash.startsWith('#recipe=')) {
        try {
          setExchange({ mode: 'import', json: recipeFromHash(location.hash) })
        } catch {
          notice(t(locale, 'invalidRecipeFile'))
        }
      }
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [locale, notice])
  const {
    rows: filtered,
    more,
    loadMore,
    favorite,
    error,
  } = useFoodSearch(query, filter === 'fridge' ? 'recipe' : filter, version + refresh)
  return (
    <section className="panel library">
      {iconFood && (
        <LocalDialog
          title={iconFood.name}
          locale={locale}
          close={() => {
            if (!iconBusy) setIconFood(undefined)
          }}
        >
          <fieldset disabled={iconBusy}>
            <IconPicker
              name={iconFood.name}
              icon={iconFood.icon ?? null}
              locale={locale}
              initiallyOpen
              change={async (icon) => {
                setIconBusy(true)
                try {
                  await db.setFoodIcon(iconFood.id, icon)
                  setIconFood(undefined)
                  changed()
                } catch (e) {
                  notice(String(e))
                } finally {
                  setIconBusy(false)
                }
              }}
            />
          </fieldset>
        </LocalDialog>
      )}
      {exchange && (
        <Suspense fallback={null}>
          <RecipeExchange
            action={exchange}
            locale={locale}
            close={closeExchange}
            done={() => {
              closeExchange()
              setRefresh((v) => v + 1)
              notice(t(locale, 'catalogUpdated'))
            }}
          />
        </Suspense>
      )}
      <div className="library-toolbar">
        {filter !== 'fridge' && (
          <>
            <label className="searchbox">
              <Search size={18} />
              <input
                aria-label={t(locale, 'searchFoods')}
                placeholder={t(locale, 'searchFoodsPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              className="button import-recipe"
              title={t(locale, 'importRecipe')}
              onClick={() => file.current?.click()}
            >
              <Upload size={16} aria-hidden="true" />
              <span>{t(locale, 'importRecipe')}</span>
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept=".json,application/json"
              aria-label={t(locale, 'importRecipe')}
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  if (f.size > 1000000) throw Error()
                  setExchange({ mode: 'import', json: await f.text() })
                } catch {
                  notice(t(locale, 'invalidRecipeFile'))
                }
              }}
            />
          </>
        )}
        <div className="library-filters">
          {(
            [
              ['all', t(locale, 'all')],
              ['favorites', t(locale, 'favorites')],
              ['recipe', t(locale, 'recipes')],
              ['custom', t(locale, 'custom')],
              ['fridge', t(locale, 'fridge')],
            ] as const
          ).map(([key, label]) => (
            <button className="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert">{t(locale, 'theLocalCatalogCouldNotBeRead')}</p>}
      {filter === 'fridge' ? (
        <Fridge {...{ date, locale, version, changed }} />
      ) : filtered.length === 0 ? (
        <div className="library-empty">
          <BookOpen size={30} />
          <h2>{t(locale, 'noFoodsFound')}</h2>
          <p>{t(locale, 'foodsYouSaveWillAppearHere')}</p>
          <button className="button" onClick={create}>
            {t(locale, 'createFood')}
          </button>
        </div>
      ) : (
        <div className="catalog-list">
          {filtered.map((food) => (
            <div key={food.id} className="library-row">
              <FoodLabel icon={food.icon} name={food.name} recipe={food.source === 'recipe'} size={32}>
                <strong>{food.name}</strong>
                <small>
                  {food.brand && food.brand + ' · '}
                  {number(food.kcal_per_100g, locale)} kcal ·{' '}
                  {macroLine(locale, food.protein_per_100g, food.carbs_per_100g, food.fat_per_100g)} / 100 g
                </small>
              </FoodLabel>
              <div className="item-actions">
                <button
                  className="icon-button"
                  aria-label={t(locale, 'favorite') + ' · ' + food.name}
                  aria-pressed={!!food.is_favorite}
                  onClick={async () => {
                    try {
                      await favorite(food)
                    } catch (err) {
                      notice(String(err))
                    }
                  }}
                >
                  <Star size={17} fill={food.is_favorite ? 'currentColor' : 'none'} />
                </button>
                {food.source === 'recipe' && (
                  <button
                    className="icon-button"
                    aria-label={t(locale, 'shareRecipe') + ' · ' + food.name}
                    onClick={() => setExchange({ mode: 'share', food })}
                  >
                    <Share2 size={16} />
                  </button>
                )}
                {(food.source === 'ai' || food.source === 'off') && (
                  <button
                    className="icon-button"
                    aria-label={t(locale, 'chooseIcon') + ' · ' + food.name}
                    onClick={() => setIconFood(food)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
                {['custom', 'recipe'].includes(food.source) && (
                  <>
                    <button
                      className="icon-button"
                      aria-label={t(locale, 'edit') + ' · ' + food.name}
                      onClick={() => edit(food)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-button danger"
                      aria-label={t(locale, 'delete') + ' · ' + food.name}
                      onClick={async () => {
                        if (!confirm(t(locale, 'confirmDeleteFood', { name: food.name }))) return
                        try {
                          await db.removeFood(food.id)
                          setRefresh((n) => n + 1)
                        } catch (error) {
                          notice(
                            String(error).includes('ingredient-in-use')
                              ? t(locale, 'aRecipeUsesThisIngredient')
                              : String(error).includes('template-in-use')
                                ? t(locale, 'templateInUse')
                                : String(error),
                          )
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {filter !== 'fridge' && more && (
        <button className="button" onClick={loadMore}>
          {t(locale, 'loadMore')}
        </button>
      )}
    </section>
  )
}
