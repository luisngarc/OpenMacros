import { t } from '../i18n/strings'
import type { Locale } from './types'
export function mealError(locale: Locale, reason: unknown) {
  const message = String(reason)
  return t(
    locale,
    message.includes('pins-full')
      ? 'pinLimit'
      : message.includes('batch-capacity')
        ? 'batchShort'
        : message.includes('food-unavailable')
          ? 'foodUnavailable'
          : 'logEntryFailed',
  )
}
