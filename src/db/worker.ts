import initSqlite, { type Database, type Sqlite3Static, type SAHPoolUtil } from '@sqlite.org/sqlite-wasm'
import { migrate, Repository, type Sql } from './repository'
import { operations, type Request, type Response } from './protocol'
import {
  finishMigration,
  indexedState,
  openIndexedStore,
  storeMigratedImage,
  withImage,
} from './indexedStore'

// The single-worker OPFS VFS also works in WebKit, where nested proxy workers can be unavailable.
Object.assign(globalThis, { sqlite3ApiConfig: { disable: { vfs: { opfs: true, 'opfs-wl': true } } } })
const name = '/openmacros.sqlite'
const directory = 'openmacros-files'
let pool: SAHPoolUtil | undefined
let sqlite: Promise<Sqlite3Static> | undefined
let index: Promise<IDBDatabase> | undefined
let memory: Database | undefined
let memoryRevision = -1

function sqlAdapter(db: Database): Sql {
  return {
    script: (text) => {
      db.exec(text)
    },
    run: (sql, bind = []) => {
      db.exec({ sql, bind })
    },
    rows: <T>(sql: string, bind: (string | number | null)[] = []) => db.selectObjects(sql, bind) as T[],
  }
}
function restoreImage(api: Sqlite3Static, image?: Uint8Array) {
  memory?.close()
  memory = new api.oo1.DB(':memory:', 'c')
  if (image?.byteLength) {
    const ptr = api.wasm.allocFromTypedArray(image)
    const flags = api.capi.SQLITE_DESERIALIZE_FREEONCLOSE | api.capi.SQLITE_DESERIALIZE_RESIZEABLE
    const rc = api.capi.sqlite3_deserialize(memory, 'main', ptr, image.byteLength, image.byteLength, flags)
    if (rc) throw new Error('Could not reopen the saved SQLite diary')
  }
  migrate(sqlAdapter(memory))
}
async function existingPool() {
  if (!navigator.storage?.getDirectory) return false
  let root: FileSystemDirectoryHandle
  try {
    root = await navigator.storage.getDirectory()
  } catch {
    return false
  }
  try {
    await root.getDirectoryHandle(directory)
    return true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return false
    throw error
  }
}

// A file and its sync access handles belong to the same origin-wide lock lease.
let file: Database | undefined
function closeFile() {
  try {
    file?.close()
  } finally {
    file = undefined
    pool?.pauseVfs()
  }
}
async function openFile(api: Sqlite3Static) {
  pool ??= await api.installOpfsSAHPoolVfs({ directory, preserveOnInitFailure: true })
  await pool.unpauseVfs()
  file = new pool.OpfsSAHPoolDb(name)
  try {
    migrate(sqlAdapter(file))
  } catch (error) {
    closeFile()
    throw error
  }
  return file
}

async function execute(request: Request) {
  const { method, args } = request
  if (!Object.hasOwn(operations, method)) throw new Error('Unknown database operation')
  const api = await (sqlite ??= initSqlite())
  const indexed = await (index ??= openIndexedStore())
  function invoke(db: Database, backend: string) {
    const bytes = () => api.capi.sqlite3_js_db_export(db)
    const repo = new Repository(sqlAdapter(db), backend, bytes)
    // The client is generated from this same allowlist and method signatures.
    const action = repo[method] as (...values: unknown[]) => unknown
    const before = operations[method] ? db.changes(true) : 0
    const result = action.apply(repo, args)
    const mutated = operations[method] && before !== db.changes(true)
    return { result: { result, mutated }, bytes, mutated }
  }
  if (file) return invoke(file, 'OPFS').result
  const state = memoryRevision >= 0 ? { saved: true, retirePool: false } : await indexedState(indexed)
  if (!state.saved) {
    const exists = Boolean(pool) || (await existingPool())
    if (self.crossOriginIsolated && navigator.locks) {
      // Only a missing initial storage capability can trigger fallback. An existing diary must be recovered in place.
      if (exists) return invoke(await openFile(api), 'OPFS').result
      try {
        pool = await api.installOpfsSAHPoolVfs({ directory, preserveOnInitFailure: true })
      } catch {
        /* First run with OPFS denied. Use IndexedDB. */
      }
      if (pool) return invoke(await openFile(api), 'OPFS').result
    } else if (exists) {
      const snapshot = api.capi.sqlite3_js_db_export(await openFile(api))
      closeFile()
      await storeMigratedImage(indexed, snapshot)
      state.retirePool = true
    }
  }
  if (state.retirePool) {
    // Resume interrupted transfers before running the requested mutation. An older copy must not
    // survive subsequent diary deletions. The IDB transaction above has already committed it.
    if (await existingPool()) {
      pool ??= await api.installOpfsSAHPoolVfs({ directory, preserveOnInitFailure: true })
      await pool.removeVfs()
      pool = undefined
    }
    await finishMigration(indexed)
  }
  try {
    const { result, revision } = await withImage(
      indexed,
      memoryRevision,
      operations[method],
      (image, reload) => {
        if (reload || !memory) restoreImage(api, image)
        return invoke(memory!, 'IndexedDB')
      },
    )
    memoryRevision = revision
    return result
  } catch (error) {
    memory?.close()
    memory = undefined
    memoryRevision = -1
    throw error
  }
}

const pending: Request[] = []
const demand = typeof BroadcastChannel === 'function' ? new BroadcastChannel('openmacros-lock') : null
let running = false
let yieldRequested = false
let wake: (() => void) | undefined
function release() {
  yieldRequested = true
  wake?.()
}
if (demand) demand.onmessage = release

async function serve() {
  try {
    do {
      const request = pending.shift()
      if (request) {
        let response: Response
        try {
          response = { id: request.id, ...(await execute(request)) }
        } catch (error) {
          response = {
            id: request.id,
            error: error instanceof Error ? error.message : 'Local database operation failed',
          }
        }
        self.postMessage(response)
      }
      if (!pending.length && file && !yieldRequested) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 2200)
          wake = () => {
            clearTimeout(timer)
            resolve()
          }
        })
        wake = undefined
      }
    } while (pending.length && !yieldRequested)
  } finally {
    closeFile()
  }
}

async function drain() {
  if (running) return
  running = true
  try {
    while (pending.length) {
      yieldRequested = false
      if (navigator.locks) {
        const lease = navigator.locks.request('openmacros-sqlite', serve)
        demand?.postMessage('request')
        await lease
      } else await serve()
    }
  } finally {
    running = false
  }
}
self.onmessage = ({ data }: MessageEvent<Request | { type: 'release' }>) => {
  if ('type' in data) {
    release()
    return
  }
  pending.push(data)
  wake?.()
  void drain()
}
