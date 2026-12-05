import { zoomRect } from './zoomRect'
import { keepDialogFocus } from './dialogKeyboard'
import '../styles/logging.css'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from './Pixels'
import { t } from '../i18n/strings'
import type { Locale } from '../domain/types'
export function LocalDialog({
  title,
  locale,
  close,
  children,
  zoomFrom,
}: {
  title: string
  locale: Locale
  close: () => void
  children: ReactNode
  zoomFrom?: HTMLElement | null
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = zoomFrom ?? document.activeElement
    dialog.showModal()
    const stop = zoomFrom && zoomRect(dialog, zoomFrom)
    return () => {
      stop?.()
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected && !document.querySelector('dialog[open]')) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])
  return (
    <dialog
      onKeyDown={keepDialogFocus}
      ref={ref}
      className="om-sheet local-dialog"
      data-zoom={zoomFrom ? true : undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header className="om-sheet-head">
        <h2>{title}</h2>
        <button className="om-icon" onClick={close} aria-label={t(locale, 'close')}>
          <X size={19} />
        </button>
      </header>
      <div className="om-sheet-body">{children}</div>
    </dialog>
  )
}
