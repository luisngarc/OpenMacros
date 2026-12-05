import { test, expect, type Locator } from '@playwright/test'

test('sets up a plan, changes the weekly budget, and exports its ticket offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Set up my plan' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Maintain weight' }).click()
  await modal.getByRole('button', { name: 'Continue' }).click()
  await modal.getByLabel('Weight (kg)').fill('70')
  await modal.getByLabel('Height (cm)').fill('170')
  await modal.getByRole('button', { name: 'Continue' }).click()
  await modal.getByLabel('Age (years)').fill('30')
  await modal.getByRole('button', { name: 'Continue' }).click()
  await expect(modal).toContainText('2,000 kcal')
  await modal.getByRole('button', { name: 'Save my plan' }).click()
  await expect(modal).toHaveCount(0)
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  const week = page.locator('section.weekly-studio')
  await week.getByText('Training days', { exact: true }).click()
  await week.getByRole('button', { name: 'Monday' }).click()
  await week.getByLabel('Training adjustment (kcal)').fill('200')
  await week.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByText('Targets saved.', { exact: false }).or(page.locator('.toast')).first(),
  ).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await week.getByRole('button', { name: 'Weekly ticket' }).click()
  await expect(modal.getByRole('img')).toBeVisible()
  const file = page.waitForEvent('download')
  await modal.getByRole('link', { name: 'Download ticket PNG' }).click()
  expect((await file).suggestedFilename()).toMatch(/OpenMacros-.*\.png$/)
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  for (const skin of ['phosphor', 'coral']) {
    await page.getByRole('combobox', { name: 'Theme', exact: true }).selectOption(skin)
    await expect(page.locator('html')).toHaveAttribute('data-skin', skin)
  }
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'coral')
})

test('receives a gallery POST offline and consumes a water shortcut once', async ({ page, context }) => {
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.goto('/?action=water')
  await page.getByRole('dialog', { name: 'Water' }).getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Activity and water' }).click()
  await expect(page.getByRole('progressbar', { name: 'Water' })).toHaveAttribute('value', '0')
  await page.goto('/?action=water')
  await page.getByRole('dialog', { name: 'Water' }).getByRole('button', { name: '+250 ml' }).click()
  await page.getByRole('button', { name: 'Activity and water' }).click()
  await expect(page.locator('.water-card')).toContainText('0.25')
  await page.reload()
  await page.getByRole('button', { name: 'Activity and water' }).click()
  await expect(page.locator('.water-card')).toContainText('0.25')
  await page.evaluate(async () => {
    const blob = await (await fetch('/images/meals/almonds.jpg')).blob()
    const form = document.createElement('form')
    form.method = 'post'
    form.enctype = 'multipart/form-data'
    form.action = '/share-photo'
    const input = document.createElement('input')
    input.type = 'file'
    input.name = 'photo'
    const dt = new DataTransfer()
    dt.items.add(new File([blob], 'almonds.jpg', { type: 'image/jpeg' }))
    input.files = dt.files
    form.append(input)
    document.body.append(form)
    form.submit()
  })
  await expect(page.getByRole('dialog').getByAltText('Selected photo')).toBeVisible()
  expect(
    await page.evaluate(async () => (await (await caches.open('om-incoming-photos-v1')).keys()).length),
  ).toBe(0)
})
async function swipe(el: Locator, dir: number) {
  await el.evaluate((node, dir) => {
    for (const [type, x] of [
      ['touchstart', 150],
      ['touchend', 150 + dir * 90],
    ] as const) {
      const touch = { clientX: x, clientY: 100 }
      node.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), {
          touches: type === 'touchstart' ? [touch] : [],
          changedTouches: [touch],
        }),
      )
    }
  }, dir)
}
test('navigates dates by touch and repeats or removes a grouped meal deliberately', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await expect(page.locator('.log-count')).toHaveText('LOG · 3')
  const date = page.getByLabel('Choose date')
  const today = await date.inputValue()
  await swipe(page.locator('[aria-busy="false"] .recents h2'), 1)
  await expect(date).not.toHaveValue(today)
  await swipe(page.locator('[aria-busy="false"] .recents h2'), -1)
  await expect(date).toHaveValue(today)
  const meal = page.locator('.recent-item').filter({ hasText: 'Roasted almonds' })
  await swipe(meal.first(), 1)
  await expect(meal).toHaveCount(2)
  await swipe(meal.first(), -1)
  const confirm = page.getByRole('dialog')
  await expect(confirm).toContainText('Roasted almonds')
  await confirm.getByRole('button', { name: 'Delete this meal' }).click()
  await expect(meal).toHaveCount(1)
  const next = await date.evaluate((el: HTMLInputElement) => {
    const d = new Date(el.value + 'T12:00Z')
    d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
  })
  await date.fill(next)
  await page.getByRole('button', { name: 'Repeat yesterday' }).click()
  await expect(page.locator('.log-count')).toContainText('3')
})

test('lights twenty arcs in order and leaves the example reticle fully clear', async ({ page }) => {
  await page.goto('/')
  await page.addStyleTag({ content: '.pixel-ring path {animation-play-state:paused!important}' })
  await page.getByRole('button', { name: 'Explore demo' }).click()
  const enteringSegments = page.locator('.energy-main .pixel-ring path[data-enter]')
  const initialEntering = await enteringSegments.count()
  const repeat = page.getByRole('button', { name: /Repeat meal.*Grilled chicken/ }).first()
  await repeat.click()
  await expect(page.locator('.log-count')).toHaveText('LOG · 4')
  await repeat.click()
  await expect(page.locator('.log-count')).toHaveText('LOG · 5')
  const arcs = page.locator('.energy-main .pixel-ring > svg > path')
  // Saving updates the ring in place. Enter this day again to exercise its opening sweep.
  await expect(enteringSegments).toHaveCount(initialEntering)
  const dateInput = page.getByLabel('Choose date')
  const original = await dateInput.inputValue()
  await dateInput.fill('2040-01-03')
  await expect(page.locator('.recent-empty')).toBeVisible()
  await dateInput.fill(original)
  await expect(page.locator('.log-count')).toHaveText('LOG · 5')
  const colors = await arcs.evaluateAll((paths) => {
    const a = paths.map((el) =>
      el.getAnimations().find((anim) => (anim as CSSAnimation).animationName === 'ring-light')!,
    )
    function frame(ms: number) {
      a.forEach((v) => (v.currentTime = ms))
      return paths.map((el) => getComputedStyle(el).stroke)
    }
    return { delays: a.map((v) => v.effect!.getTiming().delay), early: frame(125), final: frame(600) }
  })
  expect(colors.delays).toEqual(Array.from({ length: 20 }, (_, i) => i * 20))
  expect(colors.early[0]).not.toBe(colors.early[19])
  expect(new Set(colors.final).size).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await arcs.first().evaluate((el) => el.getAnimations().length)).toBe(0)
  await page.locator('.nav-add').click()
  const badge = page.locator('.scan-example span')
  await expect(badge).toBeVisible()
  const corner = await page.locator('.scan-reticle i').first().boundingBox()
  expect((await badge.boundingBox())!.x).toBeGreaterThanOrEqual(corner!.x + corner!.width + 5)
})

test('reminds a mixed diary after fourteen days and clears the reminder only after a full backup', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('om.firstUse', String(Date.now() - 15 * 86400000)))
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  const meal = page.getByRole('button', { name: /Repeat meal.*Roasted almonds/ }).first()
  await expect(meal).toBeVisible()
  await expect(page.locator('.backup-reminder')).toHaveCount(0)
  await meal.click()
  await expect(page.locator('.backup-reminder')).toBeVisible()
  await page.locator('.backup-reminder a').click()
  const panel = page.locator('#panel-dataBackups')
  await expect(panel.locator('.backup-reminder')).toBeVisible()
  for (const format of ['CSV', 'JSON']) {
    const file = page.waitForEvent('download')
    await panel.getByRole('button', { name: 'Export ' + format }).click()
    await file
    await expect(panel.locator('.backup-reminder')).toHaveCount(format === 'CSV' ? 1 : 0)
  }
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.locator('.backup-reminder')).toHaveCount(0)
})
