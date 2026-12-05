import type { Locale } from '../domain/types'

const terms = {
  en: ['energy|calories', 'protein', 'carbohydrate|carbs', 'fat', 'fiber|fibre', 'sugar', 'sodium', 'salt'],
  es: [
    'energía|calorías',
    'proteína',
    'hidratos|carbohidrato',
    'grasa|lípido',
    'fibra',
    'azúcar|azúcares',
    'sodio',
    'sal',
  ],
  ca: ['energia', 'proteïna|proteïnes', 'hidrats|carbohidrats', 'greix', 'fibra', 'sucre', 'sodi', 'sal'],
  cs: ['energie|energetická', 'bílkovin', 'sacharid', 'tuky', 'vláknin', 'cukr', 'sodík', 'sůl'],
  da: ['energi', 'protein', 'kulhydrat', 'fedt', 'kostfibre|fiber', 'sukker', 'natrium', 'salt'],
  de: [
    'energie|brennwert',
    'eiweiß|eiweiss|protein',
    'kohlenhydrat',
    'fett',
    'ballaststoff',
    'zucker',
    'natrium',
    'salz',
  ],
  fr: ['énergie', 'protéine', 'glucide', 'lipide|matières grasses', 'fibre', 'sucre', 'sodium', 'sel'],
  it: ['energia', 'proteine', 'carboidrati', 'grassi', 'fibr', 'zuccher', 'sodio', 'sale'],
  nl: ['energie', 'eiwit', 'koolhydraat|koolhydraten', 'vet', 'vezel', 'suiker', 'natrium', 'zout'],
  pl: ['energia|energetyczna', 'białko', 'węglowodan', 'tłuszcz', 'błonnik', 'cukr', 'sód', 'sól'],
  pt: [
    'energia|energético',
    'proteína',
    'carboidrato|hidratos',
    'gordura|lípido',
    'fibra',
    'açúcar|açúcares',
    'sódio',
    'sal',
  ],
  ro: [
    'energie|energetică',
    'protein',
    'glucid|carbohidrat',
    'grăsim|lipid',
    'fibr',
    'zahar',
    'sodiu',
    'sare',
  ],
  sv: ['energi', 'protein', 'kolhydrat', 'fett', 'fiber|fibrer', 'socker', 'natrium', 'salt'],
  tr: ['enerji', 'protein', 'karbonhidrat', 'yağ', 'lif', 'şeker', 'sodyum', 'tuz'],
  uk: ['енергетич', 'білк', 'вуглевод', 'жир', 'клітковин|волокна', 'цук', 'натрі', 'сіль'],
  ja: [
    '熱量|エネルギー',
    'たんぱく質|タンパク質|蛋白質',
    '炭水化物',
    '脂質',
    '食物繊維',
    '糖類',
    'ナトリウム',
    '食塩相当量',
  ],
  zh: ['能量|热量', '蛋白质', '碳水化合物', '脂肪', '膳食纤维', '糖', '钠', '食盐|食鹽'],
} satisfies Record<Locale, string[]>

export const normalizeLabel = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
// Use the label's units before extracting numbers. Some scripts join the unit to its value.
export function normalizeLabelLine(text: string) {
  return normalizeLabel(text)
    .replace(/毫克|ミリクラム|мг/gu, 'mg')
    .replace(/千卡|キロカロリー|ккал/gu, 'kcal')
    .replace(/千焦|кдж/gu, 'kj')
    .replace(/克|クラム|(?<!\p{L})г(?!\p{L})/gu, 'g')
    .replace(/(\p{L})(?=\d)/gu, '$1 ')
}

export const servingWord =
  /(?:serving(?: size)?|porcion|racion|porcio|racio|portion|portie|porcja|porcji|porce|porcao|porsiyon|порці[яюї]|1食|一食|一份|每份)/u
const excluded =
  /satur|gesattigt|mettede|mattat|verzadigd|nasycone|nasycene|doymus|насичен|飽和|饱和|\btrans\b|added|anadid|ajoute|zugesetzt|adicionado|添加|додан/
const vocabularies = new Map<Locale, RegExp[]>()
function patterns(locale: Locale) {
  let patterns = vocabularies.get(locale)
  if (!patterns) {
    patterns = terms[locale].map(
      (term) =>
        new RegExp(
          (locale === 'ja' || locale === 'zh' ? '' : '(?:^|[^\\p{L}])') + '(?:' + normalizeLabel(term) + ')',
          'u',
        ),
    )
    vocabularies.set(locale, patterns)
  }
  return patterns
}
export function identifyNutrient(text: string, locale: Locale) {
  if (excluded.test(text)) return
  // Many packages include an English panel alongside the local language.
  for (const lang of new Set([locale, 'en', 'es'] as const)) {
    const index = patterns(lang).findIndex((p) => p.test(text))
    if (index >= 0) return { index: Math.min(index, 6), salt: index === 7 }
  }
  if (/\b(?:kcal|kj)\b/i.test(text)) return { index: 0, salt: false }
}
