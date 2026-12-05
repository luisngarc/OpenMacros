import { test, expect, type Page } from '@playwright/test'
import { localeCodes, languages } from '../../src/i18n/languages'
import french from '../../src/i18n/catalogs/fr.json' with { type: 'json' }

async function checkWidth(page: Page, description: string) {
  const overflow = await page
    .locator('.workspace-scroll')
    .evaluate((el) =>
      Math.max(
        el.scrollWidth - el.clientWidth,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
  expect(overflow, description).toBeLessThanOrEqual(1)
}

test('switches every interface language offline, preserves the diary and remembers the selection', async ({
  page,
  context,
}, info) => {
  test.setTimeout(120_000)
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await expect(page.locator('.recent-item').filter({ hasText: 'Roasted almonds' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  const nav = page.locator('.bottom-nav')
  const select = page.locator('#panel-appearanceLanguage select').first()
  for (const locale of localeCodes) {
    await nav.locator('[href="#settings"]').click()
    await expect(select.locator('option')).toHaveCount(localeCodes.length)
    await select.selectOption(locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(select.locator('option:checked')).toHaveText(languages[locale])
    await expect(page.locator('#heading-appearanceLanguage')).not.toBeEmpty()
    await checkWidth(page, locale + ' settings')
    await nav.locator('[href="#trends"]').click()
    await expect(page.locator('.weight-window')).toBeVisible()
    await checkWidth(page, locale + ' progress')
    await nav.locator('[href="#diary"]').click()
    await expect(page.locator('.recent-item').filter({ hasText: 'Roasted almonds' })).toBeVisible()
    await expect(page.locator('main')).not.toContainText('{slot}')
    await checkWidth(page, locale + ' diary')
  }
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh')
  await expect(nav.locator('[href="#diary"]')).toHaveText('首页')
  const manifest = await page
    .locator('link[rel="manifest"]')
    .evaluate(async (link: HTMLLinkElement) => (await fetch(link.href)).json())
  expect(manifest.lang).toBe('zh')
  expect(manifest.shortcuts[2]).toMatchObject({ name: '水 +250 ml', url: '/?action=water' })
  expect(manifest.share_target.action).toBe('/share-photo')
  await expect(page.locator('.recent-item').filter({ hasText: 'Roasted almonds' })).toBeVisible()
})

test.describe('French browser regional preference', () => {
  test.use({ locale: 'fr-CA' })
  test('uses the browser language on first launch and reads a French label offline after first use', async ({
    page,
    context,
  }) => {
    test.setTimeout(100_000)
    await page.goto('/#foods')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await page.locator('.page-head').getByRole('button', { name: french.createFood }).click()
    const dialog = page.getByRole('dialog')
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 900
      canvas.height = 420
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = 'black'
      ctx.font = '36px Arial'
      ;[
        'Pour 100 g',
        'Énergie 200 kcal',
        'Protéines 8 g',
        'Glucides 24 g',
        'Lipides 6 g',
        'Fibres 2 g',
      ].forEach((line, i) => ctx.fillText(line, 40, 52 + i * 62))
      return canvas.toDataURL().split(',')[1]
    })
    const label = { name: 'etiquette.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') }
    const languageFiles = () =>
      page.evaluate(async () => {
        const keys = await (await caches.open('openmacros-ocr-v7-lstm-1')).keys()
        return keys
          .map((r) => new URL(r.url).pathname.split('/').pop())
          .filter((s) => s?.endsWith('.traineddata.gz'))
          .sort()
      })
    expect(await languageFiles()).toEqual([])
    for (const offline of [false, true]) {
      await context.setOffline(offline)
      await dialog.locator('input[type=file]').setInputFiles(label)
      await expect(dialog.getByRole('heading', { name: french.reviewLabel })).toBeVisible({ timeout: 40_000 })
      await expect(dialog.locator('.ocr-value img')).toHaveCount(5)
      await expect(dialog.locator('.ocr-value input').first()).toHaveValue('200')
      await dialog.getByRole('button', { name: french.useLabel }).click()
    }
    expect(await languageFiles()).toEqual(['eng.traineddata.gz', 'fra.traineddata.gz'])
  })
})
