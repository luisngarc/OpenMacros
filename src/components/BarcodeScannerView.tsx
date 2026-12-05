import { t } from '../i18n/strings'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera, CameraOff, Flashlight, ScanBarcode } from './Pixels'
import type { Food, Locale } from '../domain/types'
import { db } from '../db/client'
import { OffError, resolveBarcode, validBarcode } from '../services/openFoodFacts'
import { startScanner } from '../services/barcodeScanner'

interface Props {
  locale: Locale
  onFound: (food: Food, cached: boolean) => void
  onCreate: (code: string, readLabel?: boolean) => void
}
const errors = {
  invalid: 'barcodeInvalid',
  missing: 'barcodeMissing',
  offline: 'barcodeOffline',
  label: 'barcodeLabel',
  limit: 'barcodeLimit',
  network: 'barcodeNetwork',
} as const
export default function BarcodeScannerView({ locale, onFound, onCreate }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const lookup = useRef<AbortController | null>(null)
  const [camera, setCamera] = useState(true)
  const [cameraError, setCameraError] = useState(false)
  const [code, setCode] = useState('')
  const [lastCode, setLastCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<OffError['kind'] | null>(null)
  const [torch, setTorch] = useState(false)
  const [controls, setControls] = useState<Awaited<ReturnType<typeof startScanner>> | null>(null)
  async function find(value: string) {
    lookup.current?.abort()
    const signal = new AbortController()
    lookup.current = signal
    const digits = value.trim()
    setCode(digits)
    setLastCode(digits)
    setError(null)
    if (!validBarcode(digits)) {
      setError('invalid')
      setBusy(false)
      return
    }
    setCamera(false)
    setBusy(true)
    try {
      const result = await resolveBarcode(digits, locale, db, signal.signal, navigator.onLine)
      if (!signal.signal.aborted) onFound(result.food, result.cached)
    } catch (reason) {
      if (!signal.signal.aborted) setError(reason instanceof OffError ? reason.kind : 'network')
    } finally {
      if (!signal.signal.aborted) setBusy(false)
    }
  }
  const found = useRef(find)
  useEffect(() => {
    found.current = find
  })
  useEffect(
    () => () => {
      lookup.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (!camera || !video.current) return
    const controller = new AbortController()
    setCameraError(false)
    setControls(null)
    setTorch(false)
    void startScanner(video.current, controller.signal, (value) => void found.current(value))
      .then((result) => {
        if (!controller.signal.aborted) setControls(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCameraError(true)
          setCamera(false)
        }
      })
    return () => controller.abort()
  }, [camera])
  function submit(e: FormEvent) {
    e.preventDefault()
    void find(code)
  }
  async function toggleTorch() {
    if (!controls?.setTorch) return
    try {
      await controls.setTorch(!torch)
      setTorch(!torch)
    } catch {
      setControls({ ...controls, setTorch: undefined })
    }
  }
  return (
    <section className="om-scanner">
      <div className={'om-viewfinder' + (camera ? ' is-live' : '')}>
        {camera ? (
          <>
            <video ref={video} muted playsInline autoPlay aria-label={t(locale, 'cameraPreview')} />
            <div className="om-scan-frame" aria-hidden="true" />
            <button
              type="button"
              className="om-camera-toggle"
              aria-label={t(locale, 'stopCamera')}
              onClick={() => setCamera(false)}
            >
              <CameraOff size={17} />
            </button>
            {controls?.setTorch && (
              <button
                className="om-torch"
                aria-pressed={torch}
                aria-label={t(locale, 'flashlight')}
                onClick={() => void toggleTorch()}
              >
                <Flashlight size={17} />
              </button>
            )}
          </>
        ) : (
          <>
            <ScanBarcode size={34} strokeWidth={1.4} />
            <button type="button" onClick={() => setCamera(true)}>
              <Camera size={16} />
              {t(locale, 'startCamera')}
            </button>
          </>
        )}
      </div>
      {cameraError && (
        <p className="om-hint" role="status">
          {t(locale, 'cameraUnavailable')}
        </p>
      )}
      <form className="om-inline-action" onSubmit={submit}>
        <label>
          {t(locale, 'barcodeNumber')}
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="3017620422003"
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setError(null)
            }}
            required
          />
        </label>
        <button className="button primary" disabled={busy}>
          {busy ? t(locale, 'lookingUp') : t(locale, 'lookUp')}
        </button>
      </form>
      {error && (
        <div className="om-notice" role="status">
          <p>{t(locale, errors[error])}</p>
          {error !== 'invalid' && (
            <>
              <button type="button" className="button" onClick={() => onCreate(lastCode)}>
                {t(locale, 'createFood')}
              </button>
              <button type="button" className="button" onClick={() => onCreate(lastCode, true)}>
                {t(locale, 'readLabel')}
              </button>
              {(error === 'label' || error === 'missing') && (
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href={'https://world.openfoodfacts.org/product/' + lastCode}
                >
                  {t(locale, 'contributeToOpenFoodFacts')}
                </a>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
