import { afterEach, expect, it, vi } from 'vitest'
import { startScanner } from '../../src/services/barcodeScanner'

afterEach(() => vi.unstubAllGlobals())

it('releases every track when permission arrives after closing the scanner', async () => {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
  let grant!: (stream: unknown) => void
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: () =>
        new Promise((resolve) => {
          grant = resolve
        }),
    },
  })
  const controller = new AbortController()
  const video = { srcObject: null } as HTMLVideoElement
  const started = startScanner(video, controller.signal, vi.fn())
  controller.abort()
  grant({ getTracks: () => tracks })
  await expect(started).rejects.toMatchObject({ name: 'AbortError' })
  for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  expect(video.srcObject).toBeNull()
})

it('stops the live camera and ignores native detections after abort', async () => {
  const track = { stop: vi.fn(), getCapabilities: () => ({}) }
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } })
  let detect!: (results: unknown[]) => void
  vi.stubGlobal(
    'BarcodeDetector',
    class {
      static getSupportedFormats = async () => ['ean_13', 'ean_8', 'upc_a', 'upc_e']
      detect = () =>
        new Promise((resolve) => {
          detect = resolve
        })
    },
  )
  const controller = new AbortController()
  const video = { srcObject: null, play: async () => {} } as unknown as HTMLVideoElement
  const found = vi.fn()
  await startScanner(video, controller.signal, found)
  expect(video.srcObject).toBe(stream)
  controller.abort()
  detect([{ rawValue: '3017620422003' }])
  await Promise.resolve()
  expect(found).not.toHaveBeenCalled()
  expect(track.stop).toHaveBeenCalledOnce()
  expect(video.srcObject).toBeNull()
})
