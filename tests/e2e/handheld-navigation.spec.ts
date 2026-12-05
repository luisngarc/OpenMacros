import { test, expect } from '@playwright/test'

test('animates section changes in both directions and keeps local interactions on the same screen', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#diary')
  const main = page.getByRole('main'),
    nav = page.locator(isMobile ? '.bottom-nav' : '.side-nav')
  await expect(main).not.toHaveAttribute('data-entry', /.+/)
  await page.locator('.diary-tools > summary').click()
  await page.getByRole('link', { name: 'Foods', exact: true }).click()
  await expect(main).toHaveAttribute('data-entry', 'forward')
  await expect(main.locator('h1')).toBeFocused()
  await expect(main.locator('.route-body')).toHaveCSS('animation-name', 'mac-open')
  const original = await main.elementHandle()
  await page.getByRole('button', { name: 'Favorites', exact: true }).click()
  expect(await original!.evaluate((el) => el === document.querySelector('main'))).toBe(true)
  await nav.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(main.locator('h1')).toHaveAccessibleName('Settings')
  await page.goBack()
  await expect(main.locator('h1')).toHaveAccessibleName('Food library')
  await expect(main).toHaveAttribute('data-entry', 'back')
  await page.goForward()
  await expect(main.locator('h1')).toHaveAccessibleName('Settings')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await nav.getByRole('link', { name: 'Progress', exact: true }).click()
  await expect(main.locator('.route-body')).toHaveCSS('animation-name', 'none')
})

test('loads every tracker screen offline and focuses a settings module without changing route', async ({
  page,
  context,
  isMobile,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore demo' }).click()
  await expect(page.locator('.recent-item').first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  for (const name of ['foods', 'trends', 'settings', 'diary'] as const) {
    const nav = page.locator(isMobile ? '.bottom-nav' : '.side-nav')
    if(name==='foods'){await nav.locator('a[href="#settings"]').click();await page.getByRole('link',{name:'Foods',exact:true}).click()}
    else await nav.locator('a[href="#' + name + '"]').click()
    await page.reload()
    if (name === 'diary') expect(await page.evaluate(async () => (await fetch('/images/meals/yogurt.jpg')).ok)).toBe(true)
    await expect(page.locator('.app-shell')).toHaveAttribute('data-page', name)
    await expect(
      page
        .locator(
          { foods: '.library-row', trends: '.chart svg', settings: '.settings-card', diary: '.recent-item' }[
            name
          ]!,
        )
        .first(),
    ).toBeVisible()
    if (name === 'settings') {
      await page.locator('.service-menu button').last().click()
      await expect(page.locator('#panel-privacyNetwork')).toBeFocused()
      await expect(page).toHaveURL(/#settings$/)
    }
  }
})
