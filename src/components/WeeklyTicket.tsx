import { useEffect, useState } from 'react'
import { t, number } from '../i18n/strings'
import type { Locale, Trend } from '../domain/types'
import { LocalDialog } from './LocalDialog'

async function draw(rows: Trend[], streak: number, locale: Locale) {
  await Promise.all([
    document.fonts.load('400 40px "Silkscreen"'),
    document.fonts.load('600 28px "IBM Plex Mono"'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 820
  canvas.height = 880
  const g = canvas.getContext('2d')!
  const text = (s: string, x: number, y: number, size: number, bitmap = false, maxWidth = 700) => {
    g.font =
      (bitmap ? '400 ' : '600 ') + size + 'px "' + (bitmap ? 'Silkscreen' : 'IBM Plex Mono') + '", monospace'
    g.fillText(s, x, y, maxWidth)
  }
  g.fillStyle = '#ded8cb'
  g.fillRect(0, 0, 820, 880)
  g.fillStyle = '#fffaf0'
  g.fillRect(32, 24, 756, 832)
  g.strokeStyle = '#181818'
  g.lineWidth = 3
  g.strokeRect(32, 24, 756, 832)
  g.fillStyle = '#181818'
  g.fillRect(32, 24, 756, 74)
  g.fillStyle = '#fffaf0'
  text('MACROS OS 84', 60, 72, 37, true)
  g.fillStyle = '#181818'
  text(t(locale, 'weekTicket'), 60, 172, 46)
  text(rows[0].date + ' / ' + rows.at(-1)!.date, 60, 220, 25)
  const logged = rows.filter((r) => r.kcal > 0)
  const mean = logged.length ? logged.reduce((n, r) => n + r.kcal, 0) / logged.length : 0
  text(t(locale, 'weekAvg'), 60, 315, 26)
  text(logged.length ? number(mean, locale) + ' kcal' : '—', 60, 405, 66, true)
  const colors = ['#8c547b', '#d9a73e', '#4e74c4']
  ;(['protein', 'carbs', 'fat'] as const).forEach((key, i) => {
    const x = 150 + i * 250
    const sum = rows.reduce((n, r) => n + r[`${key}_g`], 0)
    const total = rows.reduce((n, r) => n + (r[`${key}_g_target`] ?? 0), 0)
    for (let j = 0; j < 20; j++) {
      g.beginPath()
      g.strokeStyle = j < Math.round((20 * sum) / (total || 1)) ? colors[i] : '#ded8cb'
      g.lineWidth = 12
      g.arc(x, 552, 65, ((j + 0.08) * Math.PI) / 10 - Math.PI / 2, ((j + 0.9) * Math.PI) / 10 - Math.PI / 2)
      g.stroke()
    }
    g.fillStyle = '#181818'
    g.textAlign = 'center'
    text(number(sum, locale) + 'g', x, 561, 23)
    text(t(locale, key), x, 662, 26, false, 220)
    g.textAlign = 'left'
  })
  g.setLineDash([6, 7])
  g.lineWidth = 2
  g.strokeStyle = '#8c867c'
  g.beginPath()
  g.moveTo(60, 710)
  g.lineTo(760, 710)
  g.stroke()
  text(t(locale, 'dayStreak') + ' · ' + streak, 60, 774, 30)
  text(t(locale, 'recordedDaysCount') + ' · ' + logged.length + '/7', 60, 818, 23)
  return canvas.toDataURL('image/png')
}
export function WeeklyTicket({
  rows,
  streak,
  locale,
  close,
}: {
  rows: Trend[]
  streak: number
  locale: Locale
  close: () => void
}) {
  const [url, setUrl] = useState(''),
    [error, setError] = useState('')
  useEffect(() => {
    let mounted = true
    draw(rows, streak, locale)
      .then((s) => {
        if (mounted) setUrl(s)
      })
      .catch((e) => {
        if (mounted) setError(String(e))
      })
    return () => {
      mounted = false
    }
  }, [rows, streak, locale])
  const name = 'OpenMacros-' + rows[0].date + '.png'
  async function share() {
    try {
      const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0))
      const file = new File([bytes], name, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
      else document.querySelector<HTMLAnchorElement>('.ticket-download')?.click()
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(String(e))
    }
  }
  return (
    <LocalDialog title={t(locale, 'weekTicket')} locale={locale} close={close}>
      {url && (
        <div className="weekly-ticket">
          <img src={url} alt={t(locale, 'weekTicket') + ' · ' + rows[0].date} />
          <a className="button ticket-download" download={name} href={url}>
            {t(locale, 'downloadTicket')}
          </a>
          {!!navigator.canShare && (
            <button className="button" onClick={() => void share()}>
              {t(locale, 'share')}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </LocalDialog>
  )
}
