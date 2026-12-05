import { operations, type Client, type Operation, type Response } from './protocol'

let worker: Worker | undefined
let serial = 0
export const localChanges = new EventTarget()
export const sync = typeof BroadcastChannel === 'function' ? new BroadcastChannel('openmacros-sync') : null
window.addEventListener('pagehide', () => worker?.postMessage({ type: 'release' }))
const waiting = new Map<
  number,
  { method: Operation; resolve: (value: unknown) => void; reject: (error: Error) => void }
>()

class WorkerStartError extends Error {}

function connection() {
  if (worker) return worker
  const created = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
    name: 'OpenMacros SQLite',
  })
  let started = false
  created.onmessage = ({ data }: MessageEvent<Response>) => {
    started = true
    const call = waiting.get(data.id)
    if (!call) return
    waiting.delete(data.id)
    if (data.error !== undefined) call.reject(new Error(data.error))
    else {
      if (data.mutated) {
        localChanges.dispatchEvent(new CustomEvent('mutation', { detail: call.method }))
        if (
          [
            'log',
            'logDirect',
            'logCatalog',
            'logPinned',
            'logFromFridge',
            'duplicateEntry',
            'duplicateMeal',
          ].includes(call.method)
        )
          localChanges.dispatchEvent(
            new CustomEvent('logged', {
              detail: { receipt: data.result, repeated: call.method.startsWith('duplicate') },
            }),
          )
        sync?.postMessage(call.method)
      }
      call.resolve(data.result)
    }
  }
  created.onerror = () => {
    const error = started
      ? new Error('The local database worker stopped')
      : new WorkerStartError('The local database worker could not start')
    for (const call of waiting.values()) call.reject(error)
    waiting.clear()
    created.terminate()
    worker = undefined
  }
  worker = created
  return created
}

function send(method: Operation, args: unknown[]) {
  return new Promise<unknown>((resolve, reject) => {
    const target = connection()
    const id = ++serial
    waiting.set(id, { method, resolve, reject })
    try {
      target.postMessage({ id, method, args })
    } catch (error) {
      waiting.delete(id)
      reject(error)
    }
  })
}
async function request(method: Operation, args: unknown[]) {
  try {
    return await send(method, args)
  } catch (error) {
    // WebKit can reject the initial worker fetch while the offline shell takes control.
    // Retry reads on a fresh worker. A write might already have committed.
    if (!(error instanceof WorkerStartError) || operations[method]) throw error
    await new Promise((resolve) => setTimeout(resolve, 180))
    return send(method, args)
  }
}
export const db = Object.fromEntries(
  (Object.keys(operations) as Operation[]).map((key) => [key, (...args: unknown[]) => request(key, args)]),
) as Client
