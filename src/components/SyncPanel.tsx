import { useEffect, useState } from 'react'
import { t } from '../i18n/strings'
import type { Locale } from '../domain/types'
import { migrateSyncCheckpoints, syncDiary, type Divergence } from '../services/diarySync'

export function SyncPanel({ locale, changed }: { locale: Locale; changed: () => void }) {
  const [url, setUrl] = useState(() => localStorage.getItem('om.sync.url') ?? ''),
    [user, setUser] = useState(''),
    [password, setPassword] = useState(''),
    [phrase, setPhrase] = useState('')
  const [conflict, setConflict] = useState<Divergence>(),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    void migrateSyncCheckpoints().catch(() => { /* Sync retries after a storage error. */ })
  }, [])
  async function sync(side?: 'local' | 'remote') {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await syncDiary(
        { url, user, password, phrase },
        side && conflict ? { side, seen: conflict } : undefined,
      )
      localStorage.setItem('om.sync.url', url)
      setConflict(result)
      if (!result) {
        changed()
        setMessage(t(locale, 'syncOk'))
      }
    } catch {
      setMessage(t(locale, 'syncError'))
      setConflict(undefined)
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="sync-panel">
      <summary>{t(locale, 'encryptedSync')}</summary>
      <p>{t(locale, 'syncIntro')}</p>
      <form
        className="mac-form"
        onChange={() => {
          setConflict(undefined)
          setMessage('')
        }}
        onSubmit={(e) => {
          e.preventDefault()
          void sync()
        }}
      >
        <fieldset disabled={busy}>
          <label>
            {t(locale, 'davUrl')}
            <input
              type="url"
              required
              placeholder="https://…/openmacros.enc"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label>
            {t(locale, 'davLogin')}
            <input autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} />
          </label>
          {user && (
            <label>
              {t(locale, 'davPass')}
              <input
                autoComplete="off"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <label>
            {t(locale, 'passphrase')}
            <input
              type="password"
              required
              minLength={12}
              autoComplete="off"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </label>
          <button className="button" disabled={busy}>
            {t(locale, 'syncNow')}
          </button>
        </fieldset>
      </form>
      {conflict && (
        <div>
          <p>{t(locale, conflict.etag ? 'syncConflict' : 'syncMissing')}</p>
          <div className="button-row">
            {(['remote', 'local'] as const)
              .filter((s) => s === 'local' || conflict.etag)
              .map((s) => (
                <button type="button" disabled={busy} className="button" key={s} onClick={() => void sync(s)}>
                  {t(locale, s === 'remote' ? 'useRemote' : 'useLocal')} ·{' '}
                  {s === 'remote' ? conflict.remoteCount : conflict.localCount}
                </button>
              ))}
          </div>
        </div>
      )}
      <p role="status">{message}</p>
    </details>
  )
}
