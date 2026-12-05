import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Database, Download, ShieldCheck, SlidersHorizontal, Upload } from './Pixels'
import { retroSoundEnabled, setRetroSound, playRetroSound } from '../domain/retroSound'
import { SyncPanel } from './SyncPanel'
import { db } from '../db/client'
import { maxBackupBytes } from '../domain/backupLimits'
import { incomingPhotoCache } from '../services/incomingPhoto'
import { macrosFromPercent, proportionalTargets, tdee } from '../domain/nutrition'
import type { Locale, Targets, Units } from '../domain/types'
import { t, number } from '../i18n/strings'
const AiSettings = lazy(() => import('./AiSettings'))
import { languages, localeCodes } from '../i18n/languages'
import type { StartMethod } from './PinnedMeals'
export type Theme = 'light' | 'dark' | 'system' | 'phosphor' | 'coral'
export type DbStatus = {
  backend: string
  demo: boolean
  entries: number
  bytes: number
  firstPersonalDate?: string | null
}
interface Props {
  startMethod: StartMethod
  setStartMethod: (m: StartMethod) => void
  homeStreak: boolean
  setHomeStreak: (enabled: boolean) => void
  locale: Locale
  setup: () => void
  setLocale: (l: Locale) => void
  units: Units
  setUnits: (u: Units) => void
  theme: Theme
  setTheme: (t: Theme) => void
  date: string
  targets: Targets
  status: DbStatus
  backupDue: boolean
  changed: () => void
  notice: (msg: string) => void
  demo: () => void
}
function download(body: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
function Goals({
  locale,
  date,
  targets,
  units,
  changed,
  notice,
}: Pick<Props, 'locale' | 'date' | 'targets' | 'units' | 'changed' | 'notice'>) {
  const [values, setValues] = useState({ ...targets }),
    [perc, setPerc] = useState(false)
  const [sex, setSex] = useState<'male' | 'female'>('female'),
    [years, setYears] = useState(''),
    [bodyMass, setBodyMass] = useState(''),
    [height, setHeight] = useState(''),
    [factor, setFactor] = useState('1.2'),
    [estimate, setEstimate] = useState<number>()
  const [shares, setShares] = useState([30, 40, 30])
  const imperial = units === 'imperial'
  const massScale = imperial ? 2.20462262 : 1
  const heightScale = imperial ? 1 / 2.54 : 1
  const previousUnits = useRef(units)
  useEffect(() => {
    if (previousUnits.current === units) return
    const convert = (value: string, factor: number) =>
      value ? String(Number((Number(value) * factor).toFixed(4))) : ''
    setBodyMass((value) => convert(value, imperial ? 2.20462262 : 1 / 2.20462262))
    setHeight((value) => convert(value, imperial ? 1 / 2.54 : 2.54))
    previousUnits.current = units
  }, [units, imperial])
  const keys = ['protein_g_target', 'carbs_g_target', 'fat_g_target'] as const
  function changeMode(next: boolean) {
    if (next === perc) return
    if (next) {
      const energies = [values.protein_g_target * 4, values.carbs_g_target * 4, values.fat_g_target * 9],
        sum = energies.reduce((a, b) => a + b, 0)
      if (sum) {
        const a = Math.round((energies[0] / sum) * 100),
          b = Math.round((energies[1] / sum) * 100)
        setShares([a, b, 100 - a - b])
      }
    } else {
      try {
        const m = macrosFromPercent(values.kcal_target, shares[0], shares[1], shares[2])
        setValues({
          ...values,
          protein_g_target: m.protein_g,
          carbs_g_target: m.carbs_g,
          fat_g_target: m.fat_g,
        })
      } catch {
        notice(t(locale, 'macroPercentagesMustTotal100'))
        return
      }
    }
    setPerc(next)
  }
  const input = (key: keyof Targets, label: string) => (
    <label key={key}>
      {label}
      <input
        required
        type="number"
        step={key === 'water_ml_target' ? 1 : 'any'}
        min={['kcal_target', 'water_ml_target'].includes(key) ? 1 : 0}
        value={values[key]}
        onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })}
      />
    </label>
  )
  return (
    <section
      tabIndex={-1}
      aria-labelledby="heading-dailyTargets"
      id="panel-dailyTargets"
      className="panel settings-card"
    >
      <h2 id="heading-dailyTargets">
        <SlidersHorizontal size={19} />
        {t(locale, 'dailyTargets')}
      </h2>
      <p className="small muted">
        {t(locale, 'effectiveFrom')} {date}.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            const next = { ...values }
            if (perc) {
              const m = macrosFromPercent(values.kcal_target, shares[0], shares[1], shares[2])
              Object.assign(next, {
                protein_g_target: m.protein_g,
                carbs_g_target: m.carbs_g,
                fat_g_target: m.fat_g,
              })
            }
            await db.targets(date, next)
            changed()
            notice(t(locale, 'targetsSaved'))
          } catch {
            notice(t(locale, 'invalidTargets'))
          }
        }}
      >
        <div className="form-grid">
          {input('kcal_target', t(locale, 'energyKcal'))}
          <label>
            {t(locale, 'macroUnits')}
            <select value={perc ? '%' : 'g'} onChange={(e) => changeMode(e.target.value === '%')}>
              <option>g</option>
              <option>%</option>
            </select>
          </label>
          {keys.map((k, i) => {
            const label = [t(locale, 'protein'), t(locale, 'carbs'), t(locale, 'fat')][i]
            return perc ? (
              <label key={k}>
                {label} (%)
                <input
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="any"
                  value={shares[i]}
                  onChange={(e) => setShares(shares.map((v, j) => (j === i ? Number(e.target.value) : v)))}
                />
              </label>
            ) : (
              input(k, label + ' (g)')
            )
          })}
          {input('fiber_g_target', t(locale, 'fiberG'))}
          {input('water_ml_target', t(locale, 'waterMl'))}
        </div>
        <button className="button primary">{t(locale, 'saveTargets')}</button>
      </form>
      <details className="calculator">
        <summary>{t(locale, 'estimateEnergyNeedsTDEE')}</summary>
        <p className="small muted">Mifflin–St Jeor</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setEstimate(
              Math.round(
                tdee(
                  sex,
                  Number(bodyMass) / massScale,
                  Number(height) / heightScale,
                  Number(years),
                  Number(factor),
                ),
              ),
            )
          }}
        >
          <div className="form-grid">
            <label>
              {t(locale, 'sexUsedInFormula')}
              <select value={sex} onChange={(e) => setSex(e.target.value as typeof sex)}>
                <option value="female">{t(locale, 'female')}</option>
                <option value="male">{t(locale, 'male')}</option>
              </select>
            </label>
            {(
              [
                [t(locale, 'ageYears'), years, setYears, 18, 120],
                [
                  t(locale, 'weight') + (imperial ? ' (lb)' : ' (kg)'),
                  bodyMass,
                  setBodyMass,
                  20 * massScale,
                  500 * massScale,
                ],
                [
                  t(locale, 'height') + (imperial ? ' (in)' : ' (cm)'),
                  height,
                  setHeight,
                  80 * heightScale,
                  260 * heightScale,
                ],
              ] as const
            ).map(([label, value, set, min, max]) => (
              <label key={label}>
                {label}
                <input
                  required
                  type="number"
                  min={min}
                  max={max}
                  step="any"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            ))}
            <label>
              {t(locale, 'activity')}
              <select value={factor} onChange={(e) => setFactor(e.target.value)}>
                {[1.2, 1.375, 1.55, 1.725, 1.9].map((n, i) => (
                  <option key={n} value={n}>
                    {t(
                      locale,
                      (['sedentary', 'lightActivity', 'moderate', 'veryActive', 'extraActive'] as const)[i],
                    )}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="button">{t(locale, 'calculate')}</button>
        </form>
        {estimate !== undefined && (
          <p>
            <b>{number(estimate, locale)} kcal</b>{' '}
            <button
              className="button"
              onClick={() =>
                setValues(perc ? { ...values, kcal_target: estimate } : proportionalTargets(values, estimate))
              }
            >
              {t(locale, 'useInTargets')}
            </button>
          </p>
        )}
      </details>
    </section>
  )
}
const sections = [
  'appearanceLanguage',
  'dailyTargets',
  'dataBackups',
  'aiMealLogging',
  'privacyNetwork',
] as const
function jumpToSection(id: string) {
  const panel = document.getElementById(id)
  panel?.focus({ preventScroll: true })
  panel?.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
export default function SettingsView(p: Props) {
  const [sounds, setSounds] = useState(retroSoundEnabled)
  const { locale, status, notice } = p
  const [pending, setPending] = useState<{ json: string; foods: number; entries: number }>(),
    [clear, setClear] = useState(false),
    [busy, setBusy] = useState(false)
  async function action(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      notice(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  async function save(format: 'csv' | 'json' | 'sqlite') {
    if (format === 'sqlite') {
      const bytes = await db.exportSqlite()
      download(new Uint8Array(bytes).buffer, 'openmacros.sqlite', 'application/vnd.sqlite3')
    } else {
      const data = format === 'csv' ? await db.exportCsv() : await db.exportJson()
      download(data, 'openmacros.' + format, format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json')
    }
    if (format !== 'csv') {
      localStorage.setItem('om.lastBackup', String(Date.now()))
      p.changed()
    }
  }
  return (
    <div className="service-layout">
      <nav className="service-menu" aria-label={t(locale, 'settingsSections')}>
        {sections.map((key) => (
          <button key={key} onClick={() => jumpToSection('panel-' + key)}>
            {t(locale, key)}
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </nav>
      <div className="settings-layout">
        <a href="#foods" className="button library-link">
          {t(locale, 'foods')}
        </a>
        <section
          tabIndex={-1}
          aria-labelledby="heading-appearanceLanguage"
          id="panel-appearanceLanguage"
          className="panel settings-card"
        >
          <h2 id="heading-appearanceLanguage">{t(locale, 'appearanceLanguage')}</h2>
          <div className="form-grid">
            <label>
              {t(locale, 'language')}
              <select value={locale} onChange={(e) => p.setLocale(e.target.value as Locale)}>
                {localeCodes.map((code) => (
                  <option key={code} value={code} lang={code}>
                    {languages[code]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t(locale, 'theme')}
              <select value={p.theme} onChange={(e) => p.setTheme(e.target.value as Theme)}>
                <option value="light">{t(locale, 'light')}</option>
                <option value="dark">{t(locale, 'dark')}</option>
                <option value="phosphor">Phosphor 84</option>
                <option value="coral">Coral Editorial</option>
                <option value="system">{t(locale, 'system')}</option>
              </select>
            </label>
            <label>
              {t(locale, 'units')}
              <select value={p.units} onChange={(e) => p.setUnits(e.target.value as Units)}>
                <option value="metric">g / kg</option>
                <option value="imperial">oz / lb</option>
              </select>
            </label>
            <label>
              {t(locale, 'choosePlus')}
              <select value={p.startMethod} onChange={(e) => p.setStartMethod(e.target.value as StartMethod)}>
                {(
                  [
                    ['last', 'lastMethod'],
                    ['pins', 'pinnedMeals'],
                    ['ai', 'aiMeal'],
                    ['search', 'search'],
                    ['scan', 'barcode'],
                    ['recipes', 'recipes'],
                  ] as const
                ).map(([v, k]) => (
                  <option key={v} value={v}>
                    {t(locale, k)}
                  </option>
                ))}
              </select>
            </label>
            <label className="sound-setting">
              <input
                type="checkbox"
                role="switch"
                checked={p.homeStreak}
                onChange={(e) => p.setHomeStreak(e.target.checked)}
              />
              {t(locale, 'showHomeStreak')}
            </label>
            <label className="sound-setting">
              <input
                type="checkbox"
                role="switch"
                checked={sounds}
                onChange={(e) => {
                  const enabled = e.currentTarget.checked
                  setRetroSound(enabled)
                  setSounds(enabled)
                  if (enabled) playRetroSound('key')
                }}
              />
              {t(locale, 'retroSound')}
            </label>
          </div>
        </section>
        <button className="button" onClick={p.setup}>
          {t(locale, 'setupPlan')}
        </button>
        <Goals key={p.date + JSON.stringify(p.targets)} {...p} />
        <section
          tabIndex={-1}
          aria-labelledby="heading-dataBackups"
          id="panel-dataBackups"
          className="panel settings-card"
        >
          <h2 id="heading-dataBackups">
            <Database size={19} />
            {t(locale, 'dataBackups')}
          </h2>
          <p>
            {status.backend} · {number(status.entries, locale)} {t(locale, 'entries')} ·{' '}
            {number(status.bytes / 1024, locale)} KiB
          </p>
          {p.backupDue && <p className="backup-reminder">{t(locale, 'firstBackup')}</p>}
          <SyncPanel locale={locale} changed={p.changed} />
          <div className="button-row">
            {(['csv', 'json', 'sqlite'] as const).map((f) => (
              <button key={f} className="button" disabled={busy} onClick={() => action(() => save(f))}>
                <Download size={15} />
                {t(locale, 'export')} {f === 'sqlite' ? '.sqlite' : f.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="button file-choice">
            <Upload size={15} />
            {t(locale, 'importJSONBackup')}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              aria-label={t(locale, 'importJSONBackup')}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file)
                  void action(async () => {
                    setPending(undefined)
                    if (file.size > maxBackupBytes) throw Error('OpenMacros JSON backups support up to 64 MiB.')
                    const json = await file.text()
                    setPending({ json, ...(await db.previewImport(json)) })
                  })
              }}
            />
          </label>
          {pending && (
            <div className="confirm-box">
              <p>
                {t(locale, 'restoreSummary', {
                  foods: number(pending.foods, locale),
                  entries: number(pending.entries, locale),
                })}
              </p>
              <div className="button-row">
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      await db.importJson(pending.json)
                      setPending(undefined)
                      p.changed()
                      notice(t(locale, 'backupRestored'))
                    })
                  }
                >
                  {t(locale, 'restoreBackup')}
                </button>
                <button className="button" onClick={() => setPending(undefined)}>
                  {t(locale, 'cancel')}
                </button>
              </div>
            </div>
          )}
          <div className="settings-separator button-row">
            <button className="button" disabled={busy} onClick={p.demo}>
              {status.demo ? t(locale, 'removeDemoData') : t(locale, 'loadDemoData')}
            </button>
            <button className="button danger" onClick={() => setClear(true)}>
              {t(locale, 'clearDiary')}
            </button>
          </div>
          {clear && (
            <div className="confirm-box">
              <p>{t(locale, 'confirmClearDiary')}</p>
              <div className="button-row">
                <button
                  className="button danger"
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      await db.clear()
                      await globalThis.caches?.delete(incomingPhotoCache)
                      setClear(false)
                      p.changed()
                      notice(t(locale, 'diaryCleared'))
                    })
                  }
                >
                  {t(locale, 'yesClearDiary')}
                </button>
                <button className="button" onClick={() => setClear(false)}>
                  {t(locale, 'cancel')}
                </button>
              </div>
            </div>
          )}
        </section>
        <section
          tabIndex={-1}
          aria-labelledby="heading-aiMealLogging"
          id="panel-aiMealLogging"
          className="panel settings-card"
        >
          <Suspense fallback={<p>…</p>}>
            <AiSettings locale={locale} />
          </Suspense>
        </section>
        <section
          tabIndex={-1}
          aria-labelledby="heading-privacyNetwork"
          id="panel-privacyNetwork"
          className="panel settings-card"
        >
          <h2 id="heading-privacyNetwork">
            <ShieldCheck size={19} />
            {t(locale, 'privacyNetwork')}
          </h2>
          <p>{t(locale, 'diaryPrivacy')}</p>
          <a href="https://world.openfoodfacts.org/data" target="_blank" rel="noreferrer">
            Open Food Facts · ODbL
          </a>
        </section>
      </div>
    </div>
  )
}
