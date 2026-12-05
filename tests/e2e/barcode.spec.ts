import { expect, test } from '@playwright/test'
import fixture from '../unit/fixtures/off-product.json' with { type: 'json' }

// Route interception must see the provider request even in WebKit. Offline shell tests exercise the SW separately.
test.use({ serviceWorkers: 'block' })
const product = { ...fixture, product_name: 'Fixture hazelnut spread' }

test('looks up an EAN once and logs the cached product while offline', async ({ page, context }) => {
  let lookups = 0
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', (route) => {
    lookups++
    return route.fulfill({ json: { status: 1, product }, headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start empty' }).click()
  await page.locator('.diary-tools > summary').click()
  const scan = page.getByRole('button', { name: 'Scan', exact: true })
  await scan.click()
  const dialog = page.getByRole('dialog', { name: 'Log food' })
  await dialog.getByLabel('Meal', { exact: true }).selectOption('breakfast')
  await dialog.getByLabel('Barcode number').fill(product.code)
  await dialog.getByRole('button', { name: 'Look up' }).click()
  await expect(dialog.getByRole('heading', { name: product.product_name })).toBeVisible()
  await dialog.getByRole('button', { name: '50 g', exact: true }).click()
  await dialog.getByRole('button', { name: 'Add to breakfast' }).click()
  const breakfast = page.getByRole('region', { name: 'Breakfast', exact: true })
  await expect(
    breakfast.getByRole('button', { name: /Fixture hazelnut spread.*50 g.*270 kcal/ }),
  ).toBeVisible()
  expect(lookups).toBe(1)

  await context.setOffline(true)
  await scan.click()
  await dialog.getByLabel('Meal', { exact: true }).selectOption('lunch')
  await dialog.getByLabel('Barcode number').fill(product.code)
  await dialog.getByRole('button', { name: 'Look up' }).click()
  await expect(dialog.getByText(/Local cache/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Add to lunch' }).click()
  await expect(
    page
      .getByRole('region', { name: 'Lunch', exact: true })
      .getByRole('button', { name: /Fixture hazelnut spread.*539 kcal/ }),
  ).toBeVisible()
  expect(lookups).toBe(1)
})

test('releases the real video track when the scanner closes', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 120
    canvas.getContext('2d')!.fillRect(0, 0, 160, 120)
    const stream = canvas.captureStream(10)
    const state = window as typeof window & { testBarcodeStream: MediaStream }
    state.testBarcodeStream = stream
    Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: async () => stream })
    Object.defineProperty(window, 'BarcodeDetector', {
      value: class {
        detect() {
          return Promise.resolve([])
        }
      },
    })
  })
  await page.goto('/')
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('button', { name: 'Scan', exact: true }).click()
  await expect
    .poll(() =>
      page
        .locator('video')
        .evaluate(
          (video) =>
            video instanceof HTMLVideoElement &&
            video.srcObject instanceof MediaStream &&
            video.srcObject.getTracks().some((track) => track.readyState === 'live'),
        ),
    )
    .toBe(true)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const stream = (window as typeof window & { testBarcodeStream: MediaStream }).testBarcodeStream
        return stream.getTracks().map((t) => t.readyState)
      }),
    )
    .toEqual(['ended'])
})

test('software reader decodes a printed EAN from a video frame', async ({ page }) => {
  await page.route('https://world.openfoodfacts.org/api/v2/product/3017620422003.json?**', (route) =>
    route.fulfill({
      json: {
        status: 1,
        product: { product_name: 'Decoded from camera', nutriments: { 'energy-kcal_100g': 123 } },
      },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
  await page.addInitScript(() => {
    Object.defineProperty(window, 'BarcodeDetector', { value: undefined })
    Object.defineProperty(MediaDevices.prototype, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 460
        canvas.height = 200
        const context = canvas.getContext('2d')!
        // Black and white EAN-13 modules for 3017620422003, with quiet zones in the canvas.
        const modules =
          '10100011010011001001000100001010011011000110101010101110011011001101100111001011100101000010101'
        const render = () => {
          context.fillStyle = 'white'
          context.fillRect(0, 0, 460, 200)
          context.fillStyle = 'black'
          for (let i = 0; i < modules.length; i++) {
            if (modules[i] === '1') context.fillRect(40 + i * 4, 25, 4, 150)
          }
        }
        const stream = canvas.captureStream(12)
        render()
        const timer = setInterval(() => {
          if (stream.getTracks().every((track) => track.readyState === 'ended')) clearInterval(timer)
          else render()
        }, 85)
        return stream
      },
    })
  })
  await page.goto('/')
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('button', { name: 'Scan', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Decoded from camera' })).toBeVisible({ timeout: 15000 })
})
