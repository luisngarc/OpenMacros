import { useRef, type KeyboardEvent } from 'react'
import { t, number } from '../i18n/strings'
import type { Locale } from '../domain/types'

export function WeightDial({
  value,
  step,
  unit,
  locale,
  onChange,
}: {
  value: number
  step: number
  unit: string
  locale: Locale
  onChange: (n: number) => void
}) {
  const drag = useRef<{ x: number; y: number; value: number } | null>(null)
  const limit = Math.max(unit === 'g' ? 2000 : 80, Math.ceil(value / (100 * step)) * 100 * step)
  function adjust(n: number) {
    onChange(Math.round(Math.min(limit, Math.max(0, n)) * 1000) / 1000)
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const increment = step * (e.shiftKey ? 10 : 1)
    const next: Record<string, number> = {
      ArrowUp: value + increment,
      ArrowRight: value + increment,
      ArrowDown: value - increment,
      ArrowLeft: value - increment,
      PageUp: value + step * 10,
      PageDown: value - step * 10,
      Home: 0,
      End: limit,
    }
    if (Object.hasOwn(next, e.key)) {
      e.preventDefault()
      adjust(next[e.key])
    }
  }
  return (
    <div className="dial-control">
      <div
        className="weight-dial"
        role="slider"
        tabIndex={0}
        aria-label={t(locale, 'weightDial')}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={value}
        aria-valuetext={number(value, locale, 2) + ' ' + unit}
        onKeyDown={keys}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, value }
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const start = drag.current
            adjust(start.value + Math.round((e.clientX - start.x + start.y - e.clientY) / 3) * step)
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <span
          className="knob-core"
          style={{ transform: 'rotate(' + (-135 + (270 * value) / limit) + 'deg)' }}
        >
          <i />
        </span>
      </div>
      <small>{t(locale, 'dialHint')}</small>
    </div>
  )
}
