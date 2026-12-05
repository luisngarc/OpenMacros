import { afterEach, expect, it, vi } from 'vitest'
import { compressPhoto } from '../../src/services/compressPhoto'

afterEach(() => vi.unstubAllGlobals())

it('rejects oversized meal photos and nutrition labels before decoding', async () => {
  const { recognizeLabel } = await import('../../src/services/labelOcr')
  const file = new File([], 'photo.jpg', { type: 'image/jpeg' })
  Object.defineProperty(file, 'size', { value: 24 * 1024 * 1024 + 1 })
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)
  await expect(compressPhoto(file)).rejects.toThrow('image')
  await expect(recognizeLabel(file, new AbortController().signal, vi.fn())).rejects.toThrow('image')
  expect(decode).not.toHaveBeenCalled()
})

it('stops after eight unsuccessful encodes and always releases the decoded bitmap', async () => {
  const close = vi.fn()
  vi.stubGlobal('createImageBitmap', async () => ({ width: 8000, height: 4000, close }))
  const sizes: number[] = []
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      width = 0
      getContext() {
        return { fillRect() {}, drawImage() {} }
      }
      async convertToBlob() {
        sizes.push(this.width)
        return { size: 200_000 }
      }
    },
  )
  await expect(compressPhoto(new File([], 'photo.jpg', { type: 'image/jpeg' }))).rejects.toThrow('image')
  expect(sizes).toHaveLength(8)
  expect(sizes[0]).toBe(1024)
  expect(sizes.at(-1)).toBeLessThan(sizes[0])
  expect(close).toHaveBeenCalledOnce()
})
