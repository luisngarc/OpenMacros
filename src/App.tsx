import { DiaryWeek } from './components/DiaryWeek'
import { useHorizontalSwipe } from './components/useHorizontalSwipe'
import { SystemBar } from './components/SystemBar'
import { PinnedMeals, type PinnedMeal, type StartMethod } from './components/PinnedMeals'
import { clearScannerDrafts } from './services/scannerDraft'
import { takeIncomingPhoto } from './services/incomingPhoto'
import type { LogReceipt } from './domain/types'
import { playRetroSound } from './domain/retroSound'
import { FoodIconSheet, FoodIconLanguage } from './components/FoodIcon'
import { MealCameraFilter } from './components/MealCameraFilter'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Flame,
  Database,
  Plus,
  NotebookPen,
  LibraryBig,
  ChartNoAxesColumn,
  Settings2,
  X,
} from './components/Pixels'
import { DayCache } from './db/dayCache'
import { db, localChanges, sync } from './db/client'
import type { Day, Entry, Food, Locale, MealSlot, Units } from './domain/types'
import { translatedDemoNames } from './i18n/demoNames'
import { t, localDate, shiftDay, loadLocale, slotName } from './i18n/strings'
import { defaultSlotForNow, weekStart } from './domain/nutrition'
import TodayView from './components/TodayView'
import { LocalDialog } from './components/LocalDialog'
const PlanWizard = lazy(() => import('./components/PlanWizard'))
const DailySleeve = lazy(() => import('./components/DailySleeve'))
const PortionScale = lazy(() => import('./components/PortionScale'))
import type { DbStatus, Theme } from './components/SettingsView'

const SettingsView = lazy(() => import('./components/SettingsView'))
const TrendsView = lazy(() => import('./components/TrendsView'))
const FoodsView = lazy(() => import('./components/FoodsView'))
const QuickAddSheet = lazy(() => import('./components/QuickAddSheet'))
const navIcons = { diary: NotebookPen, foods: LibraryBig, trends: ChartNoAxesColumn, settings: Settings2 }
const pages = ['diary', 'trends', 'foods', 'settings'] as const
type Page = (typeof pages)[number]
type Sheet = {
  initialPin?: PinnedMeal
  showPins?: boolean
  initialImage?: File
  origin?: HTMLElement
  slot: MealSlot
  initialStep?: 'food'
  initialTab?: 'search' | 'scan' | 'ai' | 'recipes'
  editFood?: Food
}
function currentPage(): Page {
  if (location.hash.startsWith('#recipe=')) return 'foods'
  const hash = location.hash.slice(1) as Page
  return pages.includes(hash) ? hash : 'diary'
}
function pref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = localStorage.getItem('om.' + key) as T
  return allowed.includes(value) ? value : fallback
}

export default function App({ initialLocale }: { initialLocale: Locale }) {
  const [page, setPage] = useState<Page>(currentPage),
    [date, setDate] = useState(localDate)
  const [locale, setLanguage] = useState(initialLocale)
  const languageRequest = useRef(0)
  async function changeLanguage(next: Locale) {
    const request = ++languageRequest.current
    try {
      await loadLocale(next)
      if (request === languageRequest.current) {
        setLanguage(next)
        setMessage((current) => (current?.entry || current?.receipt ? current : undefined))
        localStorage.setItem('om.locale', next)
      }
    } catch {
      if (request === languageRequest.current) notify(t(locale, 'localeLoadError'))
    }
  }
  const [theme, setAppearance] = useState(() =>
      pref<Theme>('theme', ['light', 'dark', 'system', 'phosphor', 'coral'], 'light'),
    ),
    [units, setUnits] = useState(() => pref<Units>('units', ['metric', 'imperial'], 'metric'))
  const [started, setStarted] = useState(() => localStorage.getItem('om.started') === '1'),
    [sheet, setSheet] = useState<Sheet>()
  const [record, setRecord] = useState<{ date: string; day: Day }>(),
    [version, setVersion] = useState(0),
    [failure, setFailure] = useState(''),
    [online, setOnline] = useState(navigator.onLine)
  const [message, setMessage] = useState<{ text: string; entry?: Entry; receipt?: LogReceipt }>(),
    [working, setWorking] = useState(false)
  const [startMethod, setStartMethod] = useState(() =>
    pref<StartMethod>('plusMethod', ['ai', 'search', 'scan', 'recipes', 'last', 'pins'], 'last'),
  )
  const [homeStreak, setHomeStreak] = useState(() => localStorage.getItem('om.homeStreak') === '1')
  const [pins, setPins] = useState<PinnedMeal[]>([])
  const lastReceipt = useRef<LogReceipt | undefined>(undefined)
  const [cache] = useState(() => new DayCache())
  const pendingWrites = useRef(new Map<string, number>())
  const [status, setStatus] = useState<DbStatus>()
  const [statusVersion, refreshStatus] = useState(0)
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const changed = useCallback(() => {
    cache.clear()
    setVersion((v) => v + 1)
  }, [cache])
  useEffect(() => {
    const invalidate = (event: Event) => {
      cache.clear()
      if ((event as CustomEvent<string>).detail === 'undoLog') {
        lastReceipt.current = undefined
        setMessage(undefined)
      }
      if (['clear', 'importJson', 'importIfUnchanged'].includes((event as CustomEvent<string>).detail)) {
        clearScannerDrafts()
        lastReceipt.current = undefined
        setMessage(undefined)
      }
    }
    localChanges.addEventListener('mutation', invalidate)
    return () => localChanges.removeEventListener('mutation', invalidate)
  }, [cache])
  useEffect(() => {
    function logged(event: Event) {
      const { receipt, repeated } = (event as CustomEvent<{ receipt: LogReceipt; repeated: boolean }>).detail
      lastReceipt.current = receipt
      clearTimeout(timeout.current)
      playRetroSound('saved')
      setMessage({
        text: t(locale, repeated ? 'repeatedInSlot' : 'loggedInSlot', {
          name: receipt.name,
          slot: slotName(locale, receipt.slot).toLocaleLowerCase(locale),
        }),
        receipt,
      })
      timeout.current = setTimeout(() => {
        lastReceipt.current = undefined
        setMessage(undefined)
      }, 10000)
    }
    localChanges.addEventListener('logged', logged)
    return () => localChanges.removeEventListener('logged', logged)
  }, [locale])
  useEffect(() => {
    let active = true
    db.pinnedMeals()
      .then((rows) => {
        if (active) setPins(rows)
      })
      .catch((e) => {
        if (active) setFailure(String(e))
      })
    return () => {
      active = false
    }
  }, [version])

  const notify = useCallback(
    (text: string, entry?: Entry) => {
      if (!entry && lastReceipt.current && text === t(locale, 'diaryUpdated')) return
      lastReceipt.current = undefined
      clearTimeout(timeout.current)
      setMessage({ text, entry })
      timeout.current = setTimeout(() => setMessage(undefined), 5000)
    },
    [locale],
  )
  useEffect(() => () => clearTimeout(timeout.current), [])
  useEffect(() => {
    let active = true
    setFailure('')
    cache
      .read(date)
      .then((day) => {
        if (!active) return
        setRecord((previous) =>
          pendingWrites.current.has(date) && previous?.date === date ? previous : { date, day },
        )
        for (const offset of [-1, 1]) void cache.read(shiftDay(date, offset)).catch(() => {})
      })
      .catch((error) => {
        if (active) setFailure(String(error))
      })
    return () => {
      active = false
    }
  }, [cache, date, version])
  const inSettings = page === 'settings'
  const settingsVersion = inSettings ? version : 0
  useEffect(() => {
    let active = true
    db.status()
      .then((value) => {
        if (active) setStatus(value)
      })
      .catch((error) => {
        if (active) setFailure(String(error))
      })
    return () => {
      active = false
    }
  }, [statusVersion, settingsVersion, inSettings])
  useEffect(() => {
    const onHash = () => {
        setPage(currentPage())
        scrollport.current?.scrollTo(0, 0)
      },
      network = () => setOnline(navigator.onLine)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    const onSync = ({ data }: MessageEvent) => {
      changed()
      if (['clear', 'importJson', 'importIfUnchanged'].includes(data)) {
        clearScannerDrafts()
        lastReceipt.current = undefined
        setMessage(undefined)
        setSheet(undefined)
      }
      if (
        [
          'demo',
          'clear',
          'importJson',
          'importIfUnchanged',
          'copyYesterday',
          'duplicateMeal',
          'removeMeal',
          'log',
          'logPinned',
          'undoLog',
          'logFromFridge',
          'logCatalog',
          'logDirect',
          'removeEntry',
          'restoreEntry',
        ].includes(data)
      )
        refreshStatus((v) => v + 1)
    }
    sync?.addEventListener('message', onSync)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      sync?.removeEventListener('message', onSync)
    }
  }, [changed])
  const firstDay = weekStart(date)
  const [weekTotals, setWeekTotals] = useState<Awaited<ReturnType<typeof db.trends>>>([])
  const [streak, setStreak] = useState(0)
  const [showStreak, setShowStreak] = useState(false)
  const today = localDate()
  useEffect(() => {
    let active = true
    Promise.all([db.trends(shiftDay(firstDay, 6), 7), db.streak(today)])
      .then(([week, count]) => {
        if (active) {
          setWeekTotals(week)
          setStreak(count)
        }
      })
      .catch((err) => {
        if (active) notify(String(err))
      })
    return () => {
      active = false
    }
  }, [firstDay, today, version, notify])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (sheet) {
        // Escape also cancels a quick logger whose lazy module is still loading.
        if (e.key === 'Escape') {
          e.preventDefault()
          setSheet(undefined)
        }
        return
      }
      if (
        (page === 'diary' || page === 'trends') &&
        !e.repeat &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !(
          e.target instanceof Element &&
          e.target.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')
        ) &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault()
        setDate((current) => shiftDay(current, e.key === 'ArrowLeft' ? -1 : 1))
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSheet((prev) => prev ?? { slot: defaultSlotForNow() })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [page, sheet])
  useEffect(() => {
    document.documentElement.lang = locale
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (manifest)
      manifest.href = locale === 'en' ? '/manifest.webmanifest' : '/manifest.' + locale + '.webmanifest'
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (description) description.content = t(locale, 'appDescription')
  }, [locale])
  useEffect(() => {
    localStorage.setItem('om.units', units)
  }, [units])
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const effective = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.skin = theme
      document.documentElement.dataset.theme =
        effective === 'phosphor' ? 'dark' : effective === 'coral' ? 'light' : effective
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content =
        effective === 'phosphor'
          ? '#102019'
          : effective === 'coral'
            ? '#f5e5d9'
            : effective === 'dark'
              ? '#141414'
              : '#ece8df'
    }
    apply()
    localStorage.setItem('om.theme', theme)
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
  function start() {
    setStarted(true)
    localStorage.setItem('om.started', '1')
  }
  function go(p: Page) {
    location.hash = p
  }
  async function demo() {
    if (working || !status) return
    setWorking(true)
    try {
      await db.demo(!status.demo, translatedDemoNames(locale))
      const day = await cache.read(date)
      setRecord((previous) => (previous?.date === date ? { date, day } : previous))
      refreshStatus((v) => v + 1)
      start()
      changed()
      notify(status.demo ? t(locale, 'sampleDataRemoved') : t(locale, 'sampleWeekLoaded'))
    } catch (e) {
      notify(String(e))
    } finally {
      setWorking(false)
    }
  }
  async function updateDay(
    target: string,
    patch: (day: Day) => Day,
    write: () => Promise<void>,
    after?: () => void,
  ) {
    const pending = pendingWrites.current
    pending.set(target, (pending.get(target) ?? 0) + 1)
    setRecord((prev) => (prev?.date === target ? { date: target, day: patch(prev.day) } : prev))
    try {
      await write()
      after?.()
    } catch (error) {
      notify(String(error))
    } finally {
      const remaining = pending.get(target)! - 1
      if (remaining) pending.set(target, remaining)
      else {
        pending.delete(target)
        changed()
      }
    }
  }
  function water(delta: number) {
    return updateDay(
      date,
      (day) => ({ ...day, water_ml: Math.max(0, day.water_ml + delta) }),
      () => db.water(date, delta),
    )
  }
  function remove(entry: Entry) {
    return updateDay(
      entry.date,
      (day) => ({ ...day, entries: day.entries.filter((e) => e.id !== entry.id) }),
      () => db.removeEntry(entry.id),
      () => notify(t(locale, 'entryDeleted'), entry),
    )
  }
  const [wizard, setWizard] = useState(false)
  const [waterShortcut, setWaterShortcut] = useState(false)
  const [backupSince] = useState(() => {
    const key = 'om.firstUse'
    const prev = localStorage.getItem(key)
    if (!prev) localStorage.setItem(key, String(Date.now()))
    return Number(prev || Date.now())
  })
  const backupDue =
    Boolean(status?.firstPersonalDate || record?.day.entries.some((entry) => !entry.is_demo)) &&
    Date.now() -
      Number(
        localStorage.getItem('om.lastBackup') ||
          Math.min(
            backupSince,
            status?.firstPersonalDate ? Date.parse(status.firstPersonalDate) : backupSince,
          ),
      ) >
      14 * 86400000
  useEffect(() => {
    const url = new URL(location.href),
      launch = url.searchParams.get('action')
    if (launch !== 'share') void takeIncomingPhoto(null).catch(() => {})
    if (!launch) return
    const token = url.searchParams.get('share')
    url.searchParams.delete('action')
    url.searchParams.delete('share')
    history.replaceState(null, '', url)
    if (launch === 'water') {
      setWaterShortcut(true)
      return
    }
    if (launch === 'barcode' || launch === 'scan') {
      setSheet({ slot: defaultSlotForNow(), initialTab: launch === 'scan' ? 'ai' : 'scan' })
      return
    }
    if (launch === 'share') {
      void (async () => {
        const photo = await takeIncomingPhoto(token)
        if (!photo) throw Error()
        setSheet({
          slot: defaultSlotForNow(),
          initialTab: 'ai',
          initialImage: photo,
        })
      })().catch(() => {
        notify(t(locale, 'newPhotoError'))
        setSheet({ slot: defaultSlotForNow(), initialTab: 'ai' })
      })
    }
  }, [])
  const [sleeveOpen, setSleeveOpen] = useState(false)
  const [scaleOpen, setScaleOpen] = useState(false)
  const activeDay = record?.day
  const diary = page === 'diary',
    isDate = diary || page === 'trends'
  const daySwipe = useHorizontalSwipe(
    (dir) => setDate((current) => shiftDay(current, dir === 'left' ? 1 : -1)),
    '.recent-row, .daily-slides, button, a, input, select, textarea, dialog',
  )
  const title = {
    diary: t(locale, 'foodDiary'),
    trends: t(locale, 'progressTab'),
    foods: t(locale, 'foodLibrary'),
    settings: t(locale, 'settings'),
  }[page]
  const scrollport = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLElement>(null)
  const previous = useRef(page)
  useLayoutEffect(() => {
    if (previous.current === page || !screen.current) return
    screen.current.dataset.entry = pages.indexOf(page) > pages.indexOf(previous.current) ? 'forward' : 'back'
    previous.current = page
    if (!location.hash.startsWith('#recipe=') && !document.querySelector('dialog[open]')) {
      screen.current.querySelector('h1')?.focus({ preventScroll: true })
    }
  }, [page])
  useEffect(() => {
    document.title = title + ' · OpenMacros'
  }, [title])
  const preferredStart =
    startMethod === 'last'
      ? pref('lastLogTab', ['ai', 'search', 'scan', 'recipes', 'pins'] as const, 'ai')
      : startMethod
  const plusTab = preferredStart === 'pins' ? 'search' : preferredStart
  const navLink = (p: Page) => {
    const Icon = navIcons[p]
    return (
      <a
        key={p}
        href={'#' + p}
        aria-current={page === p ? 'page' : undefined}
        onClick={() => {
          if (p === page) scrollport.current?.scrollTo(0, 0)
        }}
      >
        <Icon size={18} aria-hidden="true" />
        <span>{t(locale, p === 'diary' ? 'homeTab' : p === 'trends' ? 'progressTab' : 'settingsTab')}</span>
      </a>
    )
  }
  return (
    <FoodIconLanguage value={locale}>
      <div
        className="app-shell"
        data-page={page}
        onClickCapture={(e) => {
          if (
            e.target instanceof Element &&
            e.target.closest('button:not(:disabled), .bottom-nav a, .week-active')
          )
            playRetroSound('key')
        }}
      >
        <MealCameraFilter />
        <FoodIconSheet />
        <div className="workspace-scroll" ref={scrollport}>
          <SystemBar />
          <header className="masthead">
            <div className="masthead-inner">
              <a className="brand" href="#diary">
                <img src="/icons/mark.svg" width="36" height="36" alt="" />
                MACROS
              </a>
              {diary && date !== today && (
                <button className="week-today" onClick={() => setDate(today)}>
                  {t(locale, 'today')}
                </button>
              )}
              {!online && <small className="offline-hint">{t(locale, 'offlineMode')}</small>}
              {diary && homeStreak && (
                <button
                  className="streak-badge"
                  data-active={streak > 0}
                  onClick={() => setShowStreak(true)}
                  aria-label={t(locale, 'dayStreak') + ' · ' + streak}
                >
                  <Flame size={20} />
                  <b>{streak}</b>
                </button>
              )}
            </div>
          </header>
          <div className="main-shell">
            <main id="main-content" {...(diary ? daySwipe : {})} ref={screen} key={page}>
              <div className={'screen-heading heading-' + page}>
                <h1 className={diary ? 'sr-only' : ''} tabIndex={-1}>
                  {title}
                </h1>
                {(isDate || page === 'foods') && (
                  <div className="page-head">
                    {page === 'trends' && (
                      <div className="date-nav">
                        <button
                          className="icon-button"
                          aria-label={t(locale, 'previousDay')}
                          onClick={() => setDate(shiftDay(date, -1))}
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <label className="date-select">
                          <CalendarDays size={15} />
                          <span>
                            {date === localDate() ? t(locale, 'today') + ' · ' : ''}
                            {new Date(date + 'T12:00:00').toLocaleDateString(locale, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                          <input
                            aria-label={t(locale, 'chooseDate')}
                            type="date"
                            value={date}
                            onClick={(e) => {
                              try {
                                e.currentTarget.showPicker()
                              } catch {
                                /* native date picker */
                              }
                            }}
                            onChange={(e) => {
                              if (e.target.value) setDate(e.target.value)
                            }}
                          />
                        </label>
                        <button
                          className="icon-button"
                          aria-label={t(locale, 'nextDay')}
                          onClick={() => setDate(shiftDay(date, 1))}
                        >
                          <ChevronRight size={16} />
                        </button>
                        {date !== localDate() && (
                          <button className="today-link" onClick={() => setDate(localDate())}>
                            {t(locale, 'today')}
                          </button>
                        )}
                      </div>
                    )}
                    {page === 'foods' && (
                      <button
                        className="button primary log-button"
                        onClick={() => setSheet({ slot: defaultSlotForNow(), initialStep: 'food' })}
                      >
                        <Plus size={18} />
                        {t(locale, 'createFood')}
                      </button>
                    )}
                    {diary && <DiaryWeek {...{ date, today, firstDay, weekTotals, locale, setDate }} />}
                  </div>
                )}
              </div>
              <div className="route-body">
                {failure ? (
                  <div className="panel database-error" role="alert">
                    <Database />
                    <h2>{t(locale, 'couldNotOpenYourDiary')}</h2>
                    <p>{failure}</p>
                    <button
                      className="button"
                      onClick={() => {
                        changed()
                        refreshStatus((v) => v + 1)
                      }}
                    >
                      {t(locale, 'retry')}
                    </button>
                  </div>
                ) : !record || !activeDay || !status || (inSettings && record.date !== date) ? (
                  <div className="loading" role="status">
                    {t(locale, 'openingLocalDiary')}
                  </div>
                ) : (
                  <Suspense
                    fallback={
                      <div className="loading" role="status">
                        …
                      </div>
                    }
                  >
                    {diary && (
                      <div
                        aria-busy={working || record.date !== date}
                        inert={working || record.date !== date}
                      >
                        <TodayView
                          day={activeDay}
                          date={record.date}
                          locale={locale}
                          units={units}
                          welcome={!started && !status.demo && status.entries === 0}
                          start={start}
                          demo={demo}
                          settings={() => go('settings')}
                          scale={() => setScaleOpen(true)}
                          sleeve={() => setSleeveOpen(true)}
                          water={water}
                          log={(slot, initialTab) => setSheet({ slot, initialTab })}
                          changed={changed}
                          setup={() => setWizard(true)}
                          backupDue={backupDue}
                          justSaved={message?.receipt}
                          remove={remove}
                          notice={notify}
                        />
                      </div>
                    )}
                    {page === 'settings' && (
                      <SettingsView
                        locale={locale}
                        setup={() => setWizard(true)}
                        startMethod={startMethod}
                        setStartMethod={(value) => {
                          setStartMethod(value)
                          localStorage.setItem('om.plusMethod', value)
                        }}
                        homeStreak={homeStreak}
                        setHomeStreak={(value) => {
                          setHomeStreak(value)
                          localStorage.setItem('om.homeStreak', value ? '1' : '0')
                        }}
                        setLocale={changeLanguage}
                        theme={theme}
                        setTheme={setAppearance}
                        units={units}
                        setUnits={setUnits}
                        date={date}
                        targets={activeDay.base_targets ?? activeDay.targets}
                        status={status}
                        backupDue={backupDue}
                        changed={changed}
                        notice={notify}
                        demo={demo}
                      />
                    )}
                    {page === 'trends' && (
                      <TrendsView
                        streak={streak}
                        weekCount={weekTotals.filter((day) => day.entry_count > 0).length}
                        openDay={(day) => {
                          setDate(day)
                          go('diary')
                        }}
                        date={date}
                        locale={locale}
                        units={units}
                        version={version}
                        changed={changed}
                        notice={notify}
                      />
                    )}
                    {page === 'foods' && (
                      <FoodsView
                        version={version}
                        locale={locale}
                        notice={notify}
                        date={date}
                        changed={changed}
                        edit={(editFood) => setSheet({ slot: defaultSlotForNow(), editFood })}
                        create={() => setSheet({ slot: defaultSlotForNow(), initialStep: 'food' })}
                      />
                    )}
                  </Suspense>
                )}
              </div>
            </main>
          </div>
        </div>
        <footer className="dock-tray">
          {diary && (
            <PinnedMeals
              meals={pins}
              locale={locale}
              choose={(meal) => setSheet({ slot: meal.slot, initialPin: meal })}
            />
          )}

          <div className="desktop-dock">
            <nav className="bottom-nav side-nav" data-tab={page} aria-label={t(locale, 'mainNavigation')}>
              {navLink('diary')}
              {navLink('trends')}
              {navLink('settings')}
            </nav>
            <button
              className="nav-add camera-launch"
              onClick={(e) =>
                setSheet({
                  slot: defaultSlotForNow(),
                  initialTab: plusTab,
                  showPins: preferredStart === 'pins',
                  origin: e.currentTarget,
                })
              }
              aria-label={t(locale, plusTab === 'ai' && startMethod !== 'pins' ? 'logWithPhoto' : 'logFood')}
            >
              <Plus size={27} />
            </button>
          </div>
        </footer>
        {waterShortcut && (
          <LocalDialog title={t(locale, 'water')} locale={locale} close={() => setWaterShortcut(false)}>
            <button type="button" className="button primary" onClick={() => {
              setWaterShortcut(false)
              void water(250)
            }}>
              +250 ml
            </button>
          </LocalDialog>
        )}
        {showStreak && (
          <LocalDialog title={t(locale, 'dayStreak')} locale={locale} close={() => setShowStreak(false)}>
            <div className="streak-detail">
              <Flame size={42} />
              <strong>{streak}</strong>
              <p>{t(locale, 'streakHint')}</p>
            </div>
          </LocalDialog>
        )}
        {wizard && (
          <Suspense fallback={null}>
            <PlanWizard
              locale={locale}
              units={units}
              date={date}
              close={() => setWizard(false)}
              done={() => {
                setWizard(false)
                start()
                changed()
                notify(t(locale, 'targetsSaved'))
              }}
            />
          </Suspense>
        )}
        {sleeveOpen && activeDay && (
          <LocalDialog title={t(locale, 'dailySleeve')} locale={locale} close={() => setSleeveOpen(false)}>
            <Suspense fallback={<p role="status">{t(locale, 'loading')}</p>}>
              <DailySleeve day={activeDay} date={record!.date} locale={locale} />
            </Suspense>
          </LocalDialog>
        )}
        {scaleOpen && (
          <LocalDialog title={t(locale, 'scaleTitle')} locale={locale} close={() => setScaleOpen(false)}>
            <Suspense fallback={<p role="status">{t(locale, 'loading')}</p>}>
              <PortionScale
                date={date}
                locale={locale}
                units={units}
                done={() => {
                  setScaleOpen(false)
                  start()
                  changed()
                  notify(t(locale, 'diaryUpdated'))
                }}
              />
            </Suspense>
          </LocalDialog>
        )}
        {sheet && (
          <Suspense fallback={null}>
            <QuickAddSheet
              {...sheet}
              pins={pins}
              changed={changed}
              day={record?.date === date ? record.day : undefined}
              date={date}
              locale={locale}
              units={units}
              onClose={(dirty, logged) => {
                setSheet(undefined)
                if (logged) start()
                if (dirty) changed()
              }}
              onSaved={() => {
                setSheet(undefined)
                const catalog = Boolean(sheet.editFood || sheet.initialStep)
                if (!catalog) start()
                changed()
                notify(t(locale, catalog ? 'catalogUpdated' : 'diaryUpdated'))
              }}
            />
          </Suspense>
        )}
        {message && (
          <div className="toast" role="status">
            <CircleCheck size={17} />
            <span>{message.text}</span>
            {message.receipt && (
              <button
                onClick={async () => {
                  const receipt = message.receipt!
                  lastReceipt.current = undefined
                  setMessage(undefined)
                  try {
                    await db.undoLog(receipt)
                    changed()
                    notify(t(locale, 'undone'))
                  } catch {
                    notify(t(locale, 'undoFailed'))
                  }
                }}
              >
                {t(locale, 'undo')} <ArrowRight size={13} />
              </button>
            )}
            {message.entry && (
              <button
                onClick={async () => {
                  const entry = message.entry!
                  setMessage(undefined)
                  try {
                    await db.restoreEntry(entry)
                    changed()
                  } catch (err) {
                    notify(String(err))
                  }
                }}
              >
                {t(locale, 'undo')}
                <ArrowRight size={13} />
              </button>
            )}
            <button aria-label={t(locale, 'dismissNotification')} onClick={() => setMessage(undefined)}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </FoodIconLanguage>
  )
}
