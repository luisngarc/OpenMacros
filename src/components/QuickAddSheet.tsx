import { PinnedMeals, type PinnedMeal } from './PinnedMeals'
import { readDraft, clearDraft, type ScannerDraft } from '../services/scannerDraft'
import HabitualMeals from './HabitualMeals'
import type { Day, LogReceipt } from '../domain/types'
import { FoodLabel } from './FoodIcon'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Clock3,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  Star,
  Utensils,
  X,
} from './Pixels'
import { db } from '../db/client'
import { t, mass, slotName, macroLine, number } from '../i18n/strings'
import {
  slots,
  type Food,
  type Locale,
  type LogProps,
  type MealSlot,
  type Units,
  type Via,
} from '../domain/types'
import { searchOpenFoodFacts } from '../services/openFoodFacts'
import { useFoodSearch } from './useFoodSearch'
import { zoomRect } from './zoomRect'
import { keepDialogFocus } from './dialogKeyboard'
import { mealError } from '../domain/mealError'
import { MealComposer } from './MealComposer'
import { PersonalPortions } from './PersonalPortions'
import FoodEditorModal from './FoodEditorModal'
import RecipeBuilderModal from './RecipeBuilderModal'
import '../styles/logging.css'

const AiMealLoggerSheet = lazy(() => import('./AiMealLoggerSheet'))
const BarcodeScannerView = lazy(() => import('./BarcodeScannerView'))
export type LogTab = 'search' | 'scan' | 'ai' | 'recipes'
type Tab = LogTab
type Step =
  | { view: 'pin'; meal: PinnedMeal }
  | { view: 'pins' }
  | { view: 'managePins' }
  | { view: 'direct' }
  | { view: 'portion'; food: Food; via: Via; cached?: boolean }
  | { view: 'food'; food?: Food; barcode?: string; readLabel?: boolean }
  | { view: 'recipe'; food?: Food }
interface Props extends Omit<LogProps, 'onClose'> {
  onClose: (dirty: boolean, logged: boolean) => void
  origin?: HTMLElement
  initialStep?: 'food'
  initialImage?: File
  pins: PinnedMeal[]
  initialPin?: PinnedMeal
  showPins?: boolean
  day?: Day
  changed: () => void
  initialTab?: Tab
  editFood?: Food
}
const ounce = 28.349523125
interface ListProps {
  foods: Food[]
  locale: Locale
  units: Units
  remote?: boolean
  busy: boolean
  choose: (food: Food) => void
  quick: (food: Food) => void
  toggle: (food: Food) => void
}
function FoodList({ foods, locale, units, remote, busy, choose, quick, toggle }: ListProps) {
  return (
    <ul className="om-food-list">
      {foods.map((food) => (
        <li key={food.id}>
          <button className="om-food-name" onClick={() => choose(food)}>
            <FoodLabel icon={food.icon} name={food.name} recipe={food.source === 'recipe'} size={32}>
              <strong>{food.name}</strong>
              <small>
                {remote && 'Open Food Facts · '}
                {food.brand && food.brand + ' · '}
                {mass(food.default_serving_g, units, locale)} ·{' '}
                {Math.round((food.kcal_per_100g * food.default_serving_g) / 100)} kcal
              </small>
            </FoodLabel>
          </button>
          {!remote && (
            <button
              className="om-icon"
              aria-label={t(locale, food.is_favorite ? 'unfavorite' : 'favoriteLabel', { name: food.name })}
              aria-pressed={!!food.is_favorite}
              disabled={busy}
              onClick={() => toggle(food)}
            >
              <Star size={16} fill={food.is_favorite ? 'currentColor' : 'none'} />
            </button>
          )}
          <button
            className="om-icon om-add"
            disabled={busy}
            aria-label={t(locale, 'add', { name: food.name })}
            onClick={() => quick(food)}
          >
            <Plus size={18} />
          </button>
        </li>
      ))}
    </ul>
  )
}

interface SearchProps {
  date: string
  slot: MealSlot
  onSaved: () => void
  locale: Locale
  units: Units
  recipes: boolean
  busy: boolean
  refresh: number
  choose: (food: Food) => void
  quick: (food: Food) => void
  mutated: () => void
  create: (kind: 'food' | 'recipe' | 'direct') => void
}
function SearchPanel({
  locale,
  units,
  recipes,
  busy,
  refresh,
  choose,
  quick,
  create,
  mutated,
  date,
  slot,
  onSaved,
}: SearchProps) {
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<string | null>(null)
  const [favorites, setFavorites] = useState(false)
  const [remote, setRemote] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [remoteFoods, setRemoteFoods] = useState<Food[]>([])
  const [localError, setLocalError] = useState('')
  const [remoteStatus, setRemoteStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const {
    rows: local,
    more,
    loadMore,
    favorite,
    error: searchError,
  } = useFoodSearch(query, recipes ? 'recipe' : favorites ? 'favorites' : 'all', refresh)
  useEffect(() => {
    function update() {
      setOnline(navigator.onLine)
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  useEffect(() => {
    setRemoteFoods([])
    setRemoteStatus('idle')
    if (!remote || !online || query.trim().length < 2 || recipes || favorites) return
    const controller = new AbortController()
    setRemoteStatus('loading')
    const timer = setTimeout(() => {
      void searchOpenFoodFacts(query, locale, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setRemoteFoods(result)
            setRemoteStatus('done')
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setRemoteStatus('error')
        })
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, remote, online, recipes, favorites, locale])
  async function toggle(food: Food) {
    try {
      await favorite(food)
      mutated()
      setLocalError('')
    } catch {
      setLocalError(t(locale, 'yourFavoriteCouldNotBeUpdated'))
    }
  }
  const visible = local
  const remoteVisible = remoteFoods.filter((f) => !local.some((item) => item.id === f.id))
  const props = { locale, units, busy, choose, quick, toggle }
  if (draft !== null)
    return (
      <div>
        <button className="om-back" onClick={() => setDraft(null)}>
          <ArrowLeft size={16} />
          {t(locale, 'back')}
        </button>
        <h3>{t(locale, 'reviewFoods')}</h3>
        <MealComposer text={draft} date={date} locale={locale} slot={slot} done={onSaved} />
      </div>
    )
  return (
    <div className="om-search-panel">
      {recipes && (
        <div className="om-create-actions">
          <button className="button" onClick={() => create('recipe')}>
            <BookOpen size={16} />
            {t(locale, 'createRecipe')}
          </button>
          <button className="button" onClick={() => create('food')}>
            <Plus size={16} />
            {t(locale, 'createFood')}
          </button>
        </div>
      )}
      <label className="om-search-input">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          autoFocus
          aria-label={t(locale, 'searchFoods')}
          placeholder={recipes ? t(locale, 'searchRecipes') : t(locale, 'searchFoodsOrBrands')}
          value={query}
          onChange={(e) => {
            setRemote(0)
            setQuery(e.target.value)
          }}
        />
      </label>
      {!recipes &&
        (query.includes('+') ? (
          <button className="button primary" onClick={() => setDraft(query)}>
            {t(locale, 'reviewFoods')}
          </button>
        ) : (
          <small className="om-hint">{t(locale, 'multiHint')}</small>
        ))}
      {!recipes && (
        <div className="om-filter-row">
          <div className="om-segment">
            <button aria-pressed={!favorites} onClick={() => setFavorites(false)}>
              <Clock3 size={14} />
              {t(locale, 'recent')}
            </button>
            <button
              aria-pressed={favorites}
              onClick={() => {
                setRemote(0)
                setFavorites(true)
              }}
            >
              <Star size={14} />
              {t(locale, 'favorites')}
            </button>
          </div>
        </div>
      )}
      <h3 className="om-list-title">{recipes ? t(locale, 'yourRecipes') : t(locale, 'localCatalog')}</h3>
      {(localError || searchError) && (
        <p role="alert" className="om-error">
          {localError || t(locale, 'theLocalCatalogCouldNotBeRead')}
        </p>
      )}
      {visible.length > 0 ? (
        <FoodList {...props} foods={visible} />
      ) : (
        <p className="om-empty">
          {favorites
            ? t(locale, 'starAFoodToSaveItHere')
            : recipes
              ? t(locale, 'yourSavedRecipesWillAppearHere')
              : t(locale, 'noMatchingFoodsOnThisDevice')}
        </p>
      )}
      {more && (
        <button className="button" onClick={loadMore}>
          {t(locale, 'loadMore')}
        </button>
      )}
      {!recipes && !favorites && (
        <div className="om-remote">
          {online ? (
            <button
              type="button"
              className="om-create-link"
              disabled={query.trim().length < 2 || remoteStatus === 'loading'}
              onClick={() => setRemote((n) => n + 1)}
            >
              <Search size={16} />
              {t(locale, 'searchOpenFoodFacts')}
            </button>
          ) : (
            <p className="om-hint">{t(locale, 'offlineLocalCatalog')}</p>
          )}
          {remote > 0 && online && (
            <>
              {remoteStatus === 'loading' && (
                <p className="om-hint" role="status">
                  {t(locale, 'searchingOpenFoodFacts')}
                </p>
              )}
              {remoteStatus === 'error' && (
                <p className="om-hint" role="status">
                  {t(locale, 'openFoodFactsCouldNotBeReached')}
                </p>
              )}
              {remoteStatus === 'done' &&
                (remoteVisible.length ? (
                  <FoodList {...props} foods={remoteVisible} remote />
                ) : (
                  <p className="om-hint">{t(locale, 'noAdditionalResults')}</p>
                ))}
            </>
          )}
        </div>
      )}
      {!recipes && (
        <button className="button" onClick={() => create('direct')}>
          {t(locale, 'logCaloriesAndMacros')}
        </button>
      )}
      {!recipes && (
        <button className="om-create-link" onClick={() => create('food')}>
          <Plus size={16} />
          {t(locale, 'createFood')}
        </button>
      )}
    </div>
  )
}
interface PortionProps {
  step: Extract<Step, { view: 'portion' }>
  locale: Locale
  units: Units
  slot: MealSlot
  busy: boolean
  back: () => void
  edit: () => void
  save: (grams: number) => void
}
function PortionPanel({ step, locale, units, slot, busy, back, edit, save }: PortionProps) {
  const { food, cached } = step
  const multiplier = units === 'metric' ? 1 : ounce
  const unit = units === 'metric' ? 'g' : 'oz'
  const [grams, setGrams] = useState(food.default_serving_g)
  const [value, setValue] = useState(String(Number((grams / multiplier).toFixed(4))))
  const [last, setLast] = useState<number | null>(null)

  function select(g: number) {
    setGrams(g)
    setValue(String(Number((g / multiplier).toFixed(4))))
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (grams > 0 && Number.isFinite(grams)) save(grams)
  }
  return (
    <form className="om-portion om-editor" onSubmit={submit}>
      <button type="button" className="om-back" onClick={back}>
        <ArrowLeft size={16} />
        {t(locale, 'back')}
      </button>
      <div className="om-portion-heading">
        <div>
          <h3>
            <FoodLabel icon={food.icon} name={food.name} recipe={food.source === 'recipe'} size={28} />
          </h3>
          <p className="om-hint">
            {[
              food.brand,
              cached === true
                ? t(locale, 'localCache')
                : food.source === 'off'
                  ? 'Open Food Facts'
                  : food.source === 'recipe'
                    ? t(locale, 'yourRecipe')
                    : t(locale, 'localCatalog'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {['custom', 'recipe'].includes(food.source) && (
          <button type="button" aria-label={t(locale, 'edit')} className="om-icon" onClick={edit}>
            <Pencil size={17} />
          </button>
        )}
      </div>
      {food.estimated_kcal === 1 && (
        <p className="om-hint">{t(locale, 'energyEstimatedFromMacronutrients')}</p>
      )}
      <label>
        {t(locale, 'amount')} ({unit})
        <input
          autoFocus
          type="number"
          step="any"
          min="0.00001"
          required
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setGrams(Number(e.target.value) * multiplier)
          }}
        />
      </label>
      <div className="om-chips">
        {[30, 50, 100].map((g) => (
          <button type="button" key={g} aria-pressed={grams === g} onClick={() => select(g)}>
            {mass(g, units, locale)}
          </button>
        ))}
      </div>
      <div className="om-chips" aria-label={t(locale, 'servings')}>
        {[0.5, 1, 1.5, 2].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={grams === food.default_serving_g * n}
            onClick={() => select(food.default_serving_g * n)}
          >
            {n.toLocaleString(locale)}×
          </button>
        ))}
        {last !== null && (
          <button type="button" onClick={() => select(last)}>
            {t(locale, 'lastPortion')} · {mass(last, units, locale)}
          </button>
        )}
      </div>
      <PersonalPortions onLast={setLast} food={food} grams={grams} select={select} locale={locale} />
      <div className="om-portions-grid">
        {(
          [
            [t(locale, 'energy'), food.kcal_per_100g, 'kcal'],
            [t(locale, 'proteinPlural'), food.protein_per_100g, 'g'],
            [t(locale, 'carbs'), food.carbs_per_100g, 'g'],
            [t(locale, 'fat'), food.fat_per_100g, 'g'],
          ] as const
        ).map(([label, n, suffix]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>
              {Number(((n * grams) / 100).toFixed(suffix === 'kcal' ? 0 : 1))} <small>{suffix}</small>
            </strong>
          </div>
        ))}
      </div>
      {step.via === 'barcode' && (
        <small className="om-hint">
          100 g · {number(food.kcal_per_100g, locale)} kcal ·{' '}
          {macroLine(locale, food.protein_per_100g, food.carbs_per_100g, food.fat_per_100g)}
        </small>
      )}
      <button className="button primary om-submit" disabled={busy || grams <= 0}>
        {t(locale, 'addToMeal', { slot: slotName(locale, slot).toLocaleLowerCase(locale) })}
        <ChevronRight size={16} />
      </button>
    </form>
  )
}

function DirectEntry({
  date,
  slot,
  locale,
  units,
  onSaved,
  back,
}: Omit<LogProps, 'onClose'> & { back: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const val = (key: string) => Number(form.get(key))
    const protein_g = val('protein'),
      carbs_g = val('carbs'),
      fat_g = val('fat')
    const kcal = form.get('kcal') ? val('kcal') : 4 * (protein_g + carbs_g) + 9 * fat_g
    if (!(kcal || protein_g || carbs_g || fat_g)) {
      setError(t(locale, 'enterCaloriesOrMacros'))
      return
    }
    setBusy(true)
    try {
      await db.logDirect(
        date,
        slot,
        String(form.get('name')).trim() || t(locale, 'quickMeal'),
        val('amount') * (units === 'metric' ? 1 : ounce),
        { kcal, protein_g, carbs_g, fat_g, fiber_g: 0 },
      )
      onSaved()
    } catch (reason) {
      setError(String(reason))
      setBusy(false)
    }
  }
  return (
    <form className="om-editor" onSubmit={submit}>
      <button type="button" className="om-back" onClick={back}>
        <ArrowLeft size={16} />
        {t(locale, 'back')}
      </button>
      <h3>{t(locale, 'logCaloriesAndMacros')}</h3>
      <label>
        {t(locale, 'mealName')}
        <input name="name" maxLength={160} />
      </label>
      <div className="om-fields">
        <label>
          {t(locale, 'portionWeight')} ({units === 'metric' ? 'g' : 'oz'})
          <input
            type="number"
            step="any"
            min="0.001"
            required
            name="amount"
            defaultValue={units === 'metric' ? 100 : 3.5}
          />
        </label>
        <label>
          {t(locale, 'energy')} (kcal)
          <input type="number" step="any" min="0" name="kcal" placeholder={t(locale, 'fromMacros')} />
        </label>
        {(['protein', 'carbs', 'fat'] as const).map((key) => (
          <label key={key}>
            {t(locale, key)} (g)
            <input type="number" min="0" step="any" name={key} />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {t(locale, 'saveEntry')}
      </button>
    </form>
  )
}

export default function QuickAddSheet({ initialTab = 'search', initialStep, editFood, ...props }: Props) {
  const { date, locale, units, onClose } = props
  const [tab, setTab] = useState<Tab>(initialTab)
  const [slot, setSlot] = useState(props.slot)
  const [step, setStep] = useState<Step | null>(
    editFood
      ? { view: editFood.source === 'recipe' ? 'recipe' : 'food', food: editFood }
      : initialStep
        ? { view: initialStep }
        : props.initialPin
          ? { view: 'pin', meal: props.initialPin }
          : props.showPins
            ? { view: 'pins' }
            : null,
  )
  const [pendingDraft, setPendingDraft] = useState(() => readDraft(date))
  const [restored, setRestored] = useState<ScannerDraft>()
  const [busy, setBusy] = useState(false)
  const dirty = useRef(false)
  const [lastQuick, setLastQuick] = useState<LogReceipt>()
  const [added, setAdded] = useState(0)
  const saving = useRef(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    const trigger =
      props.origin ??
      (document.activeElement?.matches('button,a')
        ? document.activeElement
        : document.querySelector('.nav-add'))
    node.showModal()
    const stop = !editFood && !initialStep ? zoomRect(node, trigger) : undefined
    node?.querySelector<HTMLInputElement>('input[type=search]')?.focus()
    return () => {
      stop?.()
      node.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  function close() {
    if (!saving.current) onClose(dirty.current, added > 0)
  }
  function reset() {
    setStep(null)
    setError('')
  }
  function rememberDraft() {
    if (tab === 'ai') {
      setPendingDraft(readDraft(date))
      setRestored(undefined)
    }
  }
  function choosePin(meal: PinnedMeal) {
    rememberDraft()
    setStep({ view: 'pin', meal })
  }
  function onSaved() {
    if (!editFood && !initialStep)
      localStorage.setItem(
        'om.lastLogTab',
        step?.view === 'pin' || step?.view === 'managePins' ? 'pins' : tab,
      )
    props.onSaved()
  }
  function selectTab(next: Tab) {
    if (next !== tab) rememberDraft()
    localStorage.setItem('om.lastLogTab', next)
    reset()
    setTab(next)
  }
  function openFood(food: Food, via: Via = 'search', cached?: boolean) {
    setError('')
    setStep({ view: 'portion', food, via: food.source === 'recipe' ? 'recipe' : via, cached })
  }
  async function log(food: Food, grams: number, via: Via, keepOpen = false) {
    if (saving.current || !Number.isFinite(grams) || grams <= 0) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      const receipt = await db.log(date, slot, [{ food, grams }], via)
      dirty.current = true
      if (keepOpen) {
        localStorage.setItem('om.lastLogTab', tab)
        setLastQuick(receipt)
        setAdded((n) => n + 1)
        setRefresh((n) => n + 1)
      } else onSaved()
    } catch (reason) {
      setError(mealError(locale, reason))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  async function undoQuick() {
    if (!lastQuick || saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await db.undoLog(lastQuick)
      setLastQuick(undefined)
      setAdded((n) => n - 1)
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(mealError(locale, e))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  function didCreate(food: Food) {
    setRefresh((n) => n + 1)
    dirty.current = true
    if (editFood || initialStep === 'food') {
      onSaved()
      return
    }
    openFood(food, tab === 'scan' ? 'barcode' : 'search', tab === 'scan')
  }
  async function savePin(meal: PinnedMeal) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      await db.logPinned(date, meal.id)
      onSaved()
    } catch (e) {
      setError(mealError(locale, e))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  function resume() {
    if (!pendingDraft) return
    setSlot(pendingDraft.slot)
    setRestored(pendingDraft)
    setPendingDraft(undefined)
    reset()
    setTab('ai')
  }
  const libraryEditor = Boolean(editFood || initialStep)
  const tabs = [
    ['search', Search, t(locale, 'search')],
    ['scan', ScanBarcode, t(locale, 'barcode')],
    ['ai', Sparkles, t(locale, 'aiMeal')],
    ['recipes', BookOpen, t(locale, 'recipes')],
  ] as const
  const loading = (
    <p role="status" className="om-hint">
      {t(locale, 'loading')}
    </p>
  )
  return (
    <dialog
      className={'om-sheet' + (tab === 'ai' && !step ? ' camera-sheet' : '')}
      ref={dialog}
      data-zoom={!libraryEditor || undefined}
      aria-labelledby="om-log-title"
      onKeyDown={keepDialogFocus}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target !== dialog.current) return
        if (step?.view === 'food' || step?.view === 'recipe' || step?.view === 'direct' || tab === 'ai')
          return
        const r = dialog.current.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
      }}
    >
      <div className="om-sheet-head">
        <div className="om-sheet-title">
          <span>
            <Utensils size={18} />
          </span>
          <h2 id="om-log-title">{libraryEditor ? t(locale, 'foods') : t(locale, 'logFood')}</h2>
        </div>
        <button className="om-icon" aria-label={t(locale, 'close')} onClick={close}>
          <X size={20} />
        </button>
      </div>
      {!libraryEditor && (
        <>
          <div className="om-sheet-meta">
            <span className="om-session-count" role="status">
              {added > 0 ? (
                <>
                  {t(locale, 'added')} · {added}{' '}
                  {lastQuick && (
                    <button className="habit-shortcut" disabled={busy} onClick={() => void undoQuick()}>
                      {t(locale, 'undo')}
                    </button>
                  )}
                </>
              ) : (
                !step && (
                  <button
                    type="button"
                    className="habit-shortcut"
                    onClick={() => {
                      rememberDraft()
                      setStep({ view: 'managePins' })
                    }}
                  >
                    {t(locale, 'myHabits')}
                  </button>
                )
              )}
            </span>
            <label htmlFor="om-meal">{t(locale, 'meal')}</label>
            <select
              id="om-meal"
              disabled={busy || step?.view === 'pin'}
              value={step?.view === 'pin' ? step.meal.slot : slot}
              onChange={(e) => setSlot(e.target.value as MealSlot)}
            >
              {slots.map((s) => (
                <option key={s} value={s}>
                  {slotName(locale, s)}
                </option>
              ))}
            </select>
          </div>
          <nav className="om-tabs" aria-label={t(locale, 'loggingMethod')}>
            {tabs.map(([key, Icon, label]) => (
              <button
                key={key}
                disabled={busy}
                aria-pressed={!step && tab === key}
                onClick={() => selectTab(key)}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav>
        </>
      )}
      <div className="om-sheet-body">
        {!libraryEditor && !step && (!pendingDraft || tab !== 'ai') && (
          <PinnedMeals meals={props.pins} locale={locale} choose={choosePin} />
        )}
        {!libraryEditor && !step && pendingDraft && (
          <div className="resume-dish">
            <small>
              {t(locale, 'draftLocal')} · {slotName(locale, pendingDraft.slot)}
            </small>
            <strong>{pendingDraft.review.summary || pendingDraft.review.rows[0]?.basis.name}</strong>
            <div className="button-row">
              <button type="button" className="button primary" onClick={resume}>
                {t(locale, 'resumeDish')}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  clearDraft(date)
                  setPendingDraft(undefined)
                  setRestored(undefined)
                }}
              >
                {t(locale, 'discardDraft')}
              </button>
            </div>
          </div>
        )}
        {step?.view === 'pin' ? (
          <section className="om-editor">
            <button className="om-back" onClick={reset}>
              {t(locale, 'back')}
            </button>
            <h3>
              <FoodLabel
                name={step.meal.first_name}
                icon={step.meal.icon}
                recipe={step.meal.source === 'recipe'}
              >
                {step.meal.name}
              </FoodLabel>
            </h3>
            <p>
              {slotName(locale, step.meal.slot)} · {mass(step.meal.grams, units, locale)}
            </p>
            <button className="button primary" disabled={busy} onClick={() => void savePin(step.meal)}>
              {t(locale, 'save')}
            </button>
          </section>
        ) : step?.view === 'pins' ? (
          <section className="om-editor">
            <h3>{t(locale, 'pinnedMeals')}</h3>
            <PinnedMeals meals={props.pins} locale={locale} choose={choosePin} />
            {!props.pins.length && <p>{t(locale, 'pinHelp')}</p>}
            <button className="button" onClick={() => setStep({ view: 'managePins' })}>
              {t(locale, 'myHabits')}
            </button>
          </section>
        ) : step?.view === 'managePins' && props.day ? (
          <HabitualMeals
            date={date}
            locale={locale}
            day={props.day}
            pinsChanged={props.changed}
            done={onSaved}
          />
        ) : step?.view === 'direct' ? (
          <DirectEntry date={date} locale={locale} units={units} slot={slot} onSaved={onSaved} back={reset} />
        ) : step?.view === 'food' ? (
          <FoodEditorModal
            locale={locale}
            food={step.food}
            barcode={step.barcode}
            readLabel={step.readLabel}
            onCreated={didCreate}
            onBack={libraryEditor ? close : reset}
          />
        ) : step?.view === 'recipe' ? (
          <RecipeBuilderModal
            locale={locale}
            food={step.food}
            onCreated={didCreate}
            onBack={libraryEditor ? close : reset}
          />
        ) : step?.view === 'portion' ? (
          <PortionPanel
            key={step.food.id}
            step={step}
            locale={locale}
            units={units}
            slot={slot}
            busy={busy}
            back={reset}
            edit={() => setStep({ view: step.food.source === 'recipe' ? 'recipe' : 'food', food: step.food })}
            save={(grams) => void log(step.food, grams, step.via)}
          />
        ) : tab === 'scan' ? (
          <Suspense fallback={loading}>
            <BarcodeScannerView
              locale={locale}
              onFound={(food, cached) => openFood(food, 'barcode', cached)}
              onCreate={(barcode, readLabel) => setStep({ view: 'food', barcode, readLabel })}
            />
          </Suspense>
        ) : tab === 'ai' && pendingDraft ? null : tab === 'ai' ? (
          <Suspense fallback={loading}>
            <AiMealLoggerSheet
              {...props}
              onSaved={onSaved}
              savingState={(value) => {
                saving.current = value
                setBusy(value)
              }}
              draft={restored}
              onClose={close}
              slot={slot}
              barcode={() => selectTab('scan')}
              label={() => setStep({ view: 'food', readLabel: true })}
            />
          </Suspense>
        ) : (
          <SearchPanel
            date={date}
            slot={slot}
            onSaved={onSaved}
            mutated={() => {
              dirty.current = true
            }}
            key={tab}
            locale={locale}
            units={units}
            busy={busy}
            refresh={refresh}
            recipes={tab === 'recipes'}
            choose={(food) => openFood(food)}
            quick={(food) =>
              void log(food, food.default_serving_g, food.source === 'recipe' ? 'recipe' : 'quick', true)
            }
            create={(view) => setStep({ view })}
          />
        )}
        {error && (
          <p role="alert" className="om-error">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}
