import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Locale } from '../domain/types'
import { t } from '../i18n/strings'
import { foodDrawings, foodKind, iconNames } from './foodSprites'

export function FoodIconSheet() {
  return (
    <svg className="camera-filter-bank" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {Object.entries(foodDrawings).map(([kind, { paths, tone, accent }]) => (
          <symbol key={kind} id={'food-icon-' + kind} viewBox="0 0 16 16">
            <path d={paths['#']} fill="var(--food-outline, #393027)" />
            <path d={paths['o']} fill={`var(--food-shadow, color-mix(in srgb, ${tone} 65%, #393027))`} />
            <path d={paths['+']} fill={`var(--food-tone, ${tone})`} />
            <path d={paths['*']} fill={`var(--food-accent, ${accent})`} />
            <path d={paths['-']} fill="var(--food-glint, #fff1d2)" />
          </symbol>
        ))}
      </defs>
    </svg>
  )
}

export const FoodIconLanguage = createContext<Locale>('en')

type FoodIconProps = { icon?: string | null; name: string; recipe?: boolean; size?: number }

export function FoodIcon({ name, recipe, icon, size = 24 }: FoodIconProps) {
  const locale = useContext(FoodIconLanguage)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="food-icon"
      aria-hidden="true"
      focusable="false"
    >
      <use
        href={
          '#food-icon-' + (icon && Object.hasOwn(foodDrawings, icon) ? icon : foodKind(name, recipe, locale))
        }
      />
    </svg>
  )
}

export function FoodLabel({ children, ...food }: FoodIconProps & { children?: ReactNode }) {
  return (
    <span className="food-label">
      <FoodIcon {...food} />
      <span className="food-caption">{children ?? food.name}</span>
    </span>
  )
}

export function IconPicker({
  name,
  icon,
  change,
  locale,
  recipe = false,
  initiallyOpen = false,
}: {
  name: string
  icon: string | null
  change: (icon: string | null) => void
  locale: Locale
  recipe?: boolean
  initiallyOpen?: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  function select(value: string | null) {
    change(value)
    setOpen(false)
  }
  return (
    <div className="icon-picker">
      <button type="button" className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <FoodIcon name={name} icon={icon} recipe={recipe} />
        {t(locale, 'chooseIcon')}
      </button>
      {open && (
        <div role="group" aria-label={t(locale, 'iconLabel')}>
          <button type="button" className="button" aria-pressed={!icon} onClick={() => select(null)}>
            {t(locale, 'autoIcon')}
          </button>
          <div className="icon-options">
            {Object.entries(iconNames).map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={icon === key}
                title={t(locale, label)}
                aria-label={t(locale, label)}
                onClick={() => select(key)}
              >
                <FoodIcon name="" icon={key} size={24} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
