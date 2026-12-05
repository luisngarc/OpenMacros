import { validBarcode } from './openFoodFacts'

interface Detector {
  detect(video: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
type DetectorClass = {
  new (options: { formats: string[] }): Detector
  getSupportedFormats?: () => Promise<string[]>
}
type TorchTrack = MediaStreamTrack & {
  getCapabilities?(): MediaTrackCapabilities & { torch?: boolean }
}

export async function startScanner(
  video: HTMLVideoElement,
  signal: AbortSignal,
  onCode: (code: string) => void,
) {
  signal.throwIfAborted()
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' } },
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopFallback: (() => void) | undefined
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    signal.removeEventListener('abort', stop)
    clearTimeout(timer)
    stopFallback?.()
    stream.getTracks().forEach((track) => track.stop())
    if (video.srcObject === stream) video.srcObject = null
  }
  function found(code?: string) {
    if (stopped || !code || !validBarcode(code)) return
    stop()
    onCode(code)
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    video.srcObject = stream
    await video.play()
    signal.throwIfAborted()
    const Native = (globalThis as typeof globalThis & { BarcodeDetector?: DetectorClass }).BarcodeDetector
    const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
    const supported = await Native?.getSupportedFormats?.()
    signal.throwIfAborted()
    if (Native && (!supported || formats.every((f) => supported.includes(f)))) {
      const detector = new Native({ formats })
      async function scan() {
        try {
          const codes = await detector.detect(video)
          found(codes.find((code) => validBarcode(code.rawValue))?.rawValue)
        } catch {
          /* Transient camera frames may be unavailable while autofocus settles. */
        }
        if (!stopped) timer = setTimeout(scan, 180)
      }
      void scan()
    } else {
      const { BrowserMultiFormatOneDReader } = await import('@zxing/browser')
      signal.throwIfAborted()
      const controls = new BrowserMultiFormatOneDReader().scan(video, (result) => found(result?.getText()))
      stopFallback = () => controls.stop()
      if (stopped) controls.stop()
    }
    const track = stream.getVideoTracks()[0] as TorchTrack | undefined
    const capabilities = track?.getCapabilities?.() as
      | (MediaTrackCapabilities & { torch?: boolean })
      | undefined
    return {
      stop,
      setTorch:
        capabilities?.torch && track
          ? (enabled: boolean) =>
              track.applyConstraints({ advanced: [{ torch: enabled } as MediaTrackConstraintSet] })
          : undefined,
    }
  } catch (error) {
    stop()
    throw error
  }
}
