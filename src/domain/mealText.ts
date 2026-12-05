import type { Locale } from './types'

type QuantityTerms = { and: string; counts: string; servings: string; of?: string }
const terms = {
  en: { and: 'and', counts: 'one|a|an two three four five six', servings: 'servings?', of: 'of' },
  es: {
    and: 'y',
    counts: 'un|una|uno dos tres cuatro cinco seis',
    servings: 'ración|raciones|porción|porciones',
    of: 'de',
  },
  ca: { and: 'i', counts: 'un|una dos|dues tres quatre cinc sis', servings: 'racions?', of: 'de' },
  cs: { and: 'a', counts: 'jeden|jedna|jedno dva|dvě tři čtyři pět šest', servings: 'porce|porcí' },
  da: { and: 'og', counts: 'en|et to tre fire fem seks', servings: 'portion(?:er)?' },
  de: { and: 'und', counts: 'ein|eine|einen zwei drei vier fünf sechs', servings: 'portion(?:en)?' },
  fr: { and: 'et', counts: 'un|une deux trois quatre cinq six', servings: 'portions?', of: 'de' },
  it: { and: 'e', counts: 'uno|una|un due tre quattro cinque sei', servings: 'porzione|porzioni', of: 'di' },
  nl: { and: 'en', counts: 'één|een twee drie vier vijf zes', servings: 'porties?' },
  pl: {
    and: 'i',
    counts: 'jeden|jedna|jedno dwa|dwie trzy cztery pięć sześć',
    servings: 'porcja|porcje|porcji',
  },
  pt: { and: 'e', counts: 'um|uma dois|duas três quatro cinco seis', servings: 'porção|porções', of: 'de' },
  ro: { and: 'și', counts: 'un|o doi|două trei patru cinci șase', servings: 'porție|porții', of: 'de' },
  sv: { and: 'och', counts: 'en|ett två tre fyra fem sex', servings: 'portion(?:er)?' },
  tr: { and: 've', counts: 'bir iki üç dört beş altı', servings: 'porsiyon' },
  uk: {
    and: 'і|та',
    counts: 'один|одна|одне два|дві три чотири п’ять шість',
    servings: 'порція|порції|порцій',
  },
  ja: { and: 'と', counts: '一 二 三 四 五 六', servings: '人前' },
  zh: { and: '和', counts: '一 二|两 三 四 五 六', servings: '份' },
} satisfies Record<Locale, QuantityTerms>

type MealTerm = { query: string; grams: number | null; portions?: number; units?: number }
const countedTokens: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
}
function countedPhrase(term: string, locale: Locale) {
  if (locale !== 'ja' && locale !== 'zh') return
  const head = term.match(/^(\d+|[一二两兩三四五六七八九十])\s*(人前|份|個|个|枚|本|杯|块|片|根)\s*(.+)$/u)
  const tail = term.match(/^(.+?)\s*(\d+|[一二两兩三四五六七八九十])\s*(人前|份|個|个|枚|本|杯|块|片|根)$/u)
  if (!head && !tail) return
  const [, quantity, unit, query] = head ?? ['', tail![2], tail![3], tail![1]]
  const amount = countedTokens[quantity] ?? Number(quantity)
  if (amount < 1 || amount > 12) return
  return unit === '人前' || unit === '份'
    ? { query, portions: amount, grams: null }
    : { query, units: amount, grams: null }
}

function grammar(locale: Locale) {
  // Retain bilingual English/Spanish input from older diaries.
  const dicts: QuantityTerms[] = [terms[locale], terms.en, terms.es]
  const counts = new Map<string, number>()
  for (const dict of dicts)
    dict.counts.split(' ').forEach((words, i) => {
      for (const word of words.split('|')) counts.set(word, i + 1)
    })
  const conjunctions = dicts.map((d) => d.and).join('|')
  const eastAsian = locale === 'ja' || locale === 'zh'
  const split = new RegExp(
    '[,;+、，]|\\s+(?:' + conjunctions + ')\\s+' + (eastAsian ? '|' + terms[locale].and : ''),
    'iu',
  )
  const of =
    '(?:(?:' +
    dicts
      .map((d) => d.of)
      .filter(Boolean)
      .join('|') +
    ')\\s+)?'
  const servings = new RegExp('^(?:' + dicts.map((d) => d.servings).join('|') + ')\\s+' + of + '(.+)$', 'iu')
  return { counts, split, servings, of }
}

export function parseMealText(text: string, natural = false, locale: Locale = 'en'): MealTerm[] {
  const { counts, split, servings, of } = grammar(locale)
  const input = text.normalize('NFKC').replace(/(\d),(?=\d)/g, '$1.')
  const parts = natural ? input.split(split).filter((s) => s.trim()) : input.split('+')
  const gramUnit = '(?:grams?|gramos?|grammes?|grammi|gramm|gramów|克|グラム|г|g)'
  const first = new RegExp(
    '^(\\d+(?:[.,]\\d+)?)\\s*' +
      gramUnit +
      '(?:\\s+|(?=[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]))' +
      of +
      '(.+)$',
    'iu',
  )
  const last = new RegExp('^(.+?)\\s*(\\d+(?:[.,]\\d+)?)\\s*' + gramUnit + '$', 'iu')
  return parts.map((part) => {
    const term = natural
      ? part
          .trim()
          .replace(/[.!?。]+$/, '')
          .trim()
      : part.trim()
    const before = term.match(first),
      after = term.match(last)
    if (before || after)
      return { query: (before?.[2] ?? after![1]).trim(), grams: Number(before?.[1] ?? after![2]) }
    if (natural) {
      const phrase = countedPhrase(term, locale)
      if (phrase) return phrase
    }
    const counted = natural ? term.match(/^(\S+)\s+(.+)$/u) : null
    if (counted) {
      const count = counts.get(counted[1].toLocaleLowerCase(locale)) ?? Number(counted[1])
      if (Number.isInteger(count) && count > 0 && count <= 12) {
        const serving = counted[2].match(servings)
        return serving
          ? { query: serving[1], portions: count, grams: null }
          : { query: counted[2], units: count, grams: null }
      }
    }
    return { query: term, grams: null }
  })
}
