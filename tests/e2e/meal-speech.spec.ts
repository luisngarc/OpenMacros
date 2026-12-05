import { test, expect } from '@playwright/test'
test.use({ serviceWorkers: 'block' })
test('keeps dictated text editable and applies a correction only to the referenced ingredient', async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'openmacros.ai.v1',
      JSON.stringify({ provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'test', key: '' }),
    )
    class Recognition {
      onresult?: (e: unknown) => void
      onend?: () => void
      start() {
        this.onresult?.({
          resultIndex: 0,
          results: [{ 0: { transcript: 'two eggs and toast' }, isFinal: true }],
        })
        setTimeout(() => this.onend?.(), 0)
      }
      abort() {}
      stop() {
        this.onend?.()
      }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition, configurable: true })
  })
  let corrected = false
  await page.route('http://localhost:11434/**', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'OPTIONS,POST',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const request = route.request().postDataJSON()
    const input = JSON.parse(request.messages[1].content)
    expect(input.ingredients).toHaveLength(3)
    expect(input.instruction).toBe('Oats were 50 g')
    corrected = true
    const item = { ...input.ingredients[1], serving_note: '#2', name: 'Oats', estimated_grams: 50, kcal: 190 }
    delete item.line
    return route.fulfill({
      headers,
      json: {
        choices: [
          {
            message: { content: JSON.stringify({ meal_summary: 'Correction', warnings: [], items: [item] }) },
          },
        ],
      },
    })
  })
  await page.goto('/?action=scan')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Dictate meal' }).click()
  await expect(dialog.getByLabel('Describe your meal')).toHaveValue('two eggs and toast')
  await dialog.getByRole('button', { name: 'Try AI Demo (No API Key)' }).click()
  const summaries = dialog.locator('.om-ai-items summary')
  const original = await summaries.allTextContents()
  await dialog.locator('.phrase-editor summary').click()
  await dialog.locator('.phrase-editor textarea').fill('Oats were 50 g')
  await dialog.getByRole('button', { name: 'Recalculate changes' }).click()
  await expect(summaries.nth(1)).toContainText('190 kcal')
  const current = await summaries.allTextContents()
  expect(current[0]).toBe(original[0])
  expect(current[2]).toBe(original[2])
  expect(corrected).toBe(true)
  await dialog.getByRole('button', { name: 'Undo correction' }).click()
  expect(await summaries.allTextContents()).toEqual(original)
})

test('reviews a spoken-style list locally and confirms unit weights before saving', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await expect(page.locator('.log-count')).toHaveText('LOG · 3')
  await page.locator('.nav-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Describe your meal').fill('two servings of Greek yogurt and three roasted almonds')
  await dialog.getByRole('button', { name: 'Review manually' }).click()
  const grams = dialog.getByLabel('Amount (g)')
  await expect(grams.nth(0)).toHaveValue('340')
  await expect(grams.nth(1)).toHaveValue('')
  await grams.nth(1).fill('4')
  await dialog.getByRole('button', { name: /^Add to / }).click()
  await expect(dialog).toHaveCount(0)
})
