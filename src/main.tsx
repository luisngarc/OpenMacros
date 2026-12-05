import { createRoot } from 'react-dom/client'
import { resolveLocale } from './i18n/languages'
import { loadLocale } from './i18n/strings'
import App from './App'
import './styles/tokens.css'
import './styles/app.css'
import './styles/console.css'
import './styles/handheld.css'
import './styles/macintosh.css'

const root = createRoot(document.getElementById('root')!)
const locale = resolveLocale(localStorage.getItem('om.locale'), navigator.languages)
void loadLocale(locale).then(
  () => root.render(<App initialLocale={locale} />),
  () => root.render(<App initialLocale="en" />),
)

// Fill the optional runtime cache after the first offline shell is installed.
const optionalAssets = document.querySelector<HTMLMetaElement>('meta[name="offline-assets"]')?.content
if (optionalAssets && 'serviceWorker' in navigator) {
  function warmOfflineCache() {
    if (!navigator.onLine || !navigator.serviceWorker.controller) return
    navigator.serviceWorker.controller.postMessage({
      type: 'CACHE_URLS',
      payload: { urlsToCache: optionalAssets!.split(' ') },
    })
  }
  navigator.serviceWorker.addEventListener('controllerchange', warmOfflineCache)
  window.addEventListener('online', warmOfflineCache)
  void navigator.serviceWorker.ready.then(warmOfflineCache)
}
