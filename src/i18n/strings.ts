import type { MealSlot, Units } from '../domain/types'
import type { Locale } from './languages'
import english from './catalogs/en'
import spanish from './catalogs/es.json'

export type MessageKey = keyof typeof english
export type Catalog = Record<MessageKey, string>
type Fields<S extends string> = S extends `${string}{${infer K}}${infer Rest}` ? K | Fields<Rest> : never
type Params<K extends MessageKey> = Fields<(typeof english)[K]>

const catalogs = new Map<Locale, Catalog>([
  ['en', english],
  ['es', spanish],
])
const loaders = import.meta.glob<Catalog>(['./catalogs/*.json', '!./catalogs/es.json'], { import: 'default' })

export async function loadLocale(locale: Locale) {
  if (catalogs.has(locale)) return
  const pack = await loaders['./catalogs/' + locale + '.json']()
  catalogs.set(locale, pack)
}

export function t<K extends MessageKey>(
  locale: Locale,
  key: K,
  ...args: [Params<K>] extends [never] ? [] : [Record<Params<K>, string | number>]
): string {
  const pattern = (catalogs.get(locale) ?? english)[key]
  const params: Record<string, string | number> | undefined = args[0]
  return params ? pattern.replace(/\{(\w+)\}/g, (_, field: string) => String(params[field])) : pattern
}

export const slotName = (locale: Locale, slot: MealSlot) => t(locale, slot)
const formatters = new Map<string, Intl.NumberFormat>()
export function number(value: number, locale: Locale, digits = 0) {
  const key = locale + '/' + digits
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })
    formatters.set(key, formatter)
  }
  return formatter.format(value)
}
export function macroLine(locale: Locale, protein: number, carbs: number, fat: number, digits = 1) {
  return t(locale, 'macroLine', {
    p: number(protein, locale, digits),
    c: number(carbs, locale, digits),
    f: number(fat, locale, digits),
  })
}
export function mass(g: number, units: Units, locale: Locale) {
  return units === 'metric' ? number(g, locale, 1) + ' g' : number(g / 28.349523125, locale, 2) + ' oz'
}
export { localDate, dayOffset as shiftDay } from '../domain/nutrition'
