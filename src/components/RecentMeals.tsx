import { FoodIcon, FoodLabel } from './FoodIcon'
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { useHorizontalSwipe } from './useHorizontalSwipe'
import { db } from '../db/client'
import { sumNutrition } from '../domain/nutrition'
import type { Day, Entry, LogReceipt, Locale, Nutrition } from '../domain/types'
import { number, slotName, t } from '../i18n/strings'
import { Flame, Minus, Plus } from './Pixels'
import { macroKeys, macroIcons } from './MacroDashboardCard'
import { LocalDialog } from './LocalDialog'

type Meal = { id: string; entries: Entry[]; title: string; photo?: string; stamp: string; totals: Nutrition }
const demoPictures: Record<string, string> = {
  'demo:greek-yogurt': 'yogurt',
  'demo:blueberry-oat-bowl': 'yogurt',
  'demo:rolled-oats': 'yogurt',
  'demo:grilled-chicken-breast': 'chicken',
  'demo:roasted-salmon': 'salmon',
  'demo:roasted-almonds': 'almonds',
  'demo:honeycrisp-apple': 'apple',
}
function mealsFor(day: Day): Meal[] {
  const groups = new Map<string, Entry[]>()
  for (const entry of day.entries) {
    const id = entry.capture_id
      ? entry.meal_slot + ':' + entry.capture_id
      : entry.id.startsWith('demo:')
        ? entry.meal_slot
        : entry.id
    const group = groups.get(id) ?? []
    group.push(entry)
    groups.set(id, group)
  }
  return [...groups]
    .reverse()
    .map(([id, entries]) => {
      const first = entries[0]
      const demo =
        entries.every((e) => e.id.startsWith('demo:') || e.logged_via === 'copy') &&
        entries.map((e) => demoPictures[e.food_id ?? '']).find(Boolean)
      const photo = first.thumbnail || (demo ? '/images/meals/' + demo + '.jpg' : undefined)
      return {
        id,
        entries,
        title: first.capture_title || entries.map((e) => e.food_name).join(', '),
        photo,
        stamp: entries[entries.length - 1].created_at,
        totals: sumNutrition(entries),
      }
    })
    .sort((a, b) => b.stamp.localeCompare(a.stamp))
}
function Photo({ meal, detail = false }: { meal: Meal; detail?: boolean }) {
  const [failedPhoto, setFailedPhoto] = useState<string>()
  const hasPhoto = meal.photo && meal.photo !== failedPhoto
  const name = meal.entries[0].food_name
  const recipe = meal.entries[0].logged_via === 'recipe'
  return (
    <span className={hasPhoto ? 'meal-photo' : 'meal-photo no-photo'} aria-hidden="true">
      {hasPhoto && (
        <img className="food-exposure" src={meal.photo} alt="" onError={() => setFailedPhoto(meal.photo)} />
      )}
      {hasPhoto ? (
        !detail && (
          <span className="food-stamp">
            <FoodIcon icon={meal.entries[0].icon} name={name} recipe={recipe} size={16} />
          </span>
        )
      ) : (
        <FoodIcon icon={meal.entries[0].icon} name={name} recipe={recipe} size={detail ? 64 : 48} />
      )}
    </span>
  )
}
function MealDetail({
  meal,
  opener,
  day,
  locale,
  close,
  changed,
}: {
  meal: Meal
  opener: HTMLElement | null
  day: Day
  locale: Locale
  close: () => void
  changed: () => void
}) {
  const [factor, setFactor] = useState(1),
    [edit, setEdit] = useState(false),
    [grams, setGrams] = useState(meal.entries.map((e) => String(e.grams)))
  const [saving, setSaving] = useState(false),
    [error, setError] = useState('')
  const adjusted = meal.entries.map((e, i) => {
    const amount = Number(grams[i]) * factor,
      ratio = amount / e.grams
    return {
      ...e,
      grams: amount,
      kcal: e.kcal * ratio,
      protein_g: e.protein_g * ratio,
      carbs_g: e.carbs_g * ratio,
      fat_g: e.fat_g * ratio,
      fiber_g: e.fiber_g * ratio,
    }
  })
  const total = sumNutrition(adjusted)
  const mealEnergy = total.protein_g * 4 + total.carbs_g * 4 + total.fat_g * 9
  const targetEnergy =
    day.targets.protein_g_target * 4 + day.targets.carbs_g_target * 4 + day.targets.fat_g_target * 9
  const score =
    mealEnergy && targetEnergy
      ? Math.round(
          10 *
            (1 -
              macroKeys.reduce(
                (n, k) =>
                  n +
                  Math.abs(total[`${k}_g`] / mealEnergy - day.targets[`${k}_g_target`] / targetEnergy) *
                    (k === 'fat' ? 9 : 4),
                0,
              ) /
                2),
        )
      : null
  async function done() {
    if (saving || adjusted.some((e) => !(e.grams > 0))) return
    const changes = adjusted.flatMap((e, i) =>
      e.grams === meal.entries[i].grams
        ? []
        : [{ id: e.id, grams: e.grams, original: meal.entries[i].grams }],
    )
    setSaving(true)
    try {
      if (changes.length) {
        await db.correctPortions(changes)
        changed()
      }
      close()
    } catch {
      setError(t(locale, 'editConflict'))
      setSaving(false)
    }
  }
  return (
    <LocalDialog
      title={slotName(locale, meal.entries[0].meal_slot)}
      locale={locale}
      close={close}
      zoomFrom={opener}
    >
      <div className="meal-detail">
        <Photo meal={meal} detail />
        <h3>{meal.title}</h3>
        <div className="serving-control">
          <span>{t(locale, 'portionsLabel')}</span>
          <button
            aria-label={'− ' + t(locale, 'portionsLabel')}
            disabled={saving || factor <= 0.5}
            onClick={() => setFactor(factor - 0.5)}
          >
            <Minus size={16} />
          </button>
          <b>{number(factor, locale, 1)}</b>
          <button
            aria-label={'+ ' + t(locale, 'portionsLabel')}
            disabled={saving || factor >= 100}
            onClick={() => setFactor(factor + 0.5)}
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="detail-energy">
          <Flame />
          {t(locale, 'calories')} <b>{number(total.kcal, locale)} kcal</b>
        </div>
        <div className="detail-macros">
          {macroKeys.map((k) => {
            const Icon = macroIcons[k]
            return (
              <div className={k} key={k}>
                <Icon size={18} />
                <span>{t(locale, k)}</span>
                <b>{number(total[`${k}_g`], locale, 1)} g</b>
              </div>
            )
          })}
        </div>
        <details className="score-box">
          <summary>
            {t(locale, 'healthScore')} <b>{score === null ? '—' : score + '/10'}</b>
          </summary>
          <p>{t(locale, 'scoreMethod')}</p>
        </details>
        <div className="score-track" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ '--seg-index': i } as CSSProperties} data-on={score !== null && i < score} />
          ))}
        </div>
        <h4>{t(locale, 'ingredients')}</h4>
        {meal.entries.map((e, i) => (
          <div className="ingredient-line" key={e.id}>
            <FoodLabel icon={e.icon} name={e.food_name} size={20} />
            {edit ? (
              <label>
                <input
                  aria-label={t(locale, 'grams') + ' · ' + e.food_name}
                  type="number"
                  step="any"
                  min=".01"
                  value={grams[i]}
                  onChange={(ev) => setGrams(grams.map((v, j) => (j === i ? ev.target.value : v)))}
                />{' '}
                g × {number(factor, locale, 1)}
              </label>
            ) : (
              <b>{number(adjusted[i].grams, locale, 1)} g</b>
            )}
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
        <div className="detail-actions">
          <button className="button" aria-pressed={edit} onClick={() => setEdit(!edit)}>
            {t(locale, 'fixResults')}
          </button>
          <button
            className="button primary"
            disabled={saving || adjusted.some((e) => !(e.grams > 0))}
            onClick={() => void done()}
          >
            {t(locale, 'finishMeal')}
          </button>
        </div>
      </div>
    </LocalDialog>
  )
}
export function RecentMeals({
  day,
  locale,
  changed,
  empty,
  justSaved,
  notice,
}: {
  day: Day
  locale: Locale
  changed: () => void
  notice: (message: string) => void
  justSaved?: LogReceipt
  empty: React.ReactNode
}) {
  const meals = useMemo(() => mealsFor(day), [day])
  const [active, setActive] = useState<Meal>()
  const [deleting, setDeleting] = useState<Meal>()
  const opener = useRef<HTMLButtonElement>(null)
  const [copying, setCopying] = useState<string>()
  const pending = useRef(false)
  async function repeat(meal: Meal) {
    if (pending.current) return
    pending.current = true
    setCopying(meal.id)
    try {
      await db.duplicateMeal(
        meal.entries.map((e) => e.id),
        meal.title,
      )
      changed()
    } catch {
      notice(t(locale, 'editConflict'))
    } finally {
      pending.current = false
      setCopying(undefined)
    }
  }
  const swipe = useHorizontalSwipe((dir, target) => {
    const meal = meals.find((m) => m.id === target.closest<HTMLElement>('.recent-row')?.dataset.meal)
    if (!meal || pending.current) return
    if (dir === 'right') void repeat(meal)
    else setDeleting(meal)
  }, 'dialog, .repeat-meal')
  async function erase() {
    if (!deleting || pending.current) return
    pending.current = true
    try {
      await db.removeMeal(deleting.entries.map((e) => e.id))
      changed()
      setDeleting(undefined)
      notice(t(locale, 'entryDeleted'))
    } catch (e) {
      notice(String(e))
    } finally {
      pending.current = false
    }
  }
  return (
    <section className="recents" {...swipe}>
      <div className="log-heading">
        <h2>{t(locale, 'recentLog')}</h2>
        <i aria-hidden="true" />
        <span className="log-count">LOG · {meals.length}</span>
      </div>
      {meals.length
        ? meals.map((meal) => (
            <div
              key={meal.id}
              className="recent-row"
              data-meal={meal.id}
              data-saved={justSaved?.entries.some((row) => row.id === meal.entries[0].id) || undefined}
            >
              <button
                className="recent-item mac-window"
                onClick={(e) => {
                  opener.current = e.currentTarget
                  setActive(meal)
                }}
              >
                <Photo meal={meal} />
                <span className="recent-info">
                  <span className="recent-heading">
                    <strong>{meal.title}</strong>
                    <time dateTime={meal.stamp}>
                      {new Date(meal.stamp).toLocaleTimeString(locale, {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </time>
                  </span>
                  <span className="recent-energy">
                    <Flame size={17} />
                    {number(meal.totals.kcal, locale)} kcal
                  </span>
                  <span className="recent-macros">
                    {macroKeys.map((k) => {
                      const Icon = macroIcons[k]
                      return (
                        <span
                          key={k}
                          className={k}
                          aria-label={t(locale, k) + ' ' + number(meal.totals[`${k}_g`], locale) + ' g'}
                        >
                          <Icon size={14} />
                          {number(meal.totals[`${k}_g`], locale)}g
                        </span>
                      )
                    })}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="repeat-meal"
                aria-label={'+1 · ' + t(locale, 'repeatMeal') + ' · ' + meal.title}
                title={t(locale, 'repeatMeal')}
                disabled={Boolean(copying)}
                onClick={() => void repeat(meal)}
              >
                +1
              </button>
            </div>
          ))
        : empty}
      {deleting && (
        <LocalDialog title={t(locale, 'confirmDelete')} locale={locale} close={() => setDeleting(undefined)}>
          <p>{deleting.title}</p>
          <div className="button-row">
            <button className="button" onClick={() => setDeleting(undefined)}>
              {t(locale, 'cancel')}
            </button>
            <button className="button primary" onClick={() => void erase()}>
              {t(locale, 'confirmDelete')}
            </button>
          </div>
        </LocalDialog>
      )}
      {active && (
        <MealDetail
          meal={active}
          opener={opener.current}
          day={day}
          locale={locale}
          close={() => setActive(undefined)}
          changed={changed}
        />
      )}
    </section>
  )
}
