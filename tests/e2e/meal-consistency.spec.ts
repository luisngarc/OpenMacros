import { test, expect } from '@playwright/test'

test('a deleted recipe cannot be logged from a second tab', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('button', { name: 'Add food · Breakfast' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Recipes', exact: true }).click()
  await dialog.locator('.om-food-name').filter({ hasText: 'Blueberry oat bowl' }).click()
  const second = await context.newPage()
  await second.goto('/#foods')
  second.once('dialog', (d) => d.accept())
  await second.getByRole('button', { name: 'Delete · Blueberry oat bowl' }).click()
  await expect(second.getByRole('button', { name: 'Delete · Blueberry oat bowl' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Add to breakfast' }).click()
  await expect(dialog.getByRole('alert')).toContainText('no longer available')
  await second.reload()
  await expect(second.getByRole('button', { name: 'Edit · Greek yogurt' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Edit · Blueberry oat bowl' })).toHaveCount(0)
})

test('loads targets for the selected date before enabling edits', async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message) {
      if (message?.method === 'day' && message.args[0] === '2041-01-03')
        setTimeout(() => post.call(this, message, {}), 700)
      else post.call(this, message, {})
    }
  })
  await page.goto('/')
  const date = page.getByLabel('Choose date'),
    settings = page.getByRole('link', { name: 'Settings', exact: true })
  await date.fill('2040-01-01')
  await settings.click()
  const energy = page.getByLabel('Energy (kcal)', { exact: true })
  await energy.fill('3600')
  await page.getByRole('button', { name: 'Save targets' }).click()
  await expect(page.getByText('Targets saved.')).toBeVisible()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await date.fill('2030-01-01')
  await expect(page.getByTestId('remaining')).toHaveText('2,200')
  await date.fill('2041-01-03')
  await settings.click()
  await expect(energy).toHaveValue('3600')
})

test('reuses a personal measure and tracks a cooked batch across diary days', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('link', { name: 'Foods', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Edit · Blueberry oat bowl' }).click()
  await dialog.getByLabel('Cooked batch weight (g, optional)').fill('1800')
  await dialog.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  async function portion() {
    await page.getByRole('button', { name: 'Add food · Breakfast' }).click()
    await dialog.getByRole('button', { name: 'Recipes', exact: true }).click()
    await dialog.locator('.om-food-name').filter({ hasText: 'Blueberry oat bowl' }).click()
  }
  await portion()
  await dialog.getByLabel('Amount (g)').fill('185')
  await dialog.getByText('My measures', { exact: true }).click()
  await dialog.getByLabel(/Measure name/).fill('My bowl')
  await dialog.getByRole('button', { name: 'Save measure · 185 g' }).click()
  await expect(dialog.getByText('My bowl · 185 g')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add to breakfast' }).click()
  await page.getByLabel('Choose date').fill('2040-02-14')
  await expect(page.getByTestId('remaining')).toHaveText('2,200')
  await portion()
  await expect(dialog.getByText('Batch remaining · 1,615 of 1,800 g')).toBeVisible()
  await dialog.getByText('My measures', { exact: true }).click()
  await dialog.locator('details').getByRole('button', { name: '0.5×' }).click()
  await expect(dialog.getByLabel('Amount (g)')).toHaveValue('92.5')
})

test('quick add refreshes its search without reloading the same tab as an external edit', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const calls: string[] = []
    Object.assign(window, { mealCalls: calls })
    const original = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message) {
      if (message?.method) calls.push(message.method)
      original.call(this, message, {})
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('button', { name: 'Add food · Breakfast' }).click()
  const dialog = page.getByRole('dialog'),
    button = dialog.getByRole('button', { name: 'Add Greek yogurt', exact: true })
  await expect(button).toBeVisible()
  await page.evaluate(() => ((window as unknown as { mealCalls: string[] }).mealCalls.length = 0))
  await button.click()
  await expect(dialog.locator('.om-session-count')).toContainText('1')
  const calls = () => page.evaluate(() => (window as unknown as { mealCalls: string[] }).mealCalls)
  await expect.poll(calls).toContain('search')
  expect(await calls()).not.toContain('day')
  expect(await calls()).not.toContain('recordedDays')
  expect(await calls()).not.toContain('status')
})

test('opens nutrient totals with the keyboard and keeps navigation available in Spanish', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('om.locale', 'es'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Explorar demo' }).click()
  await page.setViewportSize({ width: 320, height: 780 })
  await expect(page.locator('.recent-item').first()).toBeVisible()
  await expect(page.locator('[aria-busy="true"] .macro-card.protein')).toHaveCount(0)
  const protein = page.locator('.macro-card.protein')
  await protein.focus()
  await expect(protein).toBeFocused()
  await protein.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Fibra')
  await page.keyboard.press('Escape')
  await expect(protein).toBeFocused()
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator('.desktop-dock')).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
