import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

// Network fixtures must intercept provider requests in both engines.
test.use({ serviceWorkers: 'block' })

const meal = {
  meal_summary: 'Brown rice',
  items: [
    {
      name: 'Cooked short-grain rice',
      estimated_grams: 100,
      kcal: 130,
      protein_g: 2.7,
      carbs_g: 28.2,
      fat_g: 0.3,
      fiber_g: 0.4,
      confidence: 'high',
    },
  ],
  warnings: [],
}

for (const provider of ['openai', 'ollama'] as const) {
  test(
    provider + ' estimates are reviewed before saving and backups isolate the key',
    async ({ page, context, baseURL }) => {
      const appOrigin = new URL(baseURL!).origin
      const sentinel = 'local-test-' + randomUUID()
      const endpoint =
        provider === 'openai'
          ? 'https://api.openai.com/v1/chat/completions'
          : 'http://localhost:11434/v1/chat/completions'
      const external: string[] = []
      const calls: object[] = []
      let jpegData = ''
      let resumeAnalysis!: () => void
      const analysisFrame = new Promise<void>(resolve => { resumeAnalysis = resolve })
      await context.route('**/*', async (route) => {
        const req = route.request()
        const origin = new URL(req.url()).origin
        if (origin === appOrigin || !req.url().startsWith('http')) return route.continue()
        external.push(req.url())
        if (req.url() !== endpoint) return route.abort()
        const headers = {
          'Access-Control-Allow-Origin': appOrigin,
          'Access-Control-Allow-Headers': 'authorization,content-type',
          'Access-Control-Allow-Methods': 'POST,OPTIONS',
        }
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
        const body = req.postDataJSON()
        calls.push(body)
        const auth = await req.headerValue('authorization')
        expect(auth).toBe(provider === 'openai' ? 'Bearer ' + sentinel : null)
        expect(req.postData()).not.toContain(sentinel)
        const content = body.messages.at(-1).content
        if (provider === 'openai') {
          jpegData = content.find((p: { type: string }) => p.type === 'image_url').image_url.url
          expect(content[0].text).toBe('A portion of rice')
          await analysisFrame
        } else expect(content).toBe('A portion of rice')
        return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(meal) } }] }, headers })
      })
      await page.goto('/')
      await page.getByRole('button', { name: 'Start empty' }).click()
      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await page.getByRole('combobox', { name: 'AI provider', exact: true }).selectOption(provider)
      if (provider === 'openai') {
        await page.getByLabel('API key', { exact: true }).fill(sentinel)
        await page.getByRole('combobox', { name: 'Store settings', exact: true }).selectOption('local')
      }
      await page.getByRole('button', { name: 'Save AI settings' }).click()
      await expect(page.getByText('AI settings saved.')).toBeVisible()
      await page.getByRole('link', { name: 'Home', exact: true }).click()
      await page.getByRole('button', { name: 'Log with photo', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Meal', { exact: true }).selectOption('lunch')
      await dialog.getByLabel('Describe your meal').fill('A portion of rice')
      await expect(dialog.locator('input[type=file]').first()).toBeHidden()
      if (provider === 'openai') {
        // A deterministic noisy image exercises both the dimension and byte budgets.
        const original = await page.evaluate(() => {
          const canvas = document.createElement('canvas')
          canvas.width = 1600
          canvas.height = 1100
          const ctx = canvas.getContext('2d')!
          const pixels = ctx.createImageData(canvas.width, canvas.height)
          let random = 7
          for (let i = 0; i < pixels.data.length; i += 4) {
            random = (Math.imul(random, 1664525) + 1013904223) >>> 0
            pixels.data[i] = random & 255
            pixels.data[i + 1] = (random >>> 8) & 255
            pixels.data[i + 2] = (random >>> 16) & 255
            pixels.data[i + 3] = 255
          }
          ctx.putImageData(pixels, 0, 0)
          return canvas.toDataURL('image/png').split(',')[1]
        })
        const buffer = Buffer.from(original, 'base64')
        expect(buffer.byteLength).toBeGreaterThan(4_000_000)
        await dialog
          .locator('input[type=file]')
          .first()
          .setInputFiles({ name: 'lunch.png', mimeType: 'image/png', buffer })
        await expect(dialog.getByAltText('Selected photo')).toBeVisible()
      }
      expect(external).toEqual([])
      await dialog.getByRole('button', { name: 'Estimate meal', exact: true }).click()
      if (provider === 'openai') {
        try {
          await expect(dialog.locator('.scan-glass[data-analyzing=true]')).toBeInViewport()
          await expect(dialog.locator('.scan-status')).toContainText('Scanning meal')
          await expect(dialog.locator('.scan-laser')).toBeVisible()
          await page.emulateMedia({reducedMotion:'reduce'})
          await expect(dialog.locator('.scan-laser')).toBeHidden()
          await expect(dialog.locator('.scan-status')).toBeVisible()
        } finally { resumeAnalysis() }
      }
      await expect(dialog.getByRole('heading', { name: 'Review ingredients' })).toBeVisible()
      await expect(dialog.locator('.scan-laser')).toHaveCount(0)
      expect(calls).toHaveLength(1)
      if (provider === 'openai') {
        expect(jpegData).toMatch(/^data:image\/jpeg;base64,/)
        expect(Buffer.from(jpegData.split(',')[1], 'base64').length).toBeLessThan(180_000)
        const dimensions = await page.evaluate(async (data) => {
          const image = new Image()
          image.src = data
          await image.decode()
          return [image.naturalWidth, image.naturalHeight]
        }, jpegData)
        expect(Math.max(...dimensions)).toBeLessThanOrEqual(1024)
      }
      await dialog.getByLabel('Grams', { exact: true }).fill('150')
      await expect(dialog.locator('.om-ai-items summary').first()).toContainText('195 kcal')
      const grams = dialog.getByLabel('Grams', { exact: true })
      await grams.focus()
      for (
        let i = 0;
        i < 12 &&
        !(await dialog
          .locator('.om-ai-items summary')
          .first()
          .evaluate((el) => el === document.activeElement));
        i++
      )
        await page.keyboard.press('Tab')
      await expect(dialog.locator('.om-ai-items summary').first()).toBeFocused()
      await page.keyboard.press('Enter')
      await dialog.getByLabel('Protein (g)', { exact: true }).fill('5')
      await dialog.getByLabel('Protein (g)', { exact: true }).press('Tab')
      await expect(dialog.locator('.om-ai-items summary').first()).toContainText('5P')
      await dialog.getByRole('button', { name: 'Add 1 item to Lunch', exact: true }).click()
      await expect(dialog).toHaveCount(0)
  await page.locator('.diary-tools > summary').click()
      await expect(page.getByText('Cooked short-grain rice', { exact: true })).toBeVisible()
      expect(calls).toHaveLength(1)
      if (provider === 'openai') {
        await page.getByRole('link', { name: 'Settings', exact: true }).click()
        for (const [label, ext] of [
          ['Export JSON', 'json'],
          ['Export CSV', 'csv'],
          ['Export .sqlite', 'sqlite'],
        ]) {
          const ready = page.waitForEvent('download')
          await page.getByRole('button', { name: label, exact: true }).click()
          const file = await ready
          expect(file.suggestedFilename()).toBe('openmacros.' + ext)
          const bytes = await readFile((await file.path())!)
          expect(bytes.includes(Buffer.from(sentinel))).toBe(false)
          expect(bytes.includes(Buffer.from('Cooked short-grain rice'))).toBe(true)
          if (ext === 'sqlite') expect(bytes.subarray(0, 16).toString()).toBe('SQLite format 3\0')
        }
      }
      expect(new Set(external)).toEqual(new Set([endpoint]))
    },
  )
}

test('adds a missing ingredient in review and keeps the draft on backdrop clicks', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Log with photo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Try AI Demo (No API Key)' }).click()
  await dialog.getByRole('button', { name: 'Add ingredient' }).click()
  await dialog.getByLabel('Ingredient name').last().fill('Olive oil')
  await dialog.locator('summary').last().click()
  await dialog.getByLabel('Calories (kcal)').last().fill('90')
  await dialog.getByLabel('Fat (g)').last().fill('10')
  await page.mouse.click(1, 1)
  await expect(dialog.getByLabel('Ingredient name').last()).toHaveValue('Olive oil')
  await dialog.getByRole('button', { name: /Add 4 items to/ }).click()
  await page.locator('.diary-tools > summary').click()
  await expect(page.getByText('Olive oil', { exact: true })).toBeVisible()
})
