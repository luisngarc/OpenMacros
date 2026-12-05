import { t } from '../i18n/strings'
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Plus, Bookmark, ScanBarcode, Scale } from './Pixels'
import { defaultSlotForNow } from '../domain/nutrition'
import { db } from '../db/client'
import { slots } from '../domain/types'
import type { Day, Entry, LogReceipt, Locale, MealSlot, Units } from '../domain/types'
import { RecentMeals } from './RecentMeals'
import MacroDashboardCard from './MacroDashboardCard'
import MealSection from './MealSection'
import MealDistribution from './MealDistribution'

const HabitualMeals = lazy(() => import('./HabitualMeals'))
const DinnerPreview = lazy(() => import('./DinnerPreview'))
import { LocalDialog } from './LocalDialog'
type Props = {
  date: string
  day: Day
  units: Units
  locale: Locale
  welcome: boolean
  demo: () => void
  start: () => void
  setup: () => void
  backupDue: boolean
  water: (delta: number) => void
  sleeve: () => void
  scale: () => void
  settings: () => void
  log: (slot: MealSlot, tab?: 'scan' | 'ai') => void
  justSaved?: LogReceipt
  changed: () => void
  remove: (e: Entry) => Promise<void>
  notice: (s: string) => void
}
export default function TodayView(p: Props) {
  const [journalOpen, setJournalOpen] = useState(() => sessionStorage.getItem('om.journalOpen') === '1')
  const [dialog, setDialog] = useState<'habits' | 'dinner' | null>(null)
  const [jump, setJump] = useState<{ slot: MealSlot; serial: number }>()
  const grid = useRef<HTMLDivElement>(null)
  const lastDate = useRef(p.date)
  useLayoutEffect(() => {
    const old = lastDate.current
    lastDate.current = p.date
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    if (p.date === old || media.matches || !grid.current) return
    const offset = p.date > old ? 10 : -10
    const animation = grid.current.animate(
      [{ transform: 'translateX(' + offset + 'px)' }, { transform: 'translateX(0)' }],
      { duration: 160, easing: 'ease-out' },
    )
    const stop = () => animation.cancel()
    media.addEventListener('change', stop)
    return () => {
      stop()
      media.removeEventListener('change', stop)
    }
  }, [p.date])
  const done = () => {
    setDialog(null)
    p.start()
    p.changed()
    p.notice(t(p.locale, 'diaryUpdated'))
  }
  const [copyBusy, setCopyBusy] = useState(false)
  async function copyYesterday(slot?: MealSlot) {
    if (copyBusy) return
    setCopyBusy(true)
    try {
      const count = await db.copyYesterday(p.date, slot)
      if (count) {
        p.changed()
        p.start()
      }
      p.notice(t(p.locale, count ? 'mealCopied' : 'noneYesterday'))
    } catch (e) {
      p.notice(String(e))
    } finally {
      setCopyBusy(false)
    }
  }
  const grouped = useMemo(() => {
    const result: Record<MealSlot, Entry[]> = { breakfast: [], lunch: [], dinner: [], snacks: [] }
    for (const entry of p.day.entries) result[entry.meal_slot].push(entry)
    return result
  }, [p.day.entries])
  return (
    <>
      <div className="diary-grid" ref={grid}>
        <MacroDashboardCard
          day={p.day}
          date={p.date}
          locale={p.locale}
          units={p.units}
          onWater={p.water}
          changed={p.changed}
          notice={p.notice}
        />
        <RecentMeals
          day={p.day}
          justSaved={p.justSaved}
          key={p.date}
          locale={p.locale}
          notice={p.notice}
          changed={p.changed}
          empty={
            <div className="recent-empty mac-window">
              <div className="empty-meal">
                <span className="empty-disk" aria-hidden="true">
                  <svg viewBox="0 0 32 32" width="46" height="46" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M3 2h22l4 4v24H3z M6 4v11h16V4z M17 5h3v7h-3z M7 18v10h18V18z"
                    />
                    <path d="M10 20h3v2h-3zm9 0h3v2h-3zm-7 4h8v2h-8z" />
                  </svg>
                </span>
                <div>
                  <h3>{t(p.locale, 'recentEmpty')}</h3>
                  <button
                    className="button primary"
                    onClick={p.welcome ? p.setup : () => p.log(defaultSlotForNow(), 'ai')}
                  >
                    {t(p.locale, p.welcome ? 'setupPlan' : 'startLogging')}
                  </button>
                </div>
              </div>
              {!p.welcome && (
                <div className="welcome-actions">
                  <button disabled={copyBusy} onClick={() => void copyYesterday('breakfast')}>
                    {t(p.locale, 'repeatBreakfast')}
                  </button>
                  <button disabled={copyBusy} onClick={() => void copyYesterday()}>
                    {t(p.locale, 'repeatYesterday')}
                  </button>
                </div>
              )}
              {p.welcome && (
                <div className="welcome-actions">
                  <button onClick={p.demo}>{t(p.locale, 'exploreDemo')}</button>
                  <button onClick={p.start}>{t(p.locale, 'startEmpty')}</button>
                </div>
              )}
            </div>
          }
        />
        {p.backupDue && (
          <aside className="backup-reminder">
            {t(p.locale, 'firstBackup')} <a href="#settings">{t(p.locale, 'backupNow')}</a>
          </aside>
        )}
        <details
          className="diary-tools"
          open={journalOpen}
          onToggle={(e) => {
            const open = e.currentTarget.open
            setJournalOpen(open)
            sessionStorage.setItem('om.journalOpen', open ? '1' : '0')
          }}
        >
          <summary>{t(p.locale, 'fullDiary')}</summary>
          <div className="meals">
            <div className="meals-title">
              <h2>{t(p.locale, 'mealLog')}</h2>
              <div className="quick-tools">
                <button className="button primary diary-log" onClick={() => p.log(defaultSlotForNow())}>
                  <Plus size={16} />
                  {t(p.locale, 'logFood')}
                </button>
                <button onClick={() => p.log(defaultSlotForNow(), 'scan')}>
                  <ScanBarcode size={16} />
                  {t(p.locale, 'scan')}
                </button>
              </div>
            </div>
            {slots.map((slot) => (
              <MealSection
                key={slot}
                {...p}
                jump={jump?.slot === slot ? jump.serial : undefined}
                slot={slot}
                entries={grouped[slot]}
                onAdd={() => p.log(slot)}
              />
            ))}
            <div className="diary-shortcuts">
              <button className="button" onClick={p.sleeve}>
                {t(p.locale, 'dailySleeve')}
              </button>
              <a className="button" href="#foods">
                {t(p.locale, 'foods')}
              </a>
              <button className="button scale-launch" onClick={p.scale}>
                <Scale size={16} />
                {t(p.locale, 'useScale')}
              </button>

              <button className="button" onClick={() => setDialog('habits')}>
                <Bookmark size={15} />
                {t(p.locale, 'myHabits')}
              </button>
              <button className="button" onClick={() => setDialog('dinner')}>
                {t(p.locale, 'simulateDinner')}
                <ArrowRight size={15} />
              </button>
            </div>
            <MealDistribution
              locale={p.locale}
              entries={grouped}
              openMeal={(slot) => setJump((prev) => ({ slot, serial: (prev?.serial ?? 0) + 1 }))}
            />
          </div>
        </details>
      </div>
      {dialog && (
        <LocalDialog
          title={t(p.locale, dialog === 'habits' ? 'myHabits' : 'simulateDinner')}
          locale={p.locale}
          close={() => setDialog(null)}
        >
          <Suspense fallback={<p role="status">{t(p.locale, 'loading')}</p>}>
            {dialog === 'habits' ? (
              <HabitualMeals {...p} pinsChanged={p.changed} done={done} />
            ) : (
              <DinnerPreview {...p} done={done} />
            )}
          </Suspense>
        </LocalDialog>
      )}
    </>
  )
}
