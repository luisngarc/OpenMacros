// The service worker hands a gallery share to the app through this origin-private cache.
export const incomingPhotoCache = 'om-incoming-photos-v1'
const day = 24 * 60 * 60 * 1000

export async function takeIncomingPhoto(token: string | null): Promise<File | undefined> {
  const storage = globalThis.caches
  if (!storage || !(await storage.has(incomingPhotoCache))) return
  const cache = await storage.open(incomingPhotoCache)
  const wanted = token && /^[\da-f-]{36}$/i.test(token) ? '/incoming/' + token : undefined
  const now = Date.now()
  let photo: File | undefined
  for (const key of await cache.keys()) {
    const response = await cache.match(key)
    if (!response) continue
    const received = Number(response.headers.get('x-received'))
    if (!Number.isFinite(received) || received <= 0 || received > now || now - received >= day) {
      await cache.delete(key)
    } else if (wanted === new URL(key.url).pathname && await cache.delete(key)) {
      const blob = await response.blob()
      photo = new File([blob], 'meal', { type: blob.type })
    }
  }
  return photo
}
