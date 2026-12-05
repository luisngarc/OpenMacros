import { describe, expect, it } from 'vitest'
import { localDate, mass, shiftDay } from '../../src/i18n/strings'
describe('diary display', () => {
  it('uses the local calendar day across month boundaries', () => {
    expect(localDate(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01')
    expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29')
  })
  it('formats the same weight in metric and imperial units', () => {
    expect(mass(28.349523125, 'imperial', 'en')).toBe('1 oz')
    expect(mass(28.349523125, 'metric', 'es')).toBe('28,3 g')
  })
})
