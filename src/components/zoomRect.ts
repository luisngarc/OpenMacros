// The outline occupies its own top-layer slot, so a mobile sheet cannot clip it.
export function zoomRect(dialog: HTMLDialogElement, opener: Element | null) {
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  if (media.matches || !opener || !dialog.animate) return
  const source = opener.getBoundingClientRect()
  const dest = dialog.getBoundingClientRect()
  if (!source.width || !dest.width) return
  const outline = document.createElement('div')
  outline.className = 'zoom-rect'
  outline.popover = 'manual'
  outline.setAttribute('aria-hidden', 'true')
  dialog.append(outline)
  outline.showPopover?.()
  const box = (r: DOMRect) => ({
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
  })
  const frame = outline.animate([box(source), box(dest)], {
    duration: 144,
    easing: 'steps(4, end)',
    fill: 'both',
  })
  const reveal = dialog.animate([{ opacity: 0 }, { opacity: 1 }], {
    delay: 144,
    duration: 160,
    fill: 'backwards',
    easing: 'ease-out',
  })
  frame.onfinish = () => outline.remove()
  const stop = () => {
    frame.cancel()
    reveal.cancel()
    outline.remove()
    media.removeEventListener('change', stop)
  }
  media.addEventListener('change', stop)
  reveal.onfinish = () => media.removeEventListener('change', stop)
  return stop
}
