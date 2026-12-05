import { checkPhoto } from './compressPhoto'
import type { Locale } from '../domain/types'
import { labelLanguages } from '../i18n/ocrLanguages'
import { identifyNutrient, normalizeLabelLine, servingWord } from './labelVocabulary'

export interface LabelLine {
  text: string
  bbox: { x0: number; y0: number; x1: number; y1: number }
}
export interface LabelValue {
  index: number
  values: number[]
  line: LabelLine
}
export function readLabelLines(lines: LabelLine[], locale: Locale = 'en') {
  const found = new Map<number, LabelValue>()
  const normalized = lines.map((line) => normalizeLabelLine(line.text))
  const header = normalized.join('\n')
  const serving = header.match(
    new RegExp(servingWord.source + String.raw`[^\n\d]{0,20}(\d+(?:[.,]\d+)?)\s*g\b`, 'u'),
  )
  for (const [i, line] of lines.entries()) {
    const s = normalized[i]
    const nutrient = identifyNutrient(s, locale)
    if (!nutrient) continue
    const { index: idx, salt } = nutrient
    const tokens = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(kcal|kj|%|mg|g\b)?/g)]
      .map((m) => ({ n: Number(m[1].replace(',', '.')), unit: m[2] }))
      .filter((m) => m.unit !== '%')
    let values = tokens.filter((m) => m.unit !== 'kj').map((m) => (m.unit === 'mg' ? m.n / 1000 : m.n))
    if (idx === 6) {
      values = tokens
        .filter((m) => m.unit === 'g' || m.unit === 'mg' || /\((mg|g)\)/.test(s))
        .map((m) => (m.n * ((m.unit ?? s.match(/\((mg|g)\)/)?.[1]) === 'mg' ? 1 : 1000)) / (salt ? 2.5 : 1))
    }
    if (idx === 0) {
      if (tokens.some((m) => m.unit === 'kcal'))
        values = tokens.filter((m) => m.unit === 'kcal').map((m) => m.n)
      else if (/\bkj\b/.test(s) && !/\bkcal\b/.test(s)) continue
    }
    if (values.length && !found.has(idx)) found.set(idx, { index: idx, values, line })
  }
  const basis = /(?<!\d)100\s*g\b/u.test(header) ? '100' : servingWord.test(header) ? 'serving' : ''
  return { rows: [...found.values()], basis, serving: serving?.[1].replace(',', '.') ?? '' }
}

export async function recognizeLabel(
  file: File,
  signal: AbortSignal,
  progress: (value: number) => void,
  locale: Locale = 'en',
) {
  checkPhoto(file)
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  try {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  signal.throwIfAborted()
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const base = new URL('/ocr/v7-lstm-1/', location.origin).href
  // Finish and cache the optional downloads before spawning a worker, so a failed first download is retryable.
  const langs = labelLanguages(locale)
  await Promise.all(
    ['worker.min.js', 'tesseract-core-lstm.wasm.js', ...langs.map((code) => code + '.traineddata.gz')].map(
      async (file) => {
        const url = base + file
        if (await globalThis.caches?.match(url)) return
        const response = await fetch(url, { signal })
        if (!response.ok) throw Error('ocr-download')
        await response.arrayBuffer()
      },
    ),
  )
  signal.throwIfAborted()
  let fail!: (reason: unknown) => void
  const failure = new Promise<never>((_, reject) => {
    fail = reject
  })
  const initializing = createWorker(langs, OEM.LSTM_ONLY, {
    workerPath: base + 'worker.min.js',
    corePath: base + 'tesseract-core-lstm.wasm.js',
    langPath: base,
    workerBlobURL: false,
    logger: (m) => {
      if (!signal.aborted) progress(m.status === 'recognizing text' ? Math.round(m.progress * 100) : 0)
    },
    errorHandler: fail,
  })
  const worker = await Promise.race([initializing, failure])
  const stop = () => {
    fail(signal.reason)
    void worker.terminate()
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    await Promise.race([worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK }), failure])
    const { data } = await Promise.race([worker.recognize(canvas, {}, { blocks: true }), failure])
    const lines = data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)) ?? []
    const parsed = readLabelLines(lines, locale)
    const rows = parsed.rows.map(({ line, ...row }) => {
      const { x0, y0, x1, y1 } = line.bbox,
        crop = document.createElement('canvas')
      const x = Math.max(0, x0 - 4),
        y = Math.max(0, y0 - 4)
      crop.width = Math.max(1, Math.min(canvas.width, x1 + 4) - x)
      crop.height = Math.max(1, Math.min(canvas.height, y1 + 4) - y)
      crop.getContext('2d')!.drawImage(canvas, x, y, crop.width, crop.height, 0, 0, crop.width, crop.height)
      return { ...row, crop: crop.toDataURL(), source: line.text.trim() }
    })
    return { ...parsed, rows, photo: canvas.toDataURL('image/jpeg', 0.75) }
  } finally {
    signal.removeEventListener('abort', stop)
    await worker.terminate()
  }
}
