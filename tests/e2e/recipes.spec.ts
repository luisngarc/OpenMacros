import { test, expect } from '@playwright/test'

test('custom per-serving food and two-ingredient recipe survive edits to the catalogue', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/')
  await page.locator('.diary-tools > summary').click()
  const add = page.getByRole('button', { name: 'Add food · Breakfast' })
  const sheet = page.getByRole('dialog')
  for (const [name, kcal, protein, carbs, fat] of [
    ['Test oats', '200', '6', '35', '4'],
    ['Test milk', '60', '3', '6', '2'],
  ]) {
    await add.click()
    await sheet.getByRole('button', { name: 'Create food', exact: true }).click()
    await sheet.getByLabel('Food name').fill(name)
    await sheet.getByLabel('Usual serving (g)').fill('50')
    await sheet.getByRole('button', { name: 'Per serving', exact: true }).click()
    for (const [label, value] of [
      ['Energy (kcal)', kcal],
      ['Protein (g)', protein],
      ['Carbs (g)', carbs],
      ['Fat (g)', fat],
    ]) {
      await sheet.getByLabel(label, { exact: true }).fill(value)
    }
    await sheet.getByRole('button', { name: 'Save food' }).click()
    await sheet.getByRole('button', { name: 'Add to breakfast' }).click()
    await expect(sheet).toHaveCount(0)
  }
  await add.click()
  await sheet.getByRole('button', { name: 'Recipes', exact: true }).click()
  await sheet.getByRole('button', { name: 'Create recipe' }).click()
  await sheet.getByLabel('Recipe name').fill('Test porridge')
  await sheet.getByLabel('Number of servings').fill('2')
  for (const name of ['Test oats', 'Test milk']) {
    await sheet.getByRole('combobox', { name: 'Ingredients', exact: true }).selectOption({ label: name })
    await sheet.getByRole('button', { name: 'Add ingredient' }).click()
  }
  await expect(sheet.getByText('130 kcal', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Save recipe' }).click()
  await sheet.getByRole('button', { name: 'Add to breakfast' }).click()
  const breakfast = page.getByRole('region', { name: 'Breakfast', exact: true })
  const entry = breakfast.getByRole('button', { name: /Test porridge.*130 kcal/ })
  await expect(entry).toBeVisible()
  await page.getByRole('link', { name: 'Foods', exact: true }).click()
  await page.getByRole('button', { name: 'Edit · Test porridge' }).click()
  await sheet.getByLabel('Number of servings').fill('1')
  await sheet.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('button', { name: 'Favorite · Test porridge' }).click()
  await page.getByRole('button', { name: 'Favorites', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit · Test porridge' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit · Test oats' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(entry).toBeVisible()
  await page.keyboard.press('Control+k')
  const search = sheet.getByRole('searchbox', { name: 'Search foods' })
  await expect(search).toBeFocused()
  await expect
    .poll(() =>
      sheet.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth + 1,
      ),
    )
    .toBe(true)
  await page.keyboard.press('Tab')
  await expect.poll(() => sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})
