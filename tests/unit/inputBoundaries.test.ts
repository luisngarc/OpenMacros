import { afterEach, describe, expect, it, vi } from 'vitest'
import { readLimitedText } from '../../src/services/readLimitedText'
import { takeIncomingPhoto } from '../../src/services/incomingPhoto'
import { clearDraft, readDraft, writeDraft, type ScannerDraft } from '../../src/services/scannerDraft'

import { migrateSyncCheckpoints, openDiary, sealDiary, syncDiary } from '../../src/services/diarySync'

vi.mock('../../src/db/client', () => ({ db: {} }))

it('expires abandoned gallery shares and allows a current photo to be opened exactly once', async () => {
  const recent = crypto.randomUUID(), expired = crypto.randomUUID()
  const url = (id: string) => 'https://example.test/incoming/' + id
  const items = new Map<string, Response>()
  for (const [id, received] of [[recent, Date.now()], [expired, Date.now() - 86400001]] as const) {
    items.set(url(id), new Response('fixture', { headers: { 'x-received': String(received) } }))
  }
  const cache = {
    keys: async () => [...items.keys()].map((key) => new Request(key)),
    match: async (key: Request) => items.get(key.url)?.clone(),
    delete: async (key: Request) => items.delete(key.url),
  }
  vi.stubGlobal('caches', { has: async () => true, open: async () => cache })
  try {
    await takeIncomingPhoto(null)
    expect([...items.keys()]).toEqual([url(recent)])
    expect(await takeIncomingPhoto(expired)).toBeUndefined()
    const opened = await Promise.all([takeIncomingPhoto(recent), takeIncomingPhoto(recent)])
    expect(opened.filter(Boolean)).toHaveLength(1)
    expect(await opened.find(Boolean)?.text()).toBe('fixture')
    expect(items.size).toBe(0)
  } finally {
    vi.unstubAllGlobals()
  }
})

describe('encrypted diary input', () => {
  it('round-trips Unicode and rejects mismatched credentials', async () => {
    const text = JSON.stringify({ name: '朝ごはん · Сніданок' })
    const archive = await sealDiary(text, 'sample-passphrase')
    expect(await openDiary(archive, 'sample-passphrase')).toBe(text)
    await expect(openDiary(archive, 'different-passphrase')).rejects.toThrow()
  })

  it('rejects short encryption phrases before contacting the WebDAV endpoint', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch')
    try {
      await expect(sealDiary('sample', 'short')).rejects.toThrow('passphrase')
      await expect(syncDiary({ url: 'https://example.test/diary', user: '', password: '', phrase: 'short' }))
        .rejects.toThrow('passphrase')
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      fetch.mockRestore()
    }
  })

  it('migrates old sync checkpoints without retaining the login or losing conflict history', async () => {
    const key = 'om.sync.base.https://example.test/diary|sample-user'
    const checkpoint = JSON.stringify({ local: 'A'.repeat(43) + '=', remote: 'B'.repeat(43) + '=' })
    const storage: Record<string, string> = { [key]: checkpoint }
    Object.defineProperties(storage, {
      getItem: { value: (k: string) => storage[k] ?? null },
      setItem: { value: (k: string, value: string) => { storage[k] = value } },
      removeItem: { value: (k: string) => { delete storage[k] } },
    })
    vi.stubGlobal('localStorage', storage)
    try {
      await migrateSyncCheckpoints()
      await migrateSyncCheckpoints()
      expect(Object.keys(storage)).toHaveLength(1)
      expect(Object.keys(storage)[0]).toMatch(/^om\.sync\.checkpoint\.[A-Za-z0-9+/]{43}=$/)
      expect(Object.values(storage)).toEqual([checkpoint])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('validates envelope metadata before key derivation', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    try {
      const record = {
        format: 'OpenMacros-E2E-1',
        salt: 'A'.repeat(24),
        iv: 'A'.repeat(16),
        data: 'A'.repeat(24),
      }
      await expect(openDiary(JSON.stringify(record), 'sample')).rejects.toThrow()
      await expect(openDiary(JSON.stringify({ ...record, format: 'unknown' }), 'sample')).rejects.toThrow()
      await expect(
        openDiary(JSON.stringify({ ...record, salt: 'A'.repeat(22) + '==', data: 'A'.repeat(25) }), 'sample'),
      ).rejects.toThrow()
      expect(derive).not.toHaveBeenCalled()
    } finally {
      derive.mockRestore()
    }
  })
})

describe('bounded network responses', () => {
  it('counts bytes across chunks and decodes a split UTF-8 character', async () => {
    const bytes = new TextEncoder().encode('日')
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 1))
          controller.enqueue(bytes.subarray(1))
          controller.close()
        },
      }),
    )
    expect(await readLimitedText(response, 3)).toBe('日')
  })

  it.each([undefined, '1', '9999'])('cancels oversized content (declared length %s)', async (length) => {
    const cancel = vi.fn()
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(8))
      },
      cancel,
    })
    const response = new Response(body, { headers: length ? { 'Content-Length': length } : {} })
    await expect(readLimitedText(response, 4)).rejects.toThrow('response-too-large')
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('rejects invalid UTF-8 instead of altering imported text', async () => {
    await expect(readLimitedText(new Response(new Uint8Array([0xff])), 2)).rejects.toThrow()
  })
})

describe('scanner draft recovery', () => {
  const date = '2025-06-14'
  const key = 'om.scanner-draft.v1.' + date
  const draft: ScannerDraft = {
    slot: 'dinner',
    review: { summary: '', warnings: [], rows: [], manual: true, photo: 'data:image/jpeg;base64,QQ==' },
    correction: '',
    keepThumb: false,
  }
  function storage() {
    const items = new Map<string, string>()
    const session = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: vi.fn((key: string, value: string) => {
        items.set(key, value)
      }),
      removeItem: (key: string) => {
        items.delete(key)
      },
    }
    vi.stubGlobal('sessionStorage', session)
    return session
  }
  afterEach(() => {
    clearDraft(date)
    vi.unstubAllGlobals()
  })
  it('migrates a valid legacy photo and avoids rewriting it for quantity or text edits', () => {
    const session = storage()
    session.setItem(key, JSON.stringify(draft))
    expect(readDraft(date)).toEqual(draft)
    writeDraft(date, draft)
    expect(JSON.parse(session.getItem(key)!).review.photo).toBeUndefined()
    expect(session.getItem(key + '.photo')).toBe(draft.review.photo)
    session.setItem.mockClear()
    writeDraft(date, { ...draft, correction: '150 g' })
    expect(session.setItem).toHaveBeenCalledTimes(1)
    expect(session.setItem.mock.calls[0][0]).toBe(key)
  })
  it.each([{ photo: 'https://example.test/receipt.jpg' }, { rows: [{ id: 'incomplete', basis: {} }] }])(
    'discards an invalid saved review',
    (invalid) => {
      const session = storage()
      session.setItem(key, JSON.stringify({ ...draft, review: { ...draft.review, ...invalid } }))
      expect(readDraft(date)).toBeUndefined()
      expect(session.getItem(key)).toBeNull()
    },
  )
})
