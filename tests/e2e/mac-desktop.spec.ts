import { test, expect } from '@playwright/test'

test('edits a recent meal and saves activity on the selected day', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  const meal = page.locator('.recent-item').filter({ hasText: 'Roasted almonds' })
  await meal.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.detail-energy')).toContainText('209 kcal')
  await dialog.getByRole('button', { name: 'Fix results' }).click()
  await dialog.getByLabel('Grams · Roasted almonds').fill('40')
  await dialog.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(meal).toContainText('239 kcal')
  await page.getByRole('button', { name: 'Activity and water' }).click()
  await page.getByRole('button', { name: /Steps today/ }).click()
  await dialog.getByLabel('Steps today').fill('4250')
  await dialog.getByLabel('Walking (kcal)').fill('115')
  await dialog.getByLabel('Exercise (kcal)').fill('50')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.activity-cards')).toContainText('165')
  await page.reload()
  await page.getByRole('button', { name: 'Activity and water' }).click()
  await expect(page.locator('.activity-cards')).toContainText('4,250')
  await page.getByRole('button', { name: 'Previous week' }).click()
  await expect(page.locator('.activity-cards')).not.toContainText('4,250')
})

test('keeps an opted-in photo with the reviewed meal during an offline reload', async ({ page, context }) => {
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.getByRole('button', { name: 'Log with photo' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('.om-ai-demo select').selectOption('2')
  await dialog.locator('.om-ai-demo button').click()
  await expect(dialog.locator('.ingredient-tags span')).toHaveCount(4)
  const keep = dialog.getByRole('checkbox', { name: 'Save a thumbnail on this device' })
  await expect(keep).not.toBeChecked()
  await keep.check()
  await dialog.getByRole('button', { name: /Add 4 items to/ }).click()
  const recent = page.locator('.recent-item')
  await expect(recent).toHaveCount(1)
  await context.setOffline(true)
  await page.reload()
  await expect(recent.locator('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await recent.click()
  await expect(dialog.locator('.ingredient-line')).toHaveCount(4)
})

test('captures a camera frame, releases the track and opens manual review', async ({ page }) => {
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices ?? Object.defineProperty(navigator, 'mediaDevices', {
      value: {}, configurable: true,
    }).mediaDevices
    Object.defineProperty(devices, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 160
        canvas.height = 120
        const context = canvas.getContext('2d')!
        context.fillStyle = 'rgb(18, 230, 110)'
        context.fillRect(0, 0, canvas.width, canvas.height)
        const stream = canvas.captureStream(12)
        const track = stream.getVideoTracks()[0]
        Object.assign(window, { mealCameraTrack: track })
        const timer = window.setInterval(() => {
          if (track.readyState === 'ended') clearInterval(timer)
          else {
            context.fillStyle = context.fillStyle === '#12e66e' ? '#12e76e' : '#12e66e'
            context.fillRect(0, 0, 160, 120)
          }
        }, 70)
        return stream
      },
    })
  })
  await page.goto('/')
  // Test this browser's actual canvas-to-video support independently of the viewfinder.
  const canPlayCamera = await page.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true })
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    document.body.append(video)
    let timer: number | undefined
    try {
      return await Promise.race([
        video.play().then(() => video.videoWidth > 0),
        new Promise<boolean>((resolve) => { timer = window.setTimeout(() => resolve(false), 6000) }),
      ])
    } catch {
      return false
    } finally {
      clearTimeout(timer)
      stream.getTracks().forEach((track) => track.stop())
      video.srcObject = null
      video.remove()
    }
  })
  await page.getByRole('button', { name: 'Log with photo' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('video')).toHaveCSS('filter', /meal-camera/)
  if (canPlayCamera) {
    const shutter = dialog.getByRole('button', { name: 'Capture photo' })
    await expect.poll(() => dialog.locator('video').evaluate((el) => {
      const video = el as HTMLVideoElement
      return {
        canvasCapture: typeof HTMLCanvasElement.prototype.captureStream,
        media: Boolean(video.srcObject),
        playing: !video.paused,
        hasFrame: video.videoWidth > 0,
      }
    }), { timeout: 12_000 }).toEqual({ canvasCapture: 'function', media: true, playing: true, hasFrame: true })
    await shutter.click()
  } else {
    await expect(dialog.getByText('Camera unavailable.', { exact: false })).toBeVisible({ timeout: 12000 })
    const chooser = page.waitForEvent('filechooser')
    await dialog.getByRole('button', { name: 'Take photo' }).click()
    const picker = await chooser
    expect(await picker.element().getAttribute('capture')).toBe('environment')
    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!
      ctx.fillStyle = 'rgb(18, 230, 110)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await picker.setFiles({ name: 'meal.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  }
  await expect(dialog.locator('.scan-glass > img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { mealCameraTrack?: MediaStreamTrack }).mealCameraTrack?.readyState,
      ),
    )
    .toBe('ended')
  const capturedGreen = await dialog.locator('.scan-glass > img').evaluate(async (el) => {
    const img = el as HTMLImageElement
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0, 1, 1)
    return ctx.getImageData(0, 0, 1, 1).data[1]
  })
  expect(capturedGreen).toBeGreaterThan(220)
  await dialog.getByRole('button', { name: 'Review manually' }).click()
  await dialog.locator('.om-ai-name').fill('Homemade soup')
  await dialog.getByLabel('Calories (kcal)').fill('280')
  await dialog
    .getByRole('button', { name: /Add 1 item to|Add to /i })
    .last()
    .click()
  await expect(page.locator('.recent-item')).toContainText('Homemade soup')
  await expect(page.locator('.recent-item')).toContainText('280 kcal')
})

for (const failure of ['stalls', 'rejects'] as const) {
  test(`releases the camera when playback ${failure} and accepts a device photo`, async ({ page }) => {
    await page.addInitScript((failureMode) => {
      const devices = navigator.mediaDevices ?? Object.defineProperty(navigator, 'mediaDevices', {
        value: {}, configurable: true,
      }).mediaDevices
      Object.defineProperty(devices, 'getUserMedia', {
        value: async () => {
          const stream = document.createElement('canvas').captureStream()
          Object.assign(window, { mealCameraTrack: stream.getVideoTracks()[0] })
          return stream
        },
      })
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (this.srcObject instanceof MediaStream) {
          if (failureMode === 'stalls') return new Promise<void>(() => {})
          return Promise.reject(new DOMException('Playback denied', 'NotAllowedError'))
        }
        return play.call(this)
      }
    }, failure)
    await page.goto('/')
    await page.getByRole('button', { name: 'Log with photo' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Camera unavailable.', { exact: false })).toBeVisible({ timeout: 12000 })
    expect(await page.evaluate(() =>
      (window as Window & { mealCameraTrack?: MediaStreamTrack }).mealCameraTrack?.readyState,
    )).toBe('ended')
    const chooser = page.waitForEvent('filechooser')
    await dialog.getByRole('button', { name: 'Take photo' }).click()
    const picker = await chooser
    expect(await picker.element().getAttribute('capture')).toBe('environment')
    const png = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1])
    await picker.setFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
    await expect(dialog.getByAltText('Selected photo')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  })
}

test('renders a visible vintage food photo while preserving its source', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  const meal = page.locator('.recent-item').filter({ hasText: 'Grilled chicken breast' })
  await expect(meal.locator('img')).toHaveCSS('filter', /meal-camera/)
  await meal.click()
  const image = page.locator('.meal-detail img')
  await image.evaluate((el) => (el as HTMLImageElement).decode())
  const filtered = await image.screenshot()
  await image.evaluate((el) => (el.style.filter = 'none'))
  const original = await image.screenshot()
  const [printed, raw] = await page.evaluate(
    async (pictures) =>
      Promise.all(
        pictures.map(async (url) => {
          const ref = new Image()
          ref.src = url
          await ref.decode()
          const canvas = document.createElement('canvas')
          canvas.width = ref.naturalWidth
          canvas.height = ref.naturalHeight
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(ref, 0, 0)
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const tones = new Set<number>()
          for (let y = 8; y < canvas.height - 8; y += 2) {
            for (let x = 8; x < canvas.width - 8; x += 2) {
              const i = 4 * (y * canvas.width + x)
              tones.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
            }
          }
          return tones.size
        }),
      ),
    [filtered, original].map((data) => 'data:image/png;base64,' + data.toString('base64')),
  )
  expect(printed).toBeGreaterThan(18)
  expect(raw).toBeGreaterThan(printed * 5)
})

test.describe('logger loading', () => {
  test.use({ serviceWorkers: 'block' })
  test('Escape cancels the logger even while its code is still downloading', async ({ page }) => {
    const matcher = '**/assets/QuickAddSheet-*.js'
    let allowDownload!: () => void
    const release = new Promise<void>((resolve) => {
      allowDownload = resolve
    })
    await page.route(matcher, async (route) => {
      await release
      await route.continue()
    })
    await page.goto('/')
    await page.locator('.recent-empty').waitFor()
    const requested = page.waitForRequest(matcher)
    await page.keyboard.press('Control+k')
    await requested
    await page.keyboard.press('Escape')
    const finished = page.waitForResponse(matcher)
    allowDownload()
    await finished
    await page.getByRole('link', { name: 'Progress', exact: true }).click()
    await expect(page.locator('.weight-window')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test('keeps the macro readings aligned and the bottom navigation outside the scroll area', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.locator('.recent-item').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const hero = page.locator('.calorie-reading')
  await expect(hero).toHaveCSS('font-family', /Silkscreen/)
  await expect(hero).toHaveCSS('font-weight', '400')
  const cards = page.locator('.macro-card')
  await expect(cards.first().locator('strong')).toHaveCSS('font-family', /IBM Plex Mono/)
  for (const field of ['strong', '.macro-label', '.pixel-ring']) {
    const positions = await cards
      .locator(field)
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
    expect(positions).toHaveLength(3)
    expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1)
  }
  await expect(cards.first().locator('.pixel-ring > svg > path')).toHaveCount(20)
  await expect(cards.first().locator('.pixel-ring > svg > path').first()).toHaveCSS('stroke-width', '5.5px')
  const dock = page.locator('.desktop-dock')
  const lastMeal = page.locator('.recent-item').last()
  await lastMeal.scrollIntoViewIfNeeded()
  const mealRect = await lastMeal.boundingBox()
  expect(mealRect!.y + mealRect!.height).toBeLessThanOrEqual((await dock.boundingBox())!.y)
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  const stats = page.locator('.stat-grid')
  await expect(stats).toHaveAttribute('aria-busy', 'false')
  const statRect = await stats.boundingBox()
  expect(statRect!.y + statRect!.height).toBeLessThanOrEqual((await dock.boundingBox())!.y)
})

test('opens the inline energy strip and repeats a meal as a separate log', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  const energy = page.locator('.energy-window')
  await energy.click()
  await expect(energy).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.strip-content')).toContainText('1,252 kcal')
  await energy.click()
  await page.getByRole('button', { name: /Repeat meal.*Grilled chicken/ }).click()
  await expect(page.locator('.log-count')).toHaveText('LOG · 4')
  const copies = page.locator('.recent-item').filter({ hasText: 'Grilled chicken' })
  await expect(copies).toHaveCount(2)
  await copies.first().click()
  await expect(page.locator('.meal-detail .ingredient-line')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await page.getByLabel('Choose date').fill('2040-01-03')
  await expect(page.locator('.recent-empty')).toBeVisible()
  await expect(page.locator('.log-count')).toContainText('0')
})

test('remembers optional sound and suppresses effects with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#settings')
  const sounds = page.getByRole('switch', { name: 'Retro sounds' })
  await expect(sounds).not.toBeChecked()
  await sounds.check()
  await page.reload()
  await expect(sounds).toBeChecked()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await page.getByRole('button', { name: /Repeat meal.*Roasted almonds/ }).click()
  await expect(page.locator('.log-count')).toContainText('4')
  await expect(page.locator('.pixel-burst')).toHaveCount(0)
  await page.locator('.recent-item').first().click()
  await expect(page.locator('.meal-detail')).toBeVisible()
  await expect(page.locator('.zoom-rect')).toHaveCount(0)
})
