import { RGBLuminanceSource, BinaryBitmap, HybridBinarizer, QRCodeReader } from '@zxing/library'
import { test, expect } from '@playwright/test'

test('reviews a local multi-add, saves a usual meal and previews dinner offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.diary-tools > summary').click()
  const dinner = page.getByRole('region', { name: 'Dinner', exact: true })
  await expect(page.getByText('Greek yogurt', { exact: true })).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', undefined, { timeout: 30_000 })
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Add food · Dinner' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('170 g yogurt + oats 40 g')
  await dialog.getByRole('button', { name: 'Review foods together' }).click()
  await expect(dialog.getByLabel('Amount (g)').first()).toHaveValue('170')
  await dialog.getByRole('button', { name: 'Add to dinner' }).click()
  await expect(dinner.locator('.food-line')).toHaveCount(2)
  await page.getByRole('button', { name: 'My usual meals', exact: true }).click()
  await dialog.getByRole('button', { name: 'Save from this diary · Dinner' }).click()
  await dialog.getByLabel('Meal name').fill('My oat bowl')
  await dialog.getByRole('button', { name: 'Save as a usual meal' }).click()
  await expect(dialog.getByRole('heading', { name: 'My oat bowl' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Add to dinner' }).click()
  await expect(dinner.locator('.food-line')).toHaveCount(4)
  await page.getByRole('button', { name: 'What if I have this for dinner?', exact: true }).click()
  await dialog.getByLabel('Choose a food').selectOption({ label: 'Roasted salmon' })
  await dialog.getByLabel('Amount (g)').fill('200')
  await expect(dialog.locator('table tr').nth(1).locator('td').nth(1)).not.toHaveText(
    await dialog.locator('table tr').nth(1).locator('td').first().innerText(),
  )
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dinner.locator('.food-line')).toHaveCount(4)
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await page.getByText(/Protein logged on 7 of 7 days/).click()
  await expect(page.locator('.protein-detail small').first()).toContainText('Dinner')
})

test('shares a recipe by QR link, previews the matching foods and imports the fallback file', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('link', { name: 'Foods', exact: true }).click()
  await page.getByRole('button', { name: 'Share recipe · Blueberry oat bowl' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('img', { name: 'QR code for this recipe' })).toBeVisible()
  const link = await dialog.getByLabel('Recipe link').inputValue()
  const { pixels, width } = await dialog.locator('.recipe-qr').evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement('canvas'),
      width = Math.round(image.getBoundingClientRect().width)
    canvas.width = width
    canvas.height = width
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0, width, width)
    const rgba = ctx.getImageData(0, 0, width, width).data
    return { width, pixels: Array.from({ length: width * width }, (_, i) => rgba[i * 4]) }
  })
  const source = new RGBLuminanceSource(Uint8ClampedArray.from(pixels), width, width)
  expect(new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText()).toBe(link)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.goto(link)
  await expect(dialog.getByText('In your catalog')).toHaveCount(3)
  await dialog.getByRole('button', { name: 'Import recipe' }).click()
  await expect(page.getByRole('button', { name: 'Share recipe · Blueberry oat bowl' })).toHaveCount(2)
  const row = {
    name: 'ingredient',
    brand: null,
    barcode: null,
    values: [100, 2, 10, 5, 0],
    serving: 100,
    label: '100 g',
    cooked: null,
    items: [] as number[][],
  }
  const foods = Array.from({ length: 24 }, (_, i) => ({ ...row, name: 'Test ingredient ' + i }))
  foods.push({ ...row, name: 'Dinner for many', items: foods.map((_, i) => [i, 120]) })
  await page.locator('input[type=file]').setInputFiles({
    name: 'recipe.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ openmacrosRecipe: 1, foods })),
  })
  await dialog.getByRole('button', { name: 'Import recipe' }).click()
  await page.getByRole('button', { name: 'Share recipe · Dinner for many' }).click()
  await expect(dialog.getByText(/too large for a QR/)).toBeVisible()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download recipe file' }).click()
  expect((await download).suggestedFilename()).toBe('openmacros-recipe.json')
})

test('reads a label locally, shows crops and repeats offline', async ({ page, context }) => {
  test.setTimeout(100000)
  await page.goto('/#foods')
  await page.locator('.page-head').getByRole('button', { name: 'Create food' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Food name')).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', undefined, { timeout: 30_000 })
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 460
    const ctx = c.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = 'black'
    ctx.font = '36px Arial'
    ;[
      'Nutrition per 100 g',
      'Energy 200 kcal',
      'Protein 8 g',
      'Carbohydrates 24 g',
      'Fat 6 g',
      'Fibre 2 g',
    ].forEach((line, i) => ctx.fillText(line, 40, 55 + i * 68))
    return c.toDataURL().split(',')[1]
  })
  const label = { name: 'label.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
  await dialog.locator('input[type=file]').setInputFiles(label)
  await expect(dialog.getByRole('heading', { name: 'Check the label values' })).toBeVisible({
    timeout: 30000,
  })
  await expect(dialog.locator('.ocr-value img')).toHaveCount(5)
  await dialog.getByRole('button', { name: 'Use reviewed values' }).click()
  await expect(dialog.getByLabel('Energy (kcal)', { exact: true })).toHaveValue('200')
  await context.setOffline(true)
  await dialog.locator('input[type=file]').setInputFiles(label)
  await expect(dialog.getByRole('heading', { name: 'Check the label values' })).toBeVisible({
    timeout: 30000,
  })
  await dialog.getByRole('button', { name: 'Use reviewed values' }).click()
  await dialog.getByLabel('Food name').fill('Labelled oats')
  await dialog.getByRole('button', { name: 'Save food', exact: true }).click()
  await expect(page.getByText('Labelled oats', { exact: true })).toBeVisible()
})
