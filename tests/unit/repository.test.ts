import migrationV1 from '../../src/db/migrations/001_init.sql?raw'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Repository, migrate, type Sql } from '../../src/db/repository'
import { dayOffset, localDate } from '../../src/domain/nutrition'
import type { Food } from '../../src/domain/types'

const food: Food = {
  id: 'my-breakfast',
  name: 'Café oats',
  barcode: null,
  brand: 'Milling',
  source: 'custom',
  kcal_per_100g: 380,
  protein_per_100g: 12,
  carbs_per_100g: 65,
  fat_per_100g: 8,
  fiber_per_100g: 11,
  default_serving_g: 50,
  default_serving_label: 'bowl',
  is_favorite: 0,
  use_count: 0,
}

describe('SQLite repository', () => {
  let sqlite: DatabaseSync, repo: Repository, sql: Sql
  beforeEach(() => {
    sqlite = new DatabaseSync(':memory:')
    sql = {
      script: (text) => sqlite.exec(text),
      run: (text, args = []) => {
        sqlite.prepare(text).run(...args)
      },
      rows: <T>(text: string, args: (string | number | null)[] = []) =>
        sqlite.prepare(text).all(...args) as T[],
    }
    migrate(sql)
    repo = new Repository(sql, 'Test', () => new Uint8Array())
  })
  afterEach(() => sqlite.close())
  it('exports formula-like food names as text while preserving their original diary values', () => {
    const name = '＝1+1', brand = '=catalog, "label"'
    repo.log('2026-03-16', 'breakfast', [{ food: { ...food, name, brand }, grams: 100 }], 'quick')
    expect(repo.exportCsv()).toContain('"\t＝1+1","\t=catalog, ""label""","100"')
    expect(repo.day('2026-03-16').entries[0]).toMatchObject({ food_name: name, brand })
  })
  it('keeps three stable pin positions and groups an exact, atomic undo', () => {
    const date = '2026-03-16'
    repo.saveFood({ ...food, icon: 'grain' })
    const items = [
      { food_id: food.id, grams: 125 },
      { food_id: food.id, grams: 155 },
    ]
    for (const name of ['A', 'B', 'C', 'D']) repo.saveMeal(name, 'breakfast', items)
    const [a, b, c, d] = repo.habitualMeals(date).saved
    for (const meal of [a, b, c]) repo.pinMeal(meal.id, true)
    expect(() => repo.pinMeal(d.id, true)).toThrow('pins-full')
    repo.pinMeal(b.id, false)
    expect(repo.pinnedMeals().map((m) => m.pin)).toEqual([1, 3])
    repo.pinMeal(d.id, true)
    const receipt = repo.logPinned(date, d.id)
    expect(receipt).toMatchObject({ name: 'D', date, slot: 'breakfast' })
    expect(repo.pinnedMeals()[1]).toMatchObject({ id: d.id, grams: 280, icon: 'grain' })
    const backup = repo.exportJson()
    repo.importJson(backup)
    expect(repo.pinnedMeals().map((m) => m.name)).toEqual(['A', 'D', 'C'])
    repo.editEntry(receipt.entries[1].id, 100)
    expect(() => repo.undoLog(receipt)).toThrow('entry-changed')
    expect(repo.day(date).entries).toHaveLength(2)
    repo.editEntry(receipt.entries[1].id, 155)
    const other = repo.logPinned(date, d.id)
    repo.undoLog(receipt)
    expect(repo.day(date).entries.map((e) => e.id)).toEqual(other.entries.map((e) => e.id))
  })
  it('uses the icon of the first ingredient throughout a logged meal after a catalogue edit', () => {
    const date = '2026-03-16'
    repo.saveFood(food)
    const second = { ...food, id: 'milk', name: 'Milk', icon: 'milk' }
    repo.saveFood(second)
    repo.logCatalog(
      date,
      'breakfast',
      [
        { food_id: food.id, grams: 60 },
        { food_id: second.id, grams: 150 },
      ],
      'My bowl',
    )
    repo.saveFood({ ...food, name: 'Breakfast base', icon: 'grain' })
    expect(repo.day(date).entries[0]).toMatchObject({ food_name: food.name, icon: 'grain' })
    expect(repo.calendarMeals('2026-03-01', '2026-03-31')).toEqual([
      { date, name: 'My bowl', food_name: food.name, icon: 'grain' },
    ])
    expect(repo.calendarMeals('2026-02-01', '2026-02-28')).toEqual([])
  })
  it('checks the current batch before serving, supports the last partial serving and restores its stock on undo', () => {
    const date = '2026-03-16'
    repo.saveFood(food)
    const recipe = {
      ...food,
      id: 'batch',
      name: 'Lentils',
      source: 'recipe' as const,
      cooked_g: 740,
      default_serving_g: 320,
    }
    repo.saveRecipe(recipe, [{ ingredient_food_id: food.id, grams: 400 }])
    const [batch] = repo.fridge()
    const serve = (g: number, remaining = repo.batch(recipe.id)!.remaining) =>
      repo.logFromFridge(date, 'lunch', recipe.id, batch.id, g, remaining)
    serve(320)
    expect(() => serve(320, 740)).toThrow('batch-capacity')
    serve(320)
    expect(repo.fridge()[0].remaining).toBe(100)
    expect(() => serve(320)).toThrow('batch-capacity')
    const last = serve(100)
    expect(repo.fridge()).toEqual([])
    repo.undoLog(last)
    expect(repo.fridge()[0].remaining).toBe(100)
    repo.startBatch(recipe.id)
    expect(() => serve(100)).toThrow('batch-capacity')
    expect(repo.fridge()[0].remaining).toBe(740)
  })
  it('keeps known zero distinct from missing micronutrients across edits, copies and backup', () => {
    const date = '2026-03-16'
    repo.log(
      date,
      'breakfast',
      [{ food: { ...food, sugar_per_100g: 0, sodium_mg_per_100g: 300 }, grams: 50 }],
      'search',
    )
    repo.logDirect(date, 'lunch', 'Soup', 100, { kcal: 100, protein_g: 2, carbs_g: 10, fat_g: 1, fiber_g: 2 })
    const [breakfast, soup] = repo.day(date).entries
    expect(breakfast).toMatchObject({ sugar_g: 0, sodium_mg: 150 })
    expect(soup.sodium_mg).toBeNull()
    repo.editEntry(breakfast.id, 75)
    expect(repo.copyYesterday('2026-03-17')).toBe(2)
    const backup = repo.exportJson()
    repo.clear()
    repo.importJson(backup)
    expect(repo.day('2026-03-17').entries.find((e) => e.meal_slot === 'breakfast')).toMatchObject({
      sugar_g: 0,
      sodium_mg: 225,
    })
    expect(() => repo.importIfUnchanged(backup, 'older snapshot')).toThrow('local-changed')
  })
  it('applies date-effective training budgets and limits a trend adjustment to once per week', () => {
    const date = '2026-03-23'
    const base = repo.baseTargets(date)
    repo.startPlan('2026-03-01', 72, base, 0)
    repo.savePlan(date, { training_mask: 1, training_delta: 200, rest_delta: -50, goal_offset: 0 })
    expect(repo.day(date).targets.kcal_target).toBe(base.kcal_target + 200)
    expect(repo.day('2026-03-24').targets.kcal_target).toBe(base.kcal_target - 50)
    expect(repo.trends('2026-03-24', 2).map((r) => r.kcal_target)).toEqual([2400, 2150])
    expect(repo.energyReview(date).estimate).toBeNull()
    for (let i = 1; i <= 21; i++) {
      const d = dayOffset(date, -i)
      repo.weight(d, 72)
      repo.logDirect(d, 'dinner', 'Logged day', 100, {
        kcal: 1950,
        protein_g: 100,
        fat_g: 60,
        carbs_g: 215,
        fiber_g: 25,
      })
    }
    expect(repo.energyReview(date).estimate).toMatchObject({ expenditure: 1950, change: -100, kgWeek: 0 })
    repo.applyEnergyReview(date)
    expect(repo.baseTargets(date).kcal_target).toBe(2100)
    expect(() => repo.applyEnergyReview('2026-03-24')).toThrow('Review unavailable')
    expect(repo.day('2026-03-22').targets.kcal_target).toBe(2200)
  })
  it('duplicates a whole photographed meal atomically as its own group', () => {
    const day = '2026-03-16'
    repo.log(
      day,
      'lunch',
      [
        { food, grams: 44 },
        { food, grams: 28 },
      ],
      'ai_photo',
      { title: 'Lunch bowl', thumbnail: 'data:image/jpeg;base64,QQ==' },
    )
    const originals = repo.day(day).entries
    const ids = originals.map((e) => e.id)
    expect(() => repo.duplicateMeal([ids[0], 'gone'], 'Lunch bowl')).toThrow()
    expect(repo.day(day).entries).toHaveLength(2)
    repo.duplicateMeal(ids, 'Lunch bowl')
    const copies = repo.day(day).entries.filter((e) => !ids.includes(e.id))
    expect(copies).toHaveLength(2)
    expect(copies.map((e) => e.kcal)).toEqual(originals.map((e) => e.kcal))
    expect(new Set(copies.map((e) => e.capture_id)).size).toBe(1)
    expect(copies[0].capture_id).not.toBe(originals[0].capture_id)
    expect(copies[0].thumbnail).toBe(originals[0].thumbnail)
    expect(copies[0].capture_title).toBe('Lunch bowl')
  })
  it('keeps personal measures, habitual meals and batches across backup and undo', () => {
    repo.saveFood(food)
    const recipe = { ...food, id: 'cooked', source: 'recipe' as const, cooked_g: 1800 }
    repo.saveRecipe(recipe, [{ ingredient_food_id: food.id, grams: 400 }])
    repo.saveMeasure(recipe.id, 'mi bol', 185)
    const items = [
      { food_id: food.id, grams: 40 },
      { food_id: recipe.id, grams: 185 },
    ]
    for (const date of ['2026-01-01', '2026-01-02']) repo.logCatalog(date, 'breakfast', items)
    expect(repo.habitualMeals('2026-01-02').suggestions[0].days).toBe(2)
    repo.saveMeal('Breakfast', 'breakfast', items)
    expect(repo.habitualMeals('2026-01-02').suggestions).toHaveLength(0)
    const entry = repo.day('2026-01-02').entries[1]
    repo.editEntry(entry.id, 250)
    expect(repo.batch(recipe.id)?.remaining).toBe(1365)
    expect(() => repo.editEntry(entry.id, 2500)).toThrow()
    repo.removeEntry(entry.id)
    repo.restoreEntry(entry)
    const backup = repo.exportJson()
    repo.clear()
    repo.importJson(backup)
    expect(repo.measures(recipe.id)).toEqual([{ name: 'mi bol', grams: 185 }])
    expect(repo.habitualMeals('2026-01-02').saved[0].items).toHaveLength(2)
    expect(repo.batch(recipe.id)?.remaining).toBe(1430)
    repo.startBatch(recipe.id)
    expect(repo.batch(recipe.id)?.remaining).toBe(1800)
    repo.removeEntry(entry.id)
    expect(repo.batch(recipe.id)?.remaining).toBe(1800)
    expect(repo.proteinMeals('2026-01-01', '2026-01-02')).toHaveLength(2)
  })
  it('rolls back a whole meal when a saved item was removed and never revives a deleted recipe', () => {
    repo.saveFood(food)
    const recipe = { ...food, id: 'r', source: 'recipe' as const }
    repo.saveRecipe(recipe, [{ ingredient_food_id: food.id, grams: 30 }])
    repo.removeFood('r')
    expect(() =>
      repo.log(
        '2026-01-01',
        'lunch',
        [
          { food, grams: 40 },
          { food: recipe, grams: 50 },
        ],
        'search',
      ),
    ).toThrow('food-unavailable')
    expect(() =>
      repo.logCatalog('2026-01-01', 'lunch', [
        { food_id: food.id, grams: 40 },
        { food_id: 'r', grams: 20 },
      ]),
    ).toThrow('food-unavailable')
    expect(repo.day('2026-01-01').entries).toEqual([])
    expect(repo.foodById('r')).toBeNull()
  })
  it('imports a self-contained recipe, reuses matching ingredients and preserves conflicting local foods', () => {
    repo.saveFood({ ...food, barcode: '1234567890123' })
    const recipe = { ...food, id: 'recipe', source: 'recipe' as const, cooked_g: 400 }
    repo.saveRecipe(recipe, [{ ingredient_food_id: food.id, grams: 50 }])
    const bundle = repo.shareRecipe(recipe.id)
    expect(repo.previewRecipe(bundle).existing).toEqual([true, false])
    expect(repo.recipeItems(repo.importRecipe(bundle))[0].ingredient_food_id).toBe(food.id)
    repo.saveFood({ ...food, barcode: '1234567890123', kcal_per_100g: 200 })
    const imported = repo.importRecipe(bundle)
    expect(repo.foodByBarcode('1234567890123')?.kcal_per_100g).toBe(200)
    expect(repo.foodById(repo.recipeItems(imported)[0].ingredient_food_id)?.kcal_per_100g).toBe(380)
    expect(repo.batch(imported)?.remaining).toBe(400)
    expect(() => repo.importRecipe('{"openmacrosRecipe":1,"foods":[]}')).toThrow()
  })
  it('migrates once, indexes accents, brands, renames and prefix matches', () => {
    migrate(sql)
    repo.saveFood(food)
    expect(repo.search('cafe mil')[0].name).toBe(food.name)
    repo.saveFood({ ...food, name: 'Porridge' })
    expect(repo.search('cafe')).toEqual([])
    expect(repo.search('" NEAR -')).toEqual([])
    expect(repo.search('por')[0].id).toBe(food.id)
  })
  it('clamps negative water deltas, including new days and the sample week', () => {
    const date = localDate()
    repo.water(date, -250)
    expect(repo.day(date).water_ml).toBe(0)
    repo.water(date, 500)
    repo.water(date, -250)
    expect(repo.day(date).water_ml).toBe(250)
    repo.water(date, -500)
    expect(repo.day(date).water_ml).toBe(0)
    expect(() => repo.water(date, 0.1)).toThrow()
    repo.demo(true)
    const sample = repo.day(date).water_ml
    repo.water(date, -250)
    expect(repo.day(date).water_ml).toBe(Math.max(0, sample - 250))
    repo.demo(false)
    expect(repo.day(date).water_ml).toBe(0)
  })
  it('paginates both ranked and unfiltered searches and filters before limiting', () => {
    for (let i = 0; i < 65; i++)
      repo.saveFood({ ...food, id: String(i), name: 'Oats ' + i, is_favorite: Number(i === 64) })
    for (const q of ['', 'oat']) {
      const first = repo.search(q)
      const next = repo.search(q, 'all', 50)
      expect(first).toHaveLength(50)
      expect(next).toHaveLength(15)
      expect(new Set([...first, ...next].map((f) => f.id)).size).toBe(65)
      expect(repo.search(q, 'favorites').map((f) => f.id)).toEqual(['64'])
    }
    expect(repo.ingredientCatalog()).toHaveLength(65)
  })
  it('upgrades a v1 file in place, keeping snapshots and v1 backups compatible', () => {
    repo.saveFood(food)
    const old = JSON.parse(repo.exportJson())
    old.version = 1
    for (const table of ['meal_templates', 'template_items', 'recipe_batches', 'measures'])
      delete old.tables[table]
    for (const f of old.tables.foods) delete f.cooked_g
    const backup = JSON.stringify(old)
    sqlite.close()
    sqlite = new DatabaseSync(':memory:')
    sql.script(migrationV1)
    sql.run(
      'INSERT INTO foods(id,name,source,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g) VALUES(?,?,?,?,?,?,?)',
      [food.id, food.name, 'custom', 380, 12, 65, 8],
    )
    migrate(sql)
    migrate(sql)
    expect(sql.rows('SELECT version FROM schema_migrations ORDER BY version')).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
      { version: 4 },
      { version: 5 },
      { version: 6 },
    ])
    expect(repo.foodById(food.id)?.name).toBe(food.name)
    repo.importJson(backup)
    expect(repo.foodById(food.id)?.name).toBe(food.name)
  })
  it('retains historic portions and direct entries when removing catalogue foods', () => {
    const date = '2026-03-29'
    repo.log(date, 'breakfast', [{ food, grams: 80 }], 'search')
    repo.log(date, 'lunch', [{ food, grams: 125 }], 'search')
    expect(repo.lastPortion(food.id)).toBe(125)
    const recipe = { ...food, id: 'recipe', source: 'recipe' as const }
    repo.saveRecipe(recipe, [{ ingredient_food_id: food.id, grams: 100 }])
    expect(() => repo.removeFood(food.id)).toThrow('ingredient-in-use')
    repo.removeFood(recipe.id)
    repo.removeFood(food.id)
    repo.logDirect(date, 'dinner', 'Dinner out', 250, {
      kcal: 400,
      protein_g: 25,
      carbs_g: 50,
      fat_g: 11,
      fiber_g: 2,
    })
    expect(repo.search('')).toEqual([])
    expect(repo.day(date).entries.map((e) => e.food_id)).toEqual([null, null, null])
    const backup = repo.exportJson()
    repo.importJson(backup)
    expect(repo.day(date).entries.at(-1)).toMatchObject({ food_name: 'Dinner out', kcal: 400 })
    expect(repo.recordedDays(date, date)).toEqual([date])
    expect(repo.trends(date, 1)[0].entry_count).toBeGreaterThan(0)
  })
  it('counts a recorded zero-calorie item separately from an empty day', () => {
    repo.logDirect('2026-03-16', 'snacks', 'Water', 250, {
      kcal: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
    })
    expect(repo.trends('2026-03-17', 2).map((row) => [row.kcal, row.entry_count])).toEqual([
      [0, 1],
      [0, 0],
    ])
  })
  it('edits, moves through undo and copies snapshots without reading new nutrient values', () => {
    repo.log('2026-03-29', 'breakfast', [{ food, grams: 50 }], 'quick')
    repo.saveFood({ ...food, kcal_per_100g: 600 })
    const original = repo.day('2026-03-29').entries[0]
    expect(original.kcal).toBe(190)
    repo.editEntry(original.id, 100)
    repo.copyYesterday('2026-03-30', 'breakfast')
    const copied = repo.day('2026-03-30').entries[0]
    expect(copied.id).not.toBe(original.id)
    expect(copied.kcal).toBe(380)
    repo.removeEntry(copied.id)
    repo.restoreEntry(copied)
    expect(repo.day('2026-03-30').entries[0]).toMatchObject(copied)
  })
  it('duplicates a snapshot and changes meal slots without changing the source or nutrient totals', () => {
    repo.log('2026-03-29', 'breakfast', [{ food, grams: 80 }], 'quick')
    const original = repo.day('2026-03-29').entries[0]
    repo.saveFood({ ...food, name: 'Updated oats', kcal_per_100g: 200 })
    repo.duplicateEntry(original.id)
    const duplicate = repo.day('2026-03-29').entries.find((entry) => entry.id !== original.id)!
    expect(duplicate).toMatchObject({
      food_name: food.name,
      kcal: 304,
      grams: 80,
      meal_slot: 'breakfast',
      logged_via: 'copy',
    })
    repo.moveEntry(duplicate.id, 'dinner')
    const entries = repo.day('2026-03-29').entries
    expect(entries.find((e) => e.id === original.id)).toMatchObject(original)
    expect(entries.find((e) => e.id === duplicate.id)).toMatchObject({ ...duplicate, meal_slot: 'dinner' })
    expect(entries.reduce((sum, e) => sum + e.kcal, 0)).toBe(608)
    expect(() => repo.duplicateEntry('missing')).toThrow()
    expect(() => repo.moveEntry('missing', 'lunch')).toThrow()
  })
  it('rolls back a whole meal correction if another tab changed one ingredient', () => {
    const date = '2026-03-29'
    repo.log(
      date,
      'dinner',
      [
        { food, grams: 100 },
        { food, grams: 50 },
      ],
      'quick',
    )
    const [first, second] = repo.day(date).entries
    repo.editEntry(second.id, 65)
    const snapshot = repo.exportJson()
    expect(() =>
      repo.correctPortions([
        { id: first.id, grams: 40, original: first.grams },
        { id: second.id, grams: 85, original: second.grams },
      ]),
    ).toThrow('Portion changed')
    expect(repo.exportJson()).toBe(snapshot)
  })
  it('counts uninterrupted logged days, excluding future entries and water-only dates', () => {
    for (const date of ['2026-03-23', '2026-03-26', '2026-03-27', '2026-03-30']) {
      repo.log(date, 'lunch', [{ food, grams: 80 }], 'quick')
    }
    repo.water('2026-03-25', 250)
    expect(repo.streak('2026-03-24')).toBe(1)
    expect(repo.streak('2026-03-28')).toBe(2)
    expect(repo.streak('2026-03-29')).toBe(0)
    expect(repo.streak('2026-03-30')).toBe(1)
  })
  it('seeds seven dates once, then removes only example data', () => {
    const today = localDate()
    repo.log(today, 'breakfast', [{ food, grams: 30 }], 'quick')
    repo.water(today, 250)
    repo.weight(today, 65)
    const original = repo.exportJson()
    repo.demo(true)
    repo.demo(true)
    expect(repo.trends(today, 7).every((day) => day.kcal > 0 && day.weight_kg)).toBe(true)
    expect(repo.day(dayOffset(today, -7)).entries).toHaveLength(0)
    repo.demo(false)
    expect(repo.exportJson()).toBe(original)
  })
  it('restores a full validated backup atomically with relational integrity', () => {
    repo.demo(true)
    const snapshot = repo.exportJson()
    expect(repo.previewImport(snapshot).entries).toBeGreaterThan(7)
    repo.clear()
    expect(repo.status().entries).toBe(0)
    repo.importJson(snapshot)
    expect(repo.exportJson()).toBe(snapshot)
    const broken = JSON.parse(snapshot)
    broken.tables.diary_entries[0].food_id = 'missing-id'
    expect(() => repo.importJson(JSON.stringify(broken))).toThrow()
    expect(repo.exportJson()).toBe(snapshot)
    expect(() => repo.importJson('{"version":64}')).toThrow()
  })
  it('rejects unknown settings, invalid nutrition, nonrecipe owners and cycles during preview and restore', () => {
    repo.demo(true)
    const snapshot = repo.exportJson()
    for (const change of ['setting', 'macro', 'owner', 'cycle']) {
      const bad = JSON.parse(snapshot)
      if (change === 'setting')
        bad.tables.app_settings.push({ key: 'providerCredential', value_json: 'example' })
      if (change === 'macro') bad.tables.foods[0].fat_per_100g = -1
      if (change === 'owner')
        bad.tables.recipe_items[0].recipe_food_id = bad.tables.foods.find(
          (f: Food) => f.source === 'custom' && f.id !== bad.tables.recipe_items[0].ingredient_food_id,
        ).id
      if (change === 'cycle') {
        const first = bad.tables.recipe_items[0]
        bad.tables.foods.find((f: Food) => f.id === first.ingredient_food_id).source = 'recipe'
        bad.tables.recipe_items.push({
          id: 'circular',
          recipe_food_id: first.ingredient_food_id,
          ingredient_food_id: first.recipe_food_id,
          grams: 100,
        })
      }
      expect(() => repo.previewImport(JSON.stringify(bad))).toThrow()
      expect(() => repo.importJson(JSON.stringify(bad))).toThrow()
      expect(repo.exportJson()).toBe(snapshot)
    }
  })
  it('exports safe spreadsheet text and keeps an entire meal atomic on errors', () => {
    expect(() =>
      repo.log(
        '2026-03-29',
        'lunch',
        [
          { food, grams: 50 },
          { food, grams: -1 },
        ],
        'quick',
      ),
    ).toThrow()
    expect(repo.status().entries).toBe(0)
    repo.log('2026-03-29', 'lunch', [{ food: { ...food, name: '=bad,"x"' }, grams: 100 }], 'quick')
    expect(repo.exportCsv()).toContain('"\t=bad,""x"""')
  })
})
