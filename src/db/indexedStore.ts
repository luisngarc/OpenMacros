/** A single read-write transaction reads the current SQLite image and commits its replacement.
 * The revision lets consecutive calls reuse a deserialized connection without copying the file.
 * IndexedDB serializes overlapping write transactions even across windows without Web Locks. */
export function openIndexedStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('openmacros-storage', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('sqlite')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function indexedState(db: IDBDatabase): Promise<{ saved: boolean; retirePool: boolean }> {
  return new Promise((resolve, reject) => {
    const query = db.transaction('sqlite').objectStore('sqlite').getAllKeys()
    query.onsuccess = () =>
      resolve({ saved: query.result.includes('revision'), retirePool: query.result.includes('retirePool') })
    query.onerror = () => reject(query.error)
  })
}

export function storeMigratedImage(db: IDBDatabase, image: Uint8Array) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sqlite', 'readwrite')
    const store = tx.objectStore('sqlite')
    // add() prevents replacing a preexisting diary, including on platforms lacking Web Locks.
    store.add(image, 'image')
    store.add(1, 'revision')
    store.add(true, 'retirePool')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

export function finishMigration(db: IDBDatabase) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sqlite', 'readwrite')
    tx.objectStore('sqlite').delete('retirePool')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

export function withImage<T>(
  db: IDBDatabase,
  knownRevision: number,
  write: boolean,
  run: (
    image: Uint8Array | undefined,
    reload: boolean,
  ) => { result: T; bytes: () => Uint8Array; mutated: boolean },
): Promise<{ result: T; revision: number }> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sqlite', write || knownRevision < 0 ? 'readwrite' : 'readonly')
    const store = tx.objectStore('sqlite')
    let value: T,
      revision = 0
    const readRevision = store.get('revision')
    tx.onabort = () => reject(tx.error ?? new Error('Local storage transaction failed'))
    tx.onerror = () => reject(tx.error ?? new Error('Could not write local storage'))
    tx.oncomplete = () => resolve({ result: value, revision })
    readRevision.onsuccess = () => {
      revision = readRevision.result ?? 0
      const reload = revision !== knownRevision
      function apply(bytes?: Uint8Array) {
        try {
          const outcome = run(bytes, reload)
          value = outcome.result
          if (outcome.mutated || revision === 0) {
            store.put(outcome.bytes(), 'image')
            store.put(++revision, 'revision')
          }
        } catch (error) {
          tx.abort()
          reject(error)
        }
      }
      if (!reload || !revision) apply()
      else {
        const image = store.get('image')
        image.onsuccess = () => apply(image.result)
      }
    }
  })
}
