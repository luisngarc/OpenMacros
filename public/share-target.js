const maxPhotoBytes = 24 * 1024 * 1024

async function sharedPhoto(request) {
  const maxFormBytes = maxPhotoBytes + 64 * 1024
  if (!request.body || Number(request.headers.get('content-length')) > maxFormBytes)
    throw Error('share-size')
  let bytes = 0
  const stream = request.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      bytes += chunk.byteLength
      if (bytes > maxFormBytes) throw Error('share-size')
      controller.enqueue(chunk)
    },
  }))
  const form = await new Response(stream, { headers: request.headers }).formData()
  const file = form.get('photo')
  if (!(file instanceof Blob) || !file.type.startsWith('image/') || file.size > maxPhotoBytes)
    throw Error('share-photo')
  return file
}

// Imported by the generated service worker. Handle shares offline and give each
// launch its own one-shot image, including concurrent gallery shares.
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'POST' || url.origin !== self.location.origin || url.pathname !== '/share-photo')
    return
  event.respondWith(
    (async () => {
      const launch = new URL('/?action=share', self.location.origin)
      try {
        const origin = request.headers.get('origin')
        // Native share-sheet navigations can have an opaque or absent origin.
        if (request.headers.get('sec-fetch-site') === 'cross-site' ||
            (origin && origin !== 'null' && origin !== self.location.origin))
          throw Error('share-origin')
        const file = await sharedPhoto(request)
        const cache = await caches.open('om-incoming-photos-v1')
        for (const key of await cache.keys()) {
          const previous = await cache.match(key)
          if (previous && Date.now() - Number(previous.headers.get('x-received')) > 86400000)
            await cache.delete(key)
        }
        const id = crypto.randomUUID()
        await cache.put(
          '/incoming/' + id,
          new Response(file, { headers: { 'Content-Type': file.type, 'X-Received': String(Date.now()) } }),
        )
        launch.searchParams.set('share', id)
      } catch {
        /* The receiving sheet provides the gallery fallback. */
      }
      return Response.redirect(launch.href, 303)
    })(),
  )
})
