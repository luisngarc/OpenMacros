import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

test('syncs two independent diaries, rejects a bad passphrase and resolves concurrent edits explicitly', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(80000)
  let stored = '',
    rev = 0,
    staleNext = false
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', new URL(baseURL!).origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,If-Match,If-None-Match')
    res.setHeader('Access-Control-Expose-Headers', 'ETag')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    const tag = '"' + rev + '"'
    if (req.method === 'GET') {
      res.writeHead(stored ? 200 : 404, stored ? { ETag: tag } : {})
      res.end(stored)
      return
    }
    if (req.method === 'PUT') {
      if (staleNext || (stored ? req.headers['if-match'] !== tag : req.headers['if-none-match'] !== '*')) {
        staleNext = false
        res.writeHead(412)
        res.end()
        return
      }
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      stored = Buffer.concat(chunks).toString()
      rev++
      res.writeHead(201, { ETag: '"' + rev + '"' })
      res.end()
      return
    }
    res.writeHead(405)
    res.end()
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/diary.enc'
  const first = await browser.newContext(),
    second = await browser.newContext()
  const a = await first.newPage(),
    b = await second.newPage()
  const phrase = 'test-only--diary-passphrase'
  async function settings(p: Page) {
    await p.goto(baseURL + '/#settings')
    await p.locator('.sync-panel summary').click()
    await p.getByLabel('WebDAV file URL').fill(url)
    await p.getByLabel('Encryption passphrase').fill(phrase)
  }
  async function repeat(p: Page) {
    await p.getByRole('link', { name: 'Home', exact: true }).click()
    await p
      .getByRole('button', { name: /Repeat meal.*Roasted almonds/ })
      .first()
      .click()
    await expect(p.locator('.toast')).toContainText('duplicated')
  }
  try {
    await a.goto(baseURL!)
    await a.getByRole('button', { name: 'Explore demo' }).click()
    await a.locator('.recent-item').first().waitFor()
    await settings(a)
    await a.getByRole('button', { name: 'Sync now' }).click()
    await expect(a.locator('.sync-panel')).toContainText('Diaries synced.')
    expect(stored).toContain('OpenMacros-E2E-1')
    expect(stored).not.toContain('almonds')
    await settings(b)
    await b.getByLabel('Encryption passphrase').fill('wrong passphrase')
    await b.getByRole('button', { name: 'Sync now' }).click()
    await expect(b.locator('.sync-panel')).toContainText('Sync did not complete')
    await b.getByLabel('Encryption passphrase').fill(phrase)
    await b.getByRole('button', { name: 'Sync now' }).click()
    await b.getByRole('button', { name: /Restore remote copy/ }).click()
    await expect(b.locator('.sync-panel')).toContainText('Diaries synced.')
    await repeat(a)
    await settings(a)
    staleNext = true
    await a.getByRole('button', { name: 'Sync now' }).click()
    await expect(a.locator('.sync-panel')).toContainText('Sync did not complete')
    await a.getByRole('button', { name: 'Sync now' }).click()
    await expect(a.locator('.sync-panel')).toContainText('Diaries synced.')
    await repeat(b)
    await settings(b)
    await b.getByRole('button', { name: 'Sync now' }).click()
    await expect(b.locator('.sync-panel')).toContainText('Both diaries have changes')
    await b.getByRole('button', { name: /Keep and upload this diary/ }).click()
    await expect(b.locator('.sync-panel')).toContainText('Diaries synced.')
    expect(rev).toBe(3)
    stored = ''
    await b.getByRole('button', { name: 'Sync now' }).click()
    await expect(b.locator('.sync-panel')).toContainText('The remote file is missing')
    await expect(b.getByRole('button', { name: /Restore remote copy/ })).toHaveCount(0)
    await b.getByRole('button', { name: /Keep and upload this diary/ }).click()
    await expect(b.locator('.sync-panel')).toContainText('Diaries synced.')
    expect(rev).toBe(4)
    expect(await b.evaluate(() => JSON.stringify(localStorage))).not.toContain(phrase)
  } finally {
    await first.close()
    await second.close()
    server.closeAllConnections()
    await new Promise<void>((ok) => server.close(() => ok()))
  }
})
