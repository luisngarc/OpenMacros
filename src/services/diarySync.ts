import { z } from 'zod'
import { db } from '../db/client'
import { maxBackupBytes, maxEnvelopeBytes } from '../domain/backupLimits'
import { readLimitedText } from './readLimitedText'

function encode(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x4000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x4000))
  return btoa(binary)
}
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const utf8 = new TextEncoder()
const iterations = 600000
async function derive(phrase: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(phrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
export async function sealDiary(plain: string, phrase: string) {
  if (phrase.length < 12) throw Error('passphrase')
  if (plain.length > maxBackupBytes) throw Error('backup-size')
  const bytes = utf8.encode(plain)
  if (bytes.length > maxBackupBytes) throw Error('backup-size')
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(phrase, salt)
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)
  return JSON.stringify({
    format: 'OpenMacros-E2E-1',
    salt: encode(salt),
    iv: encode(iv),
    data: encode(new Uint8Array(data)),
  })
}
const base64 = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
  .refine((value) => value.length % 4 === 0)
const envelope = z.object({
  format: z.literal('OpenMacros-E2E-1'),
  salt: base64.length(24),
  iv: base64.length(16),
  data: base64.min(24),
})
const checkpoint = z.object({ local: base64.length(44), remote: base64.length(44) })
function readCheckpoint(key: string) {
  try {
    return checkpoint.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null')).data
  } catch {
    return undefined
  }
}
export async function openDiary(body: string, phrase: string) {
  if (body.length > maxEnvelopeBytes) throw Error('backup-size')
  const record = envelope.parse(JSON.parse(body))
  const salt = decode(record.salt),
    iv = decode(record.iv)
  if (salt.length !== 16 || iv.length !== 12) throw Error('format')
  const ciphertext = decode(record.data)
  if (ciphertext.length < 16 || ciphertext.length > maxBackupBytes + 16) throw Error('format')
  const key = await derive(phrase, salt)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  return new TextDecoder('utf-8', { fatal: true }).decode(plain)
}
type Connection = { url: string; user: string; password: string; phrase: string }
export type Divergence = {
  localHash: string
  remoteHash: string
  etag: string
  localCount: number
  remoteCount: number
}
const digest = async (s: string) =>
  encode(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(s))))
const legacyPrefix = 'om.sync.base.'
const checkpointPrefix = 'om.sync.checkpoint.'
export async function migrateSyncCheckpoints() {
  for (const oldKey of Object.keys(localStorage)) {
    if (!oldKey.startsWith(legacyPrefix)) continue
    const key = checkpointPrefix + await digest(oldKey.slice(legacyPrefix.length))
    const previous = readCheckpoint(oldKey)
    if (previous && !readCheckpoint(key)) localStorage.setItem(key, JSON.stringify(previous))
    localStorage.removeItem(oldKey)
  }
}
export async function syncDiary(
  connection: Connection,
  choice?: { side: 'local' | 'remote'; seen: Divergence },
): Promise<Divergence | undefined> {
  if (connection.phrase.length < 12) throw Error('passphrase')
  const url = new URL(connection.url)
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    throw Error('endpoint')
  await migrateSyncCheckpoints()
  const headers = new Headers()
  if (connection.user)
    headers.set('Authorization', 'Basic ' + encode(utf8.encode(connection.user + ':' + connection.password)))
  const options = {
    headers,
    redirect: 'error',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  } as const
  const get = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) })
  if (!get.ok && get.status !== 404) throw Error('read')
  const local = await db.exportJson(),
    localHash = await digest(local)
  const key = checkpointPrefix + await digest(url.href + '|' + connection.user)
  const previous = readCheckpoint(key)
  function mark(a: string, b: string) {
    localStorage.setItem(key, JSON.stringify({ local: a, remote: b }))
    localStorage.setItem('om.lastBackup', String(Date.now()))
  }
  let etag = ''
  if (get.ok) {
    etag = get.headers.get('etag') ?? ''
    if (!/^"[^"]*"$/.test(etag)) throw Error('strong-etag-required')
    const remote = await openDiary(await readLimitedText(get, maxEnvelopeBytes), connection.phrase),
      remoteHash = await digest(remote)
    if (localHash === remoteHash || (localHash === previous?.local && remoteHash === previous.remote)) {
      mark(localHash, remoteHash)
      return
    }
    const preview = await db.previewImport(remote)
    const conflict = {
      localHash,
      remoteHash,
      etag,
      localCount: JSON.parse(local).tables.diary_entries.length as number,
      remoteCount: preview.entries,
    }
    if (
      choice &&
      (choice.seen.etag !== etag ||
        choice.seen.localHash !== localHash ||
        choice.seen.remoteHash !== remoteHash)
    )
      return conflict
    if (choice?.side === 'remote' || (!choice && localHash === previous?.local)) {
      const imported = await db.importIfUnchanged(remote, local)
      mark(await digest(imported), remoteHash)
      return
    }
    if (!choice && remoteHash !== previous?.remote) return conflict
  } else if (choice || previous) {
    const missing = {
      localHash,
      remoteHash: '',
      etag: '',
      localCount: JSON.parse(local).tables.diary_entries.length as number,
      remoteCount: 0,
    }
    if (choice?.side !== 'local' || choice.seen.etag || choice.seen.localHash !== localHash) return missing
  }
  const body = await sealDiary(local, connection.phrase)
  headers.set('Content-Type', 'application/octet-stream')
  headers.set(etag ? 'If-Match' : 'If-None-Match', etag || '*')
  const sent = await fetch(url, { ...options, method: 'PUT', body, signal: AbortSignal.timeout(30000) })
  if (!sent.ok) throw Error('write')
  mark(localHash, localHash)
}
