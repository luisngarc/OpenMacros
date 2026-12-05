import { useEffect, useState } from 'react'
import { Download } from './Pixels'
import type { Day, Locale } from '../domain/types'
import { slots } from '../domain/types'
import { sumNutrition } from '../domain/nutrition'
import { number, slotName, t } from '../i18n/strings'

type Props = { day: Day; date: string; locale: Locale }
type Side = 'A' | 'B'
const nutrients = ['protein', 'carbs', 'fat', 'fiber'] as const
const print = { ink: '#181818', paper: '#ffffff' }

async function printSleeve({ day, date, locale }: Props, side: Side) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1000
  const ink = canvas.getContext('2d')
  if (!ink) throw new Error('canvas')
  const art = new Image()
  art.src = '/icons/mark.svg'
  await Promise.all([
    art.decode(),
    document.fonts.load('400 80px "Silkscreen"'),
    document.fonts.load('700 58px "IBM Plex Mono"'),
    document.fonts.load('500 24px "IBM Plex Mono"'),
  ])
  const label = (text: string, x: number, y: number, font: string, color: string, maxWidth?: number) => {
    ink.font = font
    ink.fillStyle = color
    ink.fillText(text, x, y, maxWidth)
  }
  const totals = sumNutrition(day.entries)
  const mono = '500 24px "IBM Plex Mono", monospace'
  const display = '700 58px "IBM Plex Mono", monospace'
  const when = new Date(date + 'T12:00:00').toLocaleDateString(locale, { dateStyle: 'long' })
  const title = t(locale, side === 'A' ? 'dailyEnergy' : 'mealLog')
  ink.fillStyle = print.ink
  ink.fillRect(0, 0, 1000, 1000)
  ink.fillStyle = '#ece8df'
  ink.fillRect(12, 12, 976, 976)
  ink.fillStyle = '#b8b2a6'
  for (let y = 33; y < 65; y += 7) ink.fillRect(28, y, 944, 2)
  ink.imageSmoothingEnabled = false
  ink.drawImage(
    art,
    side === 'A' ? 348 : 765,
    side === 'A' ? 168 : 69,
    side === 'A' ? 300 : 150,
    side === 'A' ? 300 : 150,
  )
  ink.fillStyle = print.paper
  ink.fillRect(25, side === 'A' ? 637 : 270, 950, side === 'A' ? 338 : 705)
  ink.strokeStyle = print.ink
  ink.lineWidth = 3
  ink.strokeRect(16, 16, 968, 968)
  label('MACROS', 56, 125, '400 80px "Silkscreen", monospace', print.ink)
  if (side === 'A') {
    label(title.toLocaleUpperCase(locale), 59, 704, mono, print.ink)
    label(number(totals.kcal, locale) + ' kcal', 55, 792, display, print.ink)
    for (const [i, key] of nutrients.entries()) {
      const x = 59 + 224 * i
      label(t(locale, key), x, 856, mono, print.ink, 212)
      label(number(totals[`${key}_g`], locale, 1) + ' g', x, 900, '500 32px "IBM Plex Mono"', print.ink)
    }
  } else {
    label(title, 55, 371, display, print.ink)
    for (const [i, slot] of slots.entries()) {
      const energy = sumNutrition(day.entries.filter((entry) => entry.meal_slot === slot)).kcal
      const y = 474 + 112 * i
      label(slotName(locale, slot), 60, y, '500 38px "IBM Plex Mono"', print.ink)
      ink.textAlign = 'right'
      label(number(energy, locale) + ' kcal', 936, y, '500 34px "IBM Plex Mono"', print.ink)
      ink.textAlign = 'left'
      ink.fillStyle = '#141414'
      ink.fillRect(60, y + 22, 878, 2)
    }
  }
  label(when, 58, 951, mono, print.ink)
  ink.textAlign = 'right'
  label(side, 938, 951, mono, print.ink)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'),
  )
}

function SleeveFace({ day, date, locale, side }: Props & { side: Side }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    let resource = ''
    setUrl('')
    setFailed(false)
    printSleeve({ day, date, locale }, side)
      .then((blob) => {
        if (!active) return
        resource = URL.createObjectURL(blob)
        setUrl(resource)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      if (resource) URL.revokeObjectURL(resource)
    }
  }, [day, date, locale, side, attempt])
  if (failed)
    return (
      <div role="alert">
        {t(locale, 'sleeveUnavailable')}{' '}
        <button className="button" onClick={() => setAttempt(attempt + 1)}>
          {t(locale, 'retry')}
        </button>
      </div>
    )
  if (!url)
    return (
      <div className="sleeve-placeholder" role="status">
        {t(locale, 'loading')}
      </div>
    )
  const totals = sumNutrition(day.entries)
  const info =
    side === 'A'
      ? [
          number(totals.kcal, locale) + ' kcal',
          ...nutrients.map((key) => t(locale, key) + ' ' + number(totals[`${key}_g`], locale, 1) + ' g'),
        ]
      : slots.map(
          (slot) =>
            slotName(locale, slot) +
            ' ' +
            number(sumNutrition(day.entries.filter((entry) => entry.meal_slot === slot)).kcal, locale) +
            ' kcal',
        )
  return (
    <>
      <img className="sleeve-print" src={url} alt={[date, ...info].join(' · ')} width="1000" height="1000" />
      <a className="button primary sleeve-download" href={url} download={`OpenMacros-${date}-${side}.png`}>
        <Download size={17} />
        {t(locale, 'saveSleeve')}
      </a>
    </>
  )
}

export default function DailySleeve(props: Props) {
  const [side, setSide] = useState<Side>('A')
  return (
    <div className="record-press">
      <div className="range-switch" role="group" aria-label={t(props.locale, 'dailySleeve')}>
        {(['A', 'B'] as const).map((value) => (
          <button key={value} aria-pressed={side === value} onClick={() => setSide(value)}>
            {t(props.locale, value === 'A' ? 'sleeveFront' : 'sleeveBack')}
          </button>
        ))}
      </div>
      <SleeveFace key={side} {...props} side={side} />
    </div>
  )
}
