import { describe, it, expect } from 'vitest'
import { parseMealText } from '../../src/domain/mealText'
import { readLabelLines } from '../../src/services/labelOcr'
describe('local food entry', () => {
  it('parses decimal quantities, grams on either side and leaves unresolved items editable', () => {
    expect(parseMealText('170,5 g de yogur + oats 40 g + manzana')).toEqual([
      { query: 'yogur', grams: 170.5 },
      { query: 'oats', grams: 40 },
      { query: 'manzana', grams: null },
    ])
  })
  it('separates dictated foods, keeps decimal grams and carries portion counts to review', () => {
    expect(parseMealText('dos huevos, una tostada con aguacate y café con leche.', true)).toEqual([
      { query: 'huevos', units: 2, grams: null },
      { query: 'tostada con aguacate', units: 1, grams: null },
      { query: 'café con leche', grams: null },
    ])
    expect(parseMealText('150,5 g de pollo and two servings of eggs', true)).toEqual([
      { query: 'pollo', grams: 150.5 },
      { query: 'eggs', portions: 2, grams: null },
    ])
  })
  it('keeps label columns separate, ignores kJ and saturated fat, and retains the source lines', () => {
    const texts = [
      'Por 100 g    Por ración (25 g)',
      'Energía 840 kJ 200 kcal 210 kJ 50 kcal',
      'Saturadas 2 g 0,5 g',
      'Grasas 12 g 3 g',
      'Proteínas 8 g 2 g',
      'Hidratos de carbono 15 g 3,75 g',
      'Fibra 5 g 1,25 g',
    ]
    const result = readLabelLines(texts.map((text) => ({ text, bbox: { x0: 0, x1: 100, y0: 0, y1: 30 } })))
    expect(result.basis).toBe('100')
    expect(result.serving).toBe('25')
    expect(result.rows.map((r) => [r.index, r.values])).toEqual([
      [0, [200, 50]],
      [3, [12, 3]],
      [1, [8, 2]],
      [2, [15, 3.75]],
      [4, [5, 1.25]],
    ])
    expect(result.rows[0].line.text).toBe(texts[1])
  })
  it('distinguishes reported zero sugars and converts salt or sodium to milligrams', () => {
    const read = (texts: string[]) =>
      readLabelLines(texts.map((text) => ({ text, bbox: { x0: 0, x1: 100, y0: 0, y1: 30 } }))).rows.map(
        ({ index, values }) => [index, values],
      )
    expect(read(['Sugars 0 g', 'Sodium 200 mg 9%'])).toEqual([
      [5, [0]],
      [6, [200]],
    ])
    expect(read(['Sal 1 g', 'Azúcares añadidos 2 g'])).toEqual([[6, [400]]])
  })
  it('reads local conjunctions, counted items and unspaced East Asian gram units', () => {
    expect(parseMealText('zwei Eier und 150 g Reis', true, 'de')).toEqual([
      { query: 'Eier', units: 2, grams: null },
      { query: 'Reis', grams: 150 },
    ])
    expect(parseMealText('deux portions de riz et 80,5 g de tofu', true, 'fr')).toEqual([
      { query: 'riz', portions: 2, grams: null },
      { query: 'tofu', grams: 80.5 },
    ])
    expect(parseMealText('鸡肉100克和米饭80克', true, 'zh')).toEqual([
      { query: '鸡肉', grams: 100 },
      { query: '米饭', grams: 80 },
    ])
  })
  it('distinguishes portion counters and item counts in Japanese and Chinese', () => {
    expect(parseMealText('两份米饭和一个鸡蛋', true, 'zh')).toEqual([
      { query: '米饭', portions: 2, grams: null },
      { query: '鸡蛋', units: 1, grams: null },
    ])
    expect(parseMealText('ご飯2人前と卵1個', true, 'ja')).toEqual([
      { query: 'ご飯', portions: 2, grams: null },
      { query: '卵', units: 1, grams: null },
    ])
  })
  it.each([
    [
      'fr',
      [
        'Pour 100 g · par portion (25 g)',
        'Énergie 840 kJ 200 kcal',
        'dont acides gras saturés 2 g',
        'Sel 1 g',
      ],
    ],
    [
      'uk',
      ['На 100 г · порція (25 г)', 'Енергетична цінність 840 кДж 200 ккал', 'Насичені жири 2 г', 'Сіль 1 г'],
    ],
    ['ja', ['100グラム · 1食 (25グラム)', '熱量200キロカロリー', '飽和脂肪酸2グラム', '食塩相当量1グラム']],
    ['zh', ['每100克 · 每份（25克）', '能量840千焦 200千卡', '饱和脂肪2克', '食盐1克']],
  ] as const)('reads basis, serving, energy and salt on a %s label', (locale, lines) => {
    const parsed = readLabelLines(
      lines.map((text) => ({ text, bbox: { x0: 0, x1: 100, y0: 0, y1: 30 } })),
      locale,
    )
    expect(parsed.basis).toBe('100')
    expect(parsed.serving).toBe('25')
    expect(parsed.rows.map(({ index, values }) => [index, values])).toEqual([
      [0, [200]],
      [6, [400]],
    ])
  })
})
