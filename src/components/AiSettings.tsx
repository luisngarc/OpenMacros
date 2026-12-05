import { t } from '../i18n/strings'
import { useEffect, useRef, useState } from 'react'
import { Plug, Trash2 } from './Pixels'
import type { Locale } from '../domain/types'
import {
  defaultConfig,
  forgetConfig,
  loadConfig,
  providerNames,
  providers,
  saveConfig,
  validateConfig,
  type Provider,
  type ProviderConfig,
} from '../services/ai/keyVault'
import { errorCode, errorText } from '../services/ai/errors'
import type { Failure } from '../services/ai/types'
import '../styles/ai.css'

import OllamaHelp from './OllamaHelp'

export default function AiSettings({ locale }: { locale: Locale }) {
  const [config, setConfig] = useState(loadConfig)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Failure>()
  const [notice, setNotice] = useState('')
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  const change = (patch: Partial<ProviderConfig>) => {
    abort.current?.abort()
    abort.current = null
    setBusy(false)
    setNotice('')
    setError(undefined)
    setConfig((prev) => ({ ...prev, ...patch }))
  }
  async function check() {
    abort.current?.abort()
    const active = new AbortController()
    abort.current = active
    setBusy(true)
    setError(undefined)
    setNotice('')
    try {
      const { testConnection } = await import('../services/ai/providers')
      await testConnection(config, active.signal)
      if (!active.signal.aborted) setNotice(t(locale, 'connectionVerified'))
    } catch (reason) {
      if (!active.signal.aborted) setError(errorCode(reason, 'network'))
    } finally {
      if (abort.current === active) setBusy(false)
    }
  }
  function save() {
    try {
      if (config.provider !== 'off') validateConfig(config)
      saveConfig(config)
      setNotice(t(locale, 'aiSettingsSaved'))
      setError(undefined)
    } catch (reason) {
      setError(errorCode(reason, 'save'))
      setNotice('')
    }
  }
  function forget() {
    try {
      forgetConfig()
      change(defaultConfig())
      setNotice(t(locale, 'providerSettingsAndKeyRemoved'))
    } catch {
      setError('save')
    }
  }
  return (
    <section className="om-ai-settings">
      <h2 id="heading-aiMealLogging">{t(locale, 'aiMealLogging')}</h2>
      <label className="field">
        {t(locale, 'aiProvider')}
        <select
          value={config.provider}
          onChange={(event) => change(defaultConfig(event.target.value as Provider))}
        >
          {providers.map((id) => (
            <option key={id} value={id}>
              {id === 'off' ? t(locale, 'off') : providerNames[id]}
            </option>
          ))}
        </select>
      </label>
      {config.provider !== 'off' && (
        <>
          <p className="om-ai-note">
            {config.provider === 'ollama'
              ? t(locale, 'ollamaDisclosure')
              : t(locale, 'providerDisclosure', { provider: providerNames[config.provider] })}
          </p>
          <label className="field">
            {t(locale, 'providerAddress')}
            <input
              type="url"
              required
              value={config.baseUrl}
              onChange={(e) => change({ baseUrl: e.target.value })}
            />
          </label>
          <label className="field">
            {t(locale, 'model')}
            <input
              value={config.model}
              required
              maxLength={150}
              onChange={(e) => change({ model: e.target.value })}
            />
          </label>
          {config.provider !== 'ollama' && (
            <label className="field">
              {t(locale, 'apiKey')}
              <input
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={config.key}
                onChange={(e) => change({ key: e.target.value })}
              />
            </label>
          )}
          <label className="field">
            {t(locale, 'storeSettings')}
            <select
              value={config.remember ? 'local' : 'session'}
              onChange={(e) => change({ remember: e.target.value === 'local' })}
            >
              <option value="session">{t(locale, 'onlyThisSession')}</option>
              <option value="local">{t(locale, 'rememberInThisBrowser')}</option>
            </select>
          </label>
          {config.remember && config.provider !== 'ollama' && (
            <p className="om-ai-note">{t(locale, 'keyPrivacy')}</p>
          )}
          <div className="om-ai-actions">
            <button type="button" className="button" disabled={busy} onClick={check}>
              <Plug size={16} />
              {busy ? t(locale, 'checking') : t(locale, 'testConnection')}
            </button>
            <button type="button" className="button" onClick={forget}>
              <Trash2 size={16} />
              {t(locale, 'forgetSettings')}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="om-ai-error" role="alert">
          {errorText(error, locale)}
        </p>
      )}
      {error === 'ollama' && <OllamaHelp locale={locale} />}
      <div className="om-ai-actions">
        <button type="button" className="button primary" onClick={save}>
          {t(locale, 'saveAISettings')}
        </button>
        {notice && <span role="status">{notice}</span>}
      </div>
    </section>
  )
}
