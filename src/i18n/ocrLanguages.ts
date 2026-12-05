import type { Locale } from './languages'

export const ocrLanguages = {
  en: 'eng',
  es: 'spa',
  ca: 'cat',
  cs: 'ces',
  da: 'dan',
  de: 'deu',
  fr: 'fra',
  it: 'ita',
  nl: 'nld',
  pl: 'pol',
  pt: 'por',
  ro: 'ron',
  sv: 'swe',
  tr: 'tur',
  uk: 'ukr',
  ja: 'jpn',
  zh: 'chi_sim',
} as const satisfies Record<Locale, string>

export function labelLanguages(locale: Locale): string[] {
  return locale === 'en' || locale === 'es' ? ['eng', 'spa'] : [ocrLanguages[locale], 'eng']
}
