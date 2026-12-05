import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import type { AddressInfo } from 'node:net'
import type { Client, Operation, Response } from '../../src/db/protocol'

declare global {
  interface Window {
    storageTestCall(method: Operation, args: unknown[]): Promise<unknown>
  }
}

// Exercise the built worker against actual browser storage. A separate origin allows
// isolation headers to change between visits without a cached app shell or service worker.
async function storageServer(isolated: boolean) {
  const assets = resolve('dist/assets')
  const files = await readdir(assets)
  const worker = files.find((file) => /^worker-[\w-]+\.js$/.test(file))
  if (!worker) throw new Error('Build OpenMacros before running the browser storage tests')
  let enabled = isolated
  const server = createServer(async (req, res) => {
    if (enabled) {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    }
    res.setHeader('Cache-Control', 'no-store')
    const name = new URL(req.url ?? '/', 'http://localhost').pathname
      .replace(/^\/assets\//, '')
      .replace(/^\//, '')
    if (!name) {
      res.setHeader('Content-Type', 'text/html')
      res.end('<!doctype html><html lang="en"><title>OpenMacros storage check</title></html>')
    } else if (files.includes(name)) {
      res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
      try {
        res.end(await readFile(resolve(assets, name)))
      } catch {
        res.writeHead(500).end()
      }
    } else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    worker,
    url: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    isolation: (value: boolean) => {
      enabled = value
    },
    close: () => {
      server.closeAllConnections()
      return new Promise<void>((done) => server.close(() => done()))
    },
  }
}

async function connect(page: Page, server: Awaited<ReturnType<typeof storageServer>>) {
  await page.goto(server.url)
  await page.evaluate((worker) => {
    const client = new Worker('/assets/' + worker, { type: 'module' })
    let id = 0
    const db = (method: Operation, args: unknown[]) =>
      new Promise<unknown>((resolve, reject) => {
        const current = ++id
        function answer({ data }: MessageEvent<Response>) {
          if (data.id !== current) return
          client.removeEventListener('message', answer)
          if (data.error !== undefined) reject(new Error(data.error))
          else resolve(data.result)
        }
        client.addEventListener('message', answer)
        client.postMessage({ id: current, method, args })
      })
    Object.assign(window, { storageTestCall: db })
  }, server.worker)
}

function call<K extends Operation>(
  page: Page,
  method: K,
  ...args: Parameters<Client[K]>
): ReturnType<Client[K]> {
  return page.evaluate(
    ({ method, args }) => {
      return window.storageTestCall(method, args)
    },
    { method, args },
  ) as ReturnType<Client[K]>
}

for (const isolated of [true, false]) {
  const backend = isolated ? 'OPFS' : 'IndexedDB'
  test(
    backend + ' persists SQLite and serializes simultaneous tab writes',
    async ({ playwright, browserName, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor }) => {
      const server = await storageServer(isolated)
      const directory = await mkdtemp(resolve(tmpdir(), 'openmacros-storage-test-'))
      // WebKit's private browsing context denies sync access handles. Use a disposable regular profile to exercise real OPFS.
      const context = await playwright[browserName].launchPersistentContext(directory, {
        viewport,
        isMobile,
        hasTouch,
        userAgent,
        deviceScaleFactor,
      })
      try {
        const page = await context.newPage()
        await connect(page, server)
        expect(await page.evaluate(() => crossOriginIsolated)).toBe(isolated)
        expect((await call(page, 'status')).backend).toBe(backend)
        const second = await context.newPage()
        await connect(second, server)
        const date = '2026-03-29'
        await Promise.all([page, second].map((tab) => call(tab, 'water', date, 250)))
        await connect(page, server)
        expect((await call(page, 'day', date)).water_ml).toBe(500)
        if (isolated) {
          server.isolation(false)
          await connect(page, server)
          expect((await call(page, 'status')).backend).toBe('IndexedDB')
          const oldPool = await page.evaluate(async () => {
            const root = await navigator.storage.getDirectory()
            try {
              await root.getDirectoryHandle('openmacros-files')
              return true
            } catch (error) {
              if (error instanceof DOMException && error.name === 'NotFoundError') return false
              throw error
            }
          })
          expect(oldPool).toBe(false)
          expect((await call(page, 'day', date)).water_ml).toBe(500)
          await call(page, 'water', date, 250)
          server.isolation(true)
          await connect(page, server)
          expect((await call(page, 'day', date)).water_ml).toBe(750)
        }
      } finally {
        await context.close()
        await server.close()
        await rm(directory, { recursive: true, force: true })
      }
    },
  )
}
