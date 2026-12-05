import { useRef, type TouchEvent, type MouseEvent } from 'react'

export function useHorizontalSwipe(
  act: (direction: 'left' | 'right', target: Element) => void,
  ignore: string,
) {
  const start = useRef<{ x: number; y: number; target: Element } | null>(null)
  const syntheticClick = useRef<{ until: number; target: Element } | null>(null)
  return {
    onTouchStart(e: TouchEvent) {
      const target = e.target
      start.current = null
      if (e.touches.length !== 1 || !(target instanceof Element) || target.closest(ignore)) return
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, target }
    },
    onTouchCancel() {
      start.current = null
    },
    onTouchEnd(e: TouchEvent) {
      const from = start.current
      start.current = null
      if (!from || e.touches.length || !e.changedTouches.length) return
      const dx = e.changedTouches[0].clientX - from.x,
        dy = e.changedTouches[0].clientY - from.y
      if (Math.abs(dx) < 64 || Math.abs(dy) > 36 || Math.abs(dx) < 2 * Math.abs(dy)) return
      syntheticClick.current = {
        until: performance.now() + 400,
        target: from.target.closest('button,a') ?? from.target,
      }
      act(dx > 0 ? 'right' : 'left', from.target)
    },
    onClickCapture(e: MouseEvent) {
      const pending = syntheticClick.current
      if (
        e.detail &&
        pending &&
        performance.now() < pending.until &&
        e.target instanceof Element &&
        pending.target.contains(e.target)
      ) {
        e.preventDefault()
        e.stopPropagation()
        syntheticClick.current = null
      }
    },
  }
}
