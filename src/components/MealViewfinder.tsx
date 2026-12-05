import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, ScanBarcode, ScanLine, X } from './Pixels'
import type { Locale } from '../domain/types'
import { t } from '../i18n/strings'

type Props = {
  locale: Locale
  photo?: string
  busy: boolean
  analyzing: boolean
  cancel: () => void
  choose: () => void
  native: () => void
  remove: () => void
  onPhoto: (file: File) => void
  barcode: () => void
  label: () => void
  sample: () => void
}
export function MealViewfinder(p: Props) {
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | undefined>(undefined),
    generation = useRef(0)
  const [live, setLive] = useState(false),
    [starting, setStarting] = useState(false),
    [blocked, setBlocked] = useState(false)
  const stop = () => {
    generation.current++
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = undefined
    if (video.current) video.current.srcObject = null
  }
  const hasPhoto = Boolean(p.photo)
  const glass = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (p.analyzing)
      glass.current?.scrollIntoView({
        block: 'nearest',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }, [p.analyzing])
  useEffect(() => {
    // Opening the scan screen is the capture action. Browsers without video input use the native picker.
    setLive(false)
    setStarting(false)
    if (hasPhoto) return
    if (typeof navigator.mediaDevices?.getUserMedia === 'function') void start(false)
    else setBlocked(true)
    return stop
  }, [hasPhoto])
  async function start(userRequested = true) {
    if (userRequested && (starting || p.busy)) return
    if (!navigator.mediaDevices?.getUserMedia || (userRequested && blocked)) {
      if (userRequested) p.native()
      return
    }
    const id = ++generation.current
    let playbackTimeout: number | undefined
    setStarting(true)
    setBlocked(false)
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (id !== generation.current) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = media
      const preview = video.current!
      preview.srcObject = media
      // Some cameras grant a track but never deliver a playable frame.
      await Promise.race([
        preview.play(),
        new Promise<never>((_, reject) => {
          playbackTimeout = window.setTimeout(() => reject(new Error('camera-preview-timeout')), 6000)
        }),
      ])
      if (id === generation.current) {
        if (!preview.videoWidth || !preview.videoHeight) throw new Error('camera-preview-empty')
        setLive(true)
      }
    } catch {
      if (id === generation.current) {
        stop()
        setBlocked(true)
        setStarting(false)
      }
    } finally {
      window.clearTimeout(playbackTimeout)
      if (id === generation.current) setStarting(false)
    }
  }
  async function shoot() {
    const v = video.current
    if (!v?.videoWidth || !v.videoHeight) return
    const id = generation.current,
      canvas = document.createElement('canvas'),
      scale = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight))
    canvas.width = Math.max(1, Math.round(v.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(v.videoHeight * scale))
    canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (blob && id === generation.current) {
          stop()
          setLive(false)
          p.onPhoto(new File([blob], 'meal.jpg', { type: 'image/jpeg' }))
        }
      },
      'image/jpeg',
      0.85,
    )
  }
  return (
    <div className="scan-machine">
      <div ref={glass} className="scan-glass" data-analyzing={p.analyzing} data-focused={hasPhoto || live}>
        {p.photo ? (
          <img className="food-exposure" src={p.photo} alt={t(p.locale, 'selectedPhoto')} />
        ) : (
          <video
            className="food-exposure"
            hidden={!starting && !live}
            autoPlay
            muted
            playsInline
            ref={video}
            aria-label={t(p.locale, 'cameraPreview')}
          />
        )}
        {!live &&
          !p.photo &&
          (blocked ? (
            <button className="scan-example" onClick={p.sample} aria-label={t(p.locale, 'previewExample')}>
              <img className="food-exposure" src="/images/chicken-bowl.jpg" alt="" />
              <span>{t(p.locale, 'previewExample')}</span>
            </button>
          ) : (
            <div className="scan-idle">
              <Camera size={48} />
              <span>{t(p.locale, 'cameraStart')}</span>
            </div>
          ))}
        <div className="scan-reticle" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        {p.analyzing && (
          <>
            <span className="scan-laser" aria-hidden="true" />
            <span className="scan-status" role="status">
              {t(p.locale, 'scanningPlate')}
              <i aria-hidden="true">_</i>
            </span>
          </>
        )}
        {p.photo && (
          <button
            className="remove-photo"
            aria-label={t(p.locale, p.analyzing ? 'cancel' : 'removePhoto')}
            disabled={p.busy && !p.analyzing}
            onClick={p.analyzing ? p.cancel : p.remove}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="scan-mode">
        <button
          aria-pressed="true"
          onClick={() => {
            if (!live && !p.photo) void start()
          }}
        >
          <Camera size={16} />
          {t(p.locale, 'foodScan')}
        </button>
        <button onClick={p.barcode}>
          <ScanBarcode size={16} />
          {t(p.locale, 'barcodeMode')}
        </button>
        <button onClick={p.label}>
          <ScanLine size={16} />
          {t(p.locale, 'scanLabel')}
        </button>
      </div>
      <div className="shutter-row">
        <button type="button" className="gallery-key" onClick={p.choose} disabled={p.busy}>
          <ImagePlus size={19} />
          {t(p.locale, 'chooseImage')}
        </button>
        <button
          type="button"
          className="shutter-key"
          disabled={p.busy || starting}
          onClick={() => (live ? void shoot() : p.photo ? p.native() : void start())}
          aria-label={t(p.locale, live ? 'shutter' : 'takePhoto')}
        >
          <i />
        </button>
      </div>
      {blocked && !p.photo && <small role="status">{t(p.locale, 'cameraBlocked')}</small>}
    </div>
  )
}
