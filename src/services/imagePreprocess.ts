import { EstimateError } from './ai/types'

import { compressPhoto } from './compressPhoto'

export async function preparePhoto(file: File): Promise<string> {
  if (typeof OffscreenCanvas !== 'function' || typeof Worker !== 'function') return compressPhoto(file)
  const worker = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<string>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<string | null>) =>
        data ? resolve(data) : reject(new EstimateError('image'))
      worker.onerror = () => reject(new EstimateError('image'))
      worker.postMessage(file)
    })
  } finally {
    worker.terminate()
  }
}
