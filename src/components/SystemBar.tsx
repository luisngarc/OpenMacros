import { useEffect, useState } from 'react'

export function SystemBar() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      clearTimeout(timer)
      const current = new Date()
      setNow(current)
      timer = setTimeout(tick, 60000 - (current.getTime() % 60000))
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  return (
    <div className="os-bar">
      <span className="os-name">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M1 1h8l2 2v8H1z M3 2v3h5V2z M3 7v3h6V7z" />
        </svg>
        MACROS OS 84
      </span>
      <span className="os-clock">
        <i aria-hidden="true" />
        <time dateTime={hours + ':' + minutes}>
          {hours}
          <span className="clock-colon">:</span>
          {minutes}
        </time>
      </span>
    </div>
  )
}
