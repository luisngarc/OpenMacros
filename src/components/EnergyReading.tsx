import { number } from '../i18n/strings'
import type { Locale } from '../domain/types'

export default function EnergyReading({
  remaining,
  locale,
  macro = false,
}: {
  remaining: number
  locale: Locale
  macro?: boolean
}) {
  const format = (n: number) => (n < 0 ? '+' : '') + number(Math.abs(n), locale)
  return (
    <strong className={macro ? 'macro-reading' : 'calorie-reading'} data-length={format(remaining).length}>
      <span className="sr-only" data-testid={macro ? undefined : 'remaining'}>
        {format(remaining)}
      </span>
      <span aria-hidden="true">{format(remaining)}</span>
      {macro && <small>g</small>}
    </strong>
  )
}
