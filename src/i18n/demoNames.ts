import type { DemoNames } from '../domain/demoSeed'
import type { Locale } from './languages'
import { t } from './strings'

export function translatedDemoNames(locale: Locale): DemoNames {
  return {
    'Rolled oats': t(locale, 'foodRolledOats'),
    'Greek yogurt': t(locale, 'foodGreekYogurt'),
    Blueberries: t(locale, 'foodBlueberries'),
    'Grilled chicken breast': t(locale, 'foodGrilledChickenBreast'),
    'Steamed brown rice': t(locale, 'foodSteamedBrownRice'),
    'Roasted salmon': t(locale, 'foodRoastedSalmon'),
    'Baked sweet potato': t(locale, 'foodBakedSweetPotato'),
    'Baby spinach': t(locale, 'foodBabySpinach'),
    'Roasted almonds': t(locale, 'foodRoastedAlmonds'),
    'Honeycrisp apple': t(locale, 'foodHoneycrispApple'),
    'Blueberry oat bowl': t(locale, 'foodBlueberryOatBowl'),
  }
}
