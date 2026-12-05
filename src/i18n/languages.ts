export const languages = {
  en: 'English',
  es: 'Español',
  ca: 'Català',
  cs: 'Čeština',
  da: 'Dansk',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  nl: 'Nederlands',
  pl: 'Polski',
  pt: 'Português',
  ro: 'Română',
  sv: 'Svenska',
  tr: 'Türkçe',
  uk: 'Українська',
  ja: '日本語',
  zh: '简体中文',
} as const

export type Locale = keyof typeof languages
export const localeCodes = Object.keys(languages) as Locale[]
export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && Object.hasOwn(languages, value)

export function resolveLocale(saved: unknown, preferred: readonly string[]): Locale {
  if (isLocale(saved)) return saved
  for (const tag of preferred) {
    try {
      const language = new Intl.Locale(tag).language
      if (isLocale(language)) return language
    } catch {
      /* Skip malformed browser preferences. */
    }
  }
  return 'en'
}
