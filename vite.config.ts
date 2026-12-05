import english from './src/i18n/catalogs/en'
import { localeCodes, type Locale } from './src/i18n/languages'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { ocrLanguages } from './src/i18n/ocrLanguages'
const resolve = createRequire(import.meta.url).resolve
const ocrAssets = new Map([
  ['worker.min.js.LICENSE.txt', resolve('tesseract.js/dist/worker.min.js.LICENSE.txt')],
  ['tesseract-license.txt', resolve('tesseract.js/LICENSE.md')],
  ['core-license.txt', resolve('tesseract.js-core/LICENSE')],
  ['worker.min.js', resolve('tesseract.js/dist/worker.min.js')],
  ['tesseract-core-lstm.wasm.js', resolve('tesseract.js-core/tesseract-core-lstm.wasm.js')],
  ...Object.values(ocrLanguages).map(
    (lang) =>
      [
        lang + '.traineddata.gz',
        resolve('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz'),
      ] as const,
  ),
])
const ocrPrefix = 'ocr/v7-lstm-1/'
const labelAssets: Plugin = {
  name: 'local-label-reader',
  generateBundle() {
    for (const [file, path] of ocrAssets)
      this.emitFile({ type: 'asset', fileName: ocrPrefix + file, source: readFileSync(path) })
  },
  configureServer(server) {
    server.middlewares.use('/' + ocrPrefix, (req, res, next) => {
      const name = req.url?.slice(1) ?? '',
        path = ocrAssets.get(name)
      if (!path) return next()
      res.setHeader(
        'Content-Type',
        name.endsWith('.js') ? 'application/javascript' : 'application/octet-stream',
      )
      res.end(readFileSync(path))
    })
  },
}
import react from '@vitejs/plugin-react'
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa'

type InstallLabels = Record<'foodDiary' | 'appDescription' | 'foodScan' | 'barcode' | 'water', string>
function installManifest(locale: Locale, labels: InstallLabels): Partial<ManifestOptions> {
  return {
    id: '/',
    scope: '/',
    lang: locale,
    name: 'OpenMacros · ' + labels.foodDiary,
    short_name: 'OpenMacros',
    description: labels.appDescription,
    theme_color: '#ece8df',
    background_color: '#ece8df',
    shortcuts: [
      { name: labels.foodScan, url: '/?action=scan' },
      { name: labels.barcode, url: '/?action=barcode' },
      { name: labels.water + ' +250 ml', url: '/?action=water' },
    ],
    share_target: {
      action: '/share-photo',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { files: [{ name: 'photo', accept: ['image/*'] }] },
    },
    start_url: '/',
    display: 'standalone',
    icons: [
      { src: '/icons/192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  }
}

const localizedManifests: Plugin = {
  name: 'localized-install-manifests',
  generateBundle() {
    for (const locale of localeCodes) {
      if (locale === 'en') continue
      const path = new URL('./src/i18n/catalogs/' + locale + '.json', import.meta.url)
      const labels = JSON.parse(readFileSync(path, 'utf8'))
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.' + locale + '.webmanifest',
        source: JSON.stringify(installManifest(locale, labels)),
      })
    }
  },
}

const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// Two Zod documentation comments quote a Rollup annotation. Preserve actual pure-call annotations.
const zodComments: Plugin = {
  name: 'zod-documentation-comments',
  transform(code, id) {
    if (/\/zod\/v4\/core\/(regexes|util)\.js$/.test(id)) return code.replaceAll('`@__PURE__`', 'pure-call')
  },
}
export default defineConfig({
  // Each locale is consumed as one catalog. Avoid exporting every message twice.
  json: { namedExports: false, stringify: true },
  plugins: [
    react(),
    zodComments,
    labelAssets,
    localizedManifests,
    {
      name: 'offline-optional-assets',
      transformIndexHtml(_, { bundle }) {
        const reader = Object.keys(bundle ?? {}).find((file) => /^assets\/zxing-.*\.js$/.test(file))
        if (reader)
          return [
            {
              tag: 'meta',
              attrs: {
                name: 'offline-assets',
                content: '/' + reader + ' /images/chicken-bowl.jpg',
              },
            },
          ]
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,woff2,svg,png,jpg,webmanifest}'],
        // The app hosts SQLite in its own worker and disables the library's proxy VFS.
        globIgnores: [
          'ocr/**',
          '**/zxing-*.js',
          '**/chicken-bowl.jpg',
          '**/sqlite3-worker1-*.js',
          '**/sqlite3-opfs-async-proxy-*.js',
        ],
        importScripts: ['/share-target.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/ocr/v7-lstm-1/'),
            handler: 'CacheFirst',
            options: { cacheName: 'openmacros-ocr-v7-lstm-1' },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (/^\/assets\/zxing-[^/]+\.js$/.test(url.pathname) ||
                url.pathname === '/images/chicken-bowl.jpg'),
            handler: 'CacheFirst',
            options: { cacheName: 'openmacros-optional-v1', expiration: { maxEntries: 6 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      manifest: installManifest('en', english),
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        chunkFileNames: (chunk) =>
          chunk.facadeModuleId?.includes('/@zxing/browser/')
            ? 'assets/zxing-[hash].js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es', plugins: () => [zodComments] },
  server: { headers },
  preview: { headers },
})
