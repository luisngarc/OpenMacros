import type { db } from '../db/client'
import type { Locale } from '../domain/types'
import { t, number } from '../i18n/strings'
import { FoodIcon } from './FoodIcon'
export type PinnedMeal = Awaited<ReturnType<typeof db.pinnedMeals>>[number]
export type StartMethod = 'ai' | 'search' | 'scan' | 'recipes' | 'last' | 'pins'
export function PinnedMeals({
  meals,
  locale,
  choose,
}: {
  meals: PinnedMeal[]
  locale: Locale
  choose: (meal: PinnedMeal) => void
}) {
  if (!meals.length) return null
  return (
    <div className="pinned-meals" role="group" aria-label={t(locale, 'pinnedMeals')}>
      {[...meals].reverse().map((meal) => (
        <button
          key={meal.id}
          type="button"
          title={meal.name}
          onClick={() => choose(meal)}
          style={{ gridColumn: 4 - meal.pin }}
        >
          <FoodIcon name={meal.first_name} icon={meal.icon} recipe={meal.source === 'recipe'} size={24} />
          <span>
            <strong>{meal.name}</strong>
            <small>{number(meal.grams, locale, 1)} g</small>
          </span>
        </button>
      ))}
    </div>
  )
}
