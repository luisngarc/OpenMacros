import { z } from 'zod'
import { AiMealItemSchema } from './ai/types'
import { slots } from '../domain/types'

const maxPhotoCharacters = 260_000
const photo = z
  .string()
  .max(maxPhotoCharacters)
  .refine(
    (value) =>
      value === '/images/chicken-bowl.jpg' || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
  )
const rowSchema = z.object({
  id: z.string().min(1).max(120),
  // An unfinished manual ingredient can still have an empty name.
  basis: AiMealItemSchema.extend({ name: z.string().max(120) }),
  grams: z.string().max(80),
})
const reviewSchema = z.object({
  summary: z.string().max(6000),
  warnings: z.array(z.string().max(160)).max(20),
  rows: z.array(rowSchema),
  photo: photo.optional(),
  text: z.string().max(6000).optional(),
  manual: z.boolean(),
})
const draftSchema = z.object({
  slot: z.enum(slots),
  review: reviewSchema,
  correction: z.string().max(1000),
  keepThumb: z.boolean(),
  checkedId: z.string().max(120).optional(),
})
export type ReviewRow = z.infer<typeof rowSchema>
export type Review = z.infer<typeof reviewSchema>
export type ScannerDraft = z.infer<typeof draftSchema>

const prefix = 'om.scanner-draft.v1.'
const memory = new Map<string, ScannerDraft>()

const storedPhoto = new Set<string>()
export function readDraft(date: string): ScannerDraft | undefined {
  const cached = memory.get(date)
  if (cached) return cached
  const key = prefix + date
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    if (raw.length > 2_000_000) throw Error('draft-size')
    const candidate = JSON.parse(raw)
    const separatePhoto = sessionStorage.getItem(key + '.photo')
    if (separatePhoto && candidate?.review) candidate.review.photo = separatePhoto
    // Older drafts kept the photo inside review. Both shapes use the same validation.
    const draft = draftSchema.parse(candidate)
    if (separatePhoto) storedPhoto.add(date)
    memory.set(date, draft)
    return draft
  } catch {
    clearDraft(date)
  }
}

export function writeDraft(date: string, draft: ScannerDraft) {
  const key = prefix + date
  const previous = memory.get(date)
  const { photo, ...review } = draft.review
  memory.set(date, draft)
  try {
    // Quantity edits only rewrite the small JSON record.
    if (photo !== previous?.review.photo || !storedPhoto.has(date)) {
      if (photo) sessionStorage.setItem(key + '.photo', photo)
      else sessionStorage.removeItem(key + '.photo')
      storedPhoto.add(date)
    }
    sessionStorage.setItem(key, JSON.stringify({ ...draft, review }))
  } catch {
    storedPhoto.delete(date)
    // Keep the up-to-date review in this tab when browser storage is full.
    try {
      sessionStorage.removeItem(key)
      sessionStorage.removeItem(key + '.photo')
    } catch {}
  }
}
export function clearDraft(date: string) {
  storedPhoto.delete(date)
  memory.delete(date)
  try {
    sessionStorage.removeItem(prefix + date)
    sessionStorage.removeItem(prefix + date + '.photo')
  } catch {}
}
export function clearScannerDrafts() {
  storedPhoto.clear()
  memory.clear()
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(prefix)) sessionStorage.removeItem(k)
  } catch {}
}
