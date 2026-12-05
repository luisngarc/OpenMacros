const maxBytes = 180_000
export function checkPhoto(file: File) {
  if (!file.type.startsWith('image/') || file.size > 24 * 1024 * 1024) throw new Error('image')
}
export async function compressPhoto(file: File): Promise<string> {
  checkPhoto(file)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('image')
  }
  try {
    const canvas =
      typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context || !bitmap.width || !bitmap.height) throw new Error('image')
    let scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height))
    // Preserve JPEG quality on noisy images by reducing dimensions until they fit.
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob =
        'convertToBlob' in canvas
          ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
          : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
      if (!blob) throw new Error('image')
      if (blob.size < maxBytes) {
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('image'))
          reader.readAsDataURL(blob)
        })
      }
      scale *= 0.8
    }
    throw new Error('image')
  } finally {
    bitmap.close()
  }
}
