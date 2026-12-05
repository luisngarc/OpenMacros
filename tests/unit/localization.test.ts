import { describe, expect, it } from 'vitest'
import english from '../../src/i18n/catalogs/en'
import { localeCodes, resolveLocale } from '../../src/i18n/languages'
import { loadLocale, t, type Catalog, type MessageKey } from '../../src/i18n/strings'
import { labelLanguages, ocrLanguages } from '../../src/i18n/ocrLanguages'

import { foodKind } from '../../src/components/foodSprites'

import { mealPrompt } from '../../src/services/ai/prompt'

const packs = import.meta.glob<Catalog>('../../src/i18n/catalogs/*.json', { eager: true, import: 'default' })
const placeholders = (value: string) => value.match(/\{\w+\}/g)?.sort() ?? []

describe('interface languages', () => {
  it('prefers a saved choice, then a supported browser language and finally English', () => {
    expect(resolveLocale('es', ['de-AT'])).toBe('es')
    expect(resolveLocale('xx', ['invalid_tag', 'ar', 'fr-CA'])).toBe('fr')
    expect(resolveLocale(null, ['zh-Hans-CN'])).toBe('zh')
    expect(resolveLocale('toString', [])).toBe('en')
    expect(localeCodes).toHaveLength(17)
  })

  it('recognizes localized icon labels without splitting a compound food name', async () => {
    await Promise.all([loadLocale('fr'), loadLocale('zh')])
    expect(foodKind('Pomme de terre au four', false, 'fr')).toBe('potato')
    expect(foodKind('自制酸奶', false, 'zh')).toBe('yogurt')
  })

  it('requests the selected language and Chinese script for estimates and corrections', () => {
    expect(mealPrompt('ja')).toContain('Japanese')
    expect(mealPrompt('zh', true)).toContain('Simplified Chinese')
    expect(mealPrompt('fr', true)).toContain('French')
  })

  it.each(localeCodes)('%s has every message and preserves substitution fields', async (locale) => {
    const catalog = locale === 'en' ? english : packs['../../src/i18n/catalogs/' + locale + '.json']
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(english).sort())
    for (const key of Object.keys(english) as MessageKey[]) {
      expect(catalog[key].trim(), key).not.toBe('')
      expect(placeholders(catalog[key]), key).toEqual(placeholders(english[key]))
    }
    await loadLocale(locale)
    expect(t(locale, 'foodDiary')).toBe(catalog.foodDiary)
    expect(t(locale, 'remainingStock', { g: 257 })).toContain('257')
    expect(labelLanguages(locale)).toContain(ocrLanguages[locale])
  })
})
