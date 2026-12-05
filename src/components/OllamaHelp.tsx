import { t } from '../i18n/strings'
import type { Locale } from '../domain/types'

export default function OllamaHelp({ locale }: { locale: Locale }) {
  const origin = window.location.origin
  return (
    <details className="om-ai-help" open>
      <summary>{t(locale, 'setOLLAMAORIGINS')}</summary>
      <p>{t(locale, 'restartOllama')}</p>
      <p>macOS / Linux</p>
      <code>{`OLLAMA_ORIGINS="${origin}" ollama serve`}</code>
      <p>Windows PowerShell</p>
      <code>{`$env:OLLAMA_ORIGINS="${origin}"\nollama serve`}</code>
    </details>
  )
}
