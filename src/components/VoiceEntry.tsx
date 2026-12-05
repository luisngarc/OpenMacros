import { useEffect, useRef, useState } from 'react'
import type { Locale } from '../domain/types'
import { t } from '../i18n/strings'

type Speech = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult:
    | ((event: {
        resultIndex: number
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
      }) => void)
    | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Speech
  webkitSpeechRecognition?: new () => Speech
}

export function VoiceEntry({
  locale,
  append,
  disabled,
  focusText,
}: {
  locale: Locale
  append: (s: string) => void
  disabled: boolean
  focusText: () => void
}) {
  const recognition = useRef<Speech | null>(null),
    [listening, setListening] = useState(false),
    [error, setError] = useState(false)
  const host = window as SpeechWindow,
    Engine = host.SpeechRecognition ?? host.webkitSpeechRecognition
  useEffect(
    () => () => {
      const r = recognition.current
      if (r) {
        r.onresult = null
        r.onerror = null
        r.onend = null
        r.abort()
      }
    },
    [],
  )
  useEffect(() => {
    if (disabled) recognition.current?.stop()
  }, [disabled])
  function toggle() {
    if (listening) {
      recognition.current?.stop()
      return
    }
    if (!Engine) {
      focusText()
      return
    }
    const r = new Engine()
    recognition.current = r
    r.lang = navigator.languages.find((tag) => tag.toLowerCase().split('-')[0] === locale) ?? locale
    r.continuous = false
    r.interimResults = false
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (e.results[i].isFinal) append(e.results[i][0].transcript)
    }
    r.onerror = () => {
      setError(true)
      setListening(false)
    }
    r.onend = () => setListening(false)
    try {
      setError(false)
      r.start()
      setListening(true)
    } catch {
      setError(true)
      setListening(false)
    }
  }
  return (
    <div className="voice-entry">
      <button className="button" type="button" disabled={disabled} aria-pressed={listening} onClick={toggle}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
          <path d="M6 1h4v8H6zM3 6h1v4h2v1h4v-1h2V6h1v5h-2v1H9v2h3v1H4v-1h3v-2H5v-1H3z" />
        </svg>
        {t(locale, listening ? 'stopDictation' : 'dictate')}
      </button>
      <small role="status">
        {t(locale, error ? 'voiceFailed' : Engine ? 'voicePolicy' : 'voiceFallback')}
      </small>
    </div>
  )
}
