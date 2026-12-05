import type { RecipeBundle } from './recipeShare'

// Positional fields keep the QR small. The downloaded file uses the named, versioned schema.
export function recipeLink(json: string) {
  const bundle = JSON.parse(json) as RecipeBundle
  const rows = bundle.foods.map((f) => [
    f.name,
    f.values,
    f.serving,
    f.label,
    f.items,
    f.cooked,
    f.brand,
    f.barcode,
  ])
  const encoded = new TextEncoder().encode(JSON.stringify(rows))
  const payload = btoa(Array.from(encoded, (b) => String.fromCharCode(b)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  return location.origin + location.pathname + '#recipe=~1.' + payload
}
export function recipeFromHash(hash: string) {
  if (hash.length > 1_400_000 || !hash.startsWith('#recipe=')) throw Error('recipe-invalid')
  const compact = hash.startsWith('#recipe=~1.')
  const payload = hash.slice(compact ? 11 : 8)
  const encoded = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
  const json = new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(encoded, (c) => c.charCodeAt(0)),
  )
  if (!compact) return json
  const rows: unknown = JSON.parse(json)
  if (!Array.isArray(rows) || rows.length > 500) throw Error('recipe-invalid')
  return JSON.stringify({
    openmacrosRecipe: 1,
    foods: rows.map((row) => {
      if (!Array.isArray(row) || row.length !== 8) throw Error('recipe-invalid')
      const [name, values, serving, label, items, cooked, brand, barcode] = row
      return { name, values, serving, label, items, cooked, brand, barcode }
    }),
  })
}
