import { useState, type CSSProperties, type ReactNode } from 'react'

const segmentCount = 20
const radius = 27
const segmentAngle = 360 / segmentCount
// Rotate one circular arc around the same centre. The gap stays constant at every size.
const halfArc = ((segmentAngle - 3.5) * Math.PI) / 360
const x = radius * Math.sin(halfArc)
const y = 32 - radius * Math.cos(halfArc)
const arc = `M ${32 - x} ${y} A ${radius} ${radius} 0 0 1 ${32 + x} ${y}`
const rotations = Array.from({ length: segmentCount }, (_, index) => index * segmentAngle)

export function PixelRing({
  value,
  children,
  color = 'currentColor',
  sweep = '',
}: {
  value: number
  children: ReactNode
  color?: string
  sweep?: string
}) {
  const count = Math.round(Math.max(0, Math.min(1, value)) * segmentCount)
  const [initialCount] = useState(count)
  return (
    <span className="pixel-ring" aria-hidden="true" style={{ '--lit-ink': color } as CSSProperties}>
      <svg key={sweep} viewBox="0 0 64 64" fill="none" strokeLinecap="butt">
        {rotations.map((angle, index) => (
          <path
            key={angle}
            d={arc}
            strokeWidth="5.5"
            transform={`rotate(${angle + segmentAngle / 2} 32 32)`}
            data-lit={index < count || undefined}
            data-enter={index < initialCount || undefined}
            data-tip={index === initialCount - 1 || undefined}
            style={{ '--seg-index': index } as CSSProperties}
            stroke={index < count ? color : 'var(--ring-track)'}
          />
        ))}
      </svg>
      <span className="ring-core">{children}</span>
    </span>
  )
}
