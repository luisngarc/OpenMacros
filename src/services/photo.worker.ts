import { compressPhoto } from './compressPhoto'

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage(await compressPhoto(data))
  } catch {
    self.postMessage(null)
  }
}
