import { useEffect, useState } from 'react'
import { MealComposer } from './MealComposer'
import { db } from '../db/client'
import { t } from '../i18n/strings'
import type { Day, Locale } from '../domain/types'
export default function DinnerPreview({
  date,
  locale,
  day,
  done,
}: {
  date: string
  locale: Locale
  day: Day
  done: () => void
}) {
  const [ideas, setIdeas] = useState<
      { name: string; items: { food_id: string; grams: number; name: string }[] }[]
    >([]),
    [index, setIndex] = useState('')
  useEffect(() => {
    let active = true
    db.habitualMeals(date)
      .then((data) => {
        if (active)
          setIdeas([
            ...data.saved.filter((meal) => meal.slot === 'dinner'),
            ...data.suggestions
              .filter((meal) => meal.slot === 'dinner')
              .map((meal) => ({ name: meal.items.map((i) => i.name).join(' + '), items: meal.items })),
          ])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [date])
  return (
    <div className="om-editor">
      {ideas.length > 0 && (
        <label>
          {t(locale, 'dinnerIdea')}
          <select value={index} onChange={(e) => setIndex(e.target.value)}>
            <option value="">{t(locale, 'chooseIngredients')}</option>
            {ideas.map((idea, i) => (
              <option value={i} key={i}>
                {idea.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <MealComposer
        items={index === '' ? undefined : ideas[Number(index)]?.items}
        date={date}
        locale={locale}
        day={day}
        done={done}
        slot="dinner"
      />
    </div>
  )
}
