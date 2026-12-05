import type { KeyboardEvent } from 'react'
export function keepDialogFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return
  const elements = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      'button,input,textarea,select,summary,a[href],[tabindex]',
    ),
  ).filter((el) => {
    if (
      el.matches(':disabled,[type=hidden]') ||
      el.closest('[hidden],[inert]') ||
      (el.tabIndex < 0 && el.tagName !== 'SUMMARY') ||
      !el.getClientRects().length
    )
      return false
    for (let p = el.parentElement; p && p !== event.currentTarget; p = p.parentElement) {
      if (p instanceof HTMLDetailsElement && !p.open && !p.querySelector(':scope > summary')?.contains(el))
        return false
    }
    return getComputedStyle(el).visibility === 'visible'
  })
  if (!elements.length) return
  const i = elements.indexOf(document.activeElement as HTMLElement)
  const next =
    i < 0
      ? event.shiftKey
        ? elements.length - 1
        : 0
      : (i + (event.shiftKey ? -1 : 1) + elements.length) % elements.length
  event.preventDefault()
  elements[next].focus()
}
