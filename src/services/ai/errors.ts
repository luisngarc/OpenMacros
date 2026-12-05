import { t, type MessageKey } from '../../i18n/strings'
import type { Locale } from '../../domain/types'
import { EstimateError, type Failure } from './types'

const errors = {
  config: 'aiErrorConfig',
  destination: 'aiErrorDestination',
  auth: 'aiErrorAuth',
  limit: 'aiErrorLimit',
  ollama: 'aiErrorOllama',
  network: 'aiErrorNetwork',
  provider: 'aiErrorProvider',
  output: 'aiErrorOutput',
  empty: 'aiErrorEmpty',
  image: 'aiErrorImage',
  save: 'aiErrorSave',
  timeout: 'aiErrorTimeout',
} as const satisfies Record<Failure, MessageKey>
export function errorCode(error: unknown, fallback: Failure): Failure {
  return error instanceof EstimateError ? error.code : fallback
}
export function errorText(code: Failure, locale: Locale) {
  return t(locale, errors[code])
}
