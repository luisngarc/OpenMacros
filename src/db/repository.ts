import shortcutsMigration from './migrations/006_meal_shortcuts.sql?raw'
import plansMigration from './migrations/005_weekly_plans.sql?raw'
import { applyProfile, defaultPlan, adaptiveEstimate } from '../domain/planning'
import { proportionalTargets, weekStart } from '../domain/nutrition'
import type { WeekPlan } from '../domain/types'
import diaryCards from './migrations/004_diary_cards.sql?raw'
import mealMigration from './migrations/003_meals.sql?raw'
import { parseRecipe, densityColumns, type RecipeBundle, type SharedFood } from '../domain/recipeShare'
import indexes from './migrations/002_indexes.sql?raw'
import migration from './migrations/001_init.sql?raw'
import { diaryCsv, parseBackup, tableNames } from './exportImport'
import { dayOffset, localDate, nutritionFor } from '../domain/nutrition'
import { demoSeed, type DemoNames } from '../domain/demoSeed'
import type {
  ActivityLog,
  Day,
  Entry,
  Food,
  FoodFilter,
  Ingredient,
  MealSlot,
  Nutrition,
  Portion,
  Targets,
  Trend,
  Via,
} from '../domain/types'

export type Value = string | number | null
export interface Sql {
  script(sql: string): void
  run(sql: string, values?: Value[]): void
  rows<T>(sql: string, values?: Value[]): T[]
}
function transaction<T>(sql: Sql, fn: () => T): T {
  sql.script('BEGIN IMMEDIATE')
  try {
    const result = fn()
    sql.script('COMMIT')
    return result
  } catch (error) {
    sql.script('ROLLBACK')
    throw error
  }
}
export function migrate(sql: Sql) {
  sql.script('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON')
  const [{ user_version: version }] = sql.rows<{ user_version: number }>('PRAGMA user_version')
  if (version === 0) transaction(sql, () => sql.script(migration))
  if (version < 2) transaction(sql, () => sql.script(indexes))
  if (version < 3) transaction(sql, () => sql.script(mealMigration))
  if (version < 4) transaction(sql, () => sql.script(diaryCards))
  if (version < 5) transaction(sql, () => sql.script(plansMigration))
  if (version < 6) transaction(sql, () => sql.script(shortcutsMigration))
  else if (version !== 6) throw new Error('This diary needs a newer version of OpenMacros')
}
const defaultTargets: Targets = {
  kcal_target: 2200,
  protein_g_target: 140,
  carbs_g_target: 260,
  fat_g_target: 67,
  fiber_g_target: 30,
  water_ml_target: 2500,
}

const entryFields = [
  'id',
  'date',
  'meal_slot',
  'food_id',
  'food_name',
  'icon',
  'brand',
  'grams',
  'serving_label',
  'kcal',
  'protein_g',
  'carbs_g',
  'fat_g',
  'fiber_g',
  'sugar_g',
  'sodium_mg',
  'logged_via',
  'created_at',
  'capture_id',
  'capture_title',
  'thumbnail',
] as const
const time = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const targetFields = Object.keys(defaultTargets) as (keyof Targets)[]
function insert(sql: Sql, table: string, row: Record<string, Value>, suffix = '') {
  const cols = Object.keys(row)
  sql.run(
    'INSERT INTO ' +
      table +
      '(' +
      cols.join(',') +
      ') VALUES(' +
      cols.map(() => '?').join(',') +
      ') ' +
      suffix,
    Object.values(row),
  )
}

export class Repository {
  private sql: Sql
  private backend: string
  private bytes: () => Uint8Array
  constructor(sql: Sql, backend: string, bytes: () => Uint8Array) {
    this.sql = sql
    this.backend = backend
    this.bytes = bytes
  }

  baseTargets(date: string): Targets {
    return (
      this.sql.rows<Targets>(
        'SELECT ' +
          targetFields.join(',') +
          ' FROM daily_targets WHERE effective_from<=? ORDER BY effective_from DESC LIMIT 1',
        [date],
      )[0] ?? { ...defaultTargets }
    )
  }

  weekPlan(date: string): WeekPlan {
    return (
      this.sql.rows<WeekPlan>(
        'SELECT training_mask,training_delta,rest_delta,goal_offset FROM week_plans WHERE effective_from<=? ORDER BY effective_from DESC LIMIT 1',
        [date],
      )[0] ?? { ...defaultPlan }
    )
  }
  savePlan(date: string, plan: WeekPlan) {
    this.sql.run('INSERT OR REPLACE INTO week_plans VALUES(?,?,?,?,?)', [
      date,
      plan.training_mask,
      plan.training_delta,
      plan.rest_delta,
      plan.goal_offset,
    ])
  }
  startPlan(date: string, kg: number, targets: Targets, offset: number) {
    transaction(this.sql, () => {
      this.weight(date, kg)
      this.targets(date, targets)
      this.savePlan(date, { ...this.weekPlan(date), goal_offset: offset })
    })
  }
  day(date: string): Day {
    const base = this.baseTargets(date)
    const metrics = this.sql.rows<{ water_ml: number; weight_kg: number | null } & ActivityLog>(
      'SELECT water_ml+demo_water_ml AS water_ml, coalesce(weight_kg,demo_weight_kg) AS weight_kg, steps,steps_goal,walk_kcal,exercise_kcal FROM daily_metrics WHERE date=?',
      [date],
    )[0]
    return {
      entries: this.sql.rows<Entry>('SELECT * FROM diary_entries WHERE date=? ORDER BY created_at,rowid', [
        date,
      ]),
      activity: {
        steps: metrics?.steps ?? 0,
        steps_goal: metrics?.steps_goal ?? 10000,
        walk_kcal: metrics?.walk_kcal ?? 0,
        exercise_kcal: metrics?.exercise_kcal ?? 0,
      },
      base_targets: base,
      targets: applyProfile(base, this.weekPlan(date), date),
      water_ml: metrics?.water_ml ?? 0,
      weight_kg: metrics?.weight_kg ?? null,
    }
  }

  trends(endDate: string, days: number, includeDemo = true): Trend[] {
    if (!Number.isInteger(days) || days < 1 || days > 366) throw new Error('Invalid date range')
    const rows = this.sql.rows<Trend>(
      `WITH RECURSIVE dates(d) AS (
      SELECT date(?,?) UNION ALL SELECT date(d,'+1 day') FROM dates WHERE d < ?
    ) SELECT d AS date, count(e.id) AS entry_count, coalesce(sum(e.kcal),0) AS kcal, coalesce(sum(e.protein_g),0) AS protein_g,
      coalesce(sum(e.carbs_g),0) AS carbs_g, coalesce(sum(e.fat_g),0) AS fat_g, coalesce(sum(e.fiber_g),0) AS fiber_g,
      ${includeDemo ? 'coalesce(m.weight_kg,m.demo_weight_kg)' : 'm.weight_kg'} AS weight_kg,
      coalesce((SELECT kcal_target FROM daily_targets WHERE effective_from<=d ORDER BY effective_from DESC LIMIT 1),?) AS kcal_target,
      coalesce((SELECT carbs_g_target FROM daily_targets WHERE effective_from<=d ORDER BY effective_from DESC LIMIT 1),?) AS carbs_g_target,
      coalesce((SELECT fat_g_target FROM daily_targets WHERE effective_from<=d ORDER BY effective_from DESC LIMIT 1),?) AS fat_g_target,
      coalesce((SELECT protein_g_target FROM daily_targets WHERE effective_from<=d ORDER BY effective_from DESC LIMIT 1),?) AS protein_g_target
      FROM dates LEFT JOIN diary_entries e ON e.date=d ${includeDemo ? '' : 'AND e.is_demo=0'} LEFT JOIN daily_metrics m ON m.date=d GROUP BY d ORDER BY d`,
      [
        endDate,
        '-' + (days - 1) + ' days',
        endDate,
        defaultTargets.kcal_target,
        defaultTargets.carbs_g_target,
        defaultTargets.fat_g_target,
        defaultTargets.protein_g_target,
      ],
    )
    const plans = this.sql.rows<WeekPlan & { effective_from: string }>(
      'SELECT * FROM week_plans WHERE effective_from<=? ORDER BY effective_from',
      [endDate],
    )
    let index = 0,
      plan = defaultPlan
    return rows.map((row) => {
      while (index < plans.length && plans[index].effective_from <= row.date) plan = plans[index++]
      return {
        ...row,
        ...applyProfile(
          {
            ...defaultTargets,
            kcal_target: row.kcal_target,
            protein_g_target: row.protein_g_target,
            carbs_g_target: row.carbs_g_target!,
            fat_g_target: row.fat_g_target!,
          },
          plan,
          row.date,
        ),
      }
    })
  }

  energyReview(date: string) {
    const history = this.trends(dayOffset(date, -1), 21, false)
    const base = this.baseTargets(date)
    const plan = this.weekPlan(date)
    const reviewed = !!this.sql.rows('SELECT week FROM energy_reviews WHERE week=?', [weekStart(date)]).length
    return { estimate: adaptiveEstimate(history, base.kcal_target, plan), reviewed, base, plan }
  }
  applyEnergyReview(date: string) {
    transaction(this.sql, () => {
      const { estimate, reviewed, base } = this.energyReview(date)
      if (!estimate || reviewed || !estimate.change) throw new Error('Review unavailable')
      this.targets(date, proportionalTargets(base, base.kcal_target + estimate.change))
      this.sql.run('INSERT INTO energy_reviews VALUES(?)', [weekStart(date)])
    })
  }

  search(query: string, filter: FoodFilter = 'all', offset = 0, limit = 50): Food[] {
    const filters = {
      all: '',
      favorites: 'f.is_favorite=1',
      recipe: "f.source='recipe'",
      custom: "f.source='custom'",
    }
    if (
      !Object.hasOwn(filters, filter) ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 51
    )
      throw new Error('Invalid search page')
    const where = filters[filter] ? [filters[filter]] : []
    const args: Value[] = []
    let from = 'foods f',
      order = 'f.is_favorite DESC, f.last_used_at DESC, f.use_count DESC'
    if (query.trim()) {
      const terms = query.match(/[\p{L}\p{M}\p{N}]+/gu)
      if (!terms) return []
      from = 'foods_fts JOIN foods f ON f.rowid=foods_fts.rowid'
      where.push('foods_fts MATCH ?')
      args.push(terms.map((term) => '"' + term + '"*').join(' AND '))
      order = 'rank'
    }
    const predicate = where.length ? ' WHERE ' + where.join(' AND ') : ''
    return this.sql.rows<Food>(
      `SELECT f.* FROM ${from}${predicate} ORDER BY ${order}, f.name COLLATE NOCASE, f.id LIMIT ? OFFSET ?`,
      [...args, limit, offset],
    )
  }

  ingredientCatalog() {
    return this.sql.rows<Food>("SELECT * FROM foods WHERE source!='recipe' ORDER BY name COLLATE NOCASE, id")
  }
  recordedDays(start: string, end: string) {
    return this.sql
      .rows<{
        date: string
      }>('SELECT DISTINCT date FROM diary_entries WHERE date BETWEEN ? AND ?', [start, end])
      .map((row) => row.date)
  }
  streak(end: string) {
    const dates = this.sql.rows<{ date: string }>(
      'SELECT DISTINCT date FROM diary_entries WHERE date<=? ORDER BY date DESC',
      [end],
    )
    let expected = dates[0]?.date === end ? end : dayOffset(end, -1)
    let count = 0
    for (const row of dates) {
      if (row.date !== expected) break
      count++
      expected = dayOffset(expected, -1)
    }
    return count
  }
  weightSeries(end: string, start: string) {
    return this.sql.rows<{ date: string; kg: number }>(
      'SELECT date,coalesce(weight_kg,demo_weight_kg) AS kg FROM daily_metrics WHERE date BETWEEN ? AND ? AND coalesce(weight_kg,demo_weight_kg) IS NOT NULL ORDER BY date',
      [start, end],
    )
  }
  setActivity(date: string, activity: ActivityLog) {
    const values = [activity.steps, activity.steps_goal, activity.walk_kcal, activity.exercise_kcal]
    if (activity.steps_goal < 1 || !values.every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 1000000))
      throw new Error('Invalid activity')
    this.sql.run(
      'INSERT INTO daily_metrics(date,steps,steps_goal,walk_kcal,exercise_kcal) VALUES(?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET steps=excluded.steps,steps_goal=excluded.steps_goal,walk_kcal=excluded.walk_kcal,exercise_kcal=excluded.exercise_kcal',
      [date, ...values],
    )
  }
  correctPortions(changes: { id: string; grams: number; original: number }[]) {
    transaction(this.sql, () => {
      for (const item of [...changes].sort((a, b) => a.grams - a.original - (b.grams - b.original))) {
        const current = this.sql.rows<{ grams: number }>('SELECT grams FROM diary_entries WHERE id=?', [
          item.id,
        ])[0]
        if (!current || current.grams !== item.original || !(item.grams > 0) || !Number.isFinite(item.grams))
          throw new Error('Portion changed')
        this.editEntry(item.id, item.grams)
      }
    })
  }
  lastPortion(foodId: string): number | null {
    return (
      this.sql.rows<{ grams: number }>(
        'SELECT grams FROM diary_entries WHERE food_id=? ORDER BY is_demo, created_at DESC, rowid DESC LIMIT 1',
        [foodId],
      )[0]?.grams ?? null
    )
  }
  removeFood(id: string) {
    if (this.sql.rows('SELECT 1 FROM recipe_items WHERE ingredient_food_id=? LIMIT 1', [id]).length)
      throw new Error('ingredient-in-use')
    if (this.sql.rows('SELECT 1 FROM template_items WHERE food_id=? LIMIT 1', [id]).length)
      throw new Error('template-in-use')
    this.sql.run("DELETE FROM foods WHERE id=? AND source IN ('custom','recipe')", [id])
  }
  logDirect(date: string, slot: MealSlot, name: string, grams: number, values: Nutrition) {
    if (
      !name.trim() ||
      !Number.isFinite(grams) ||
      grams <= 0 ||
      Object.values(values).some((n) => !Number.isFinite(n) || n < 0)
    )
      throw new Error('Invalid portion')
    const id = uuid()
    insert(this.sql, 'diary_entries', {
      id,
      date,
      meal_slot: slot,
      food_id: null,
      food_name: name.trim(),
      grams,
      ...values,
      logged_via: 'quick',
      created_at: time(),
    })
    return { date, slot, name: name.trim(), entries: [{ id, grams }] }
  }
  foodById(id: string) {
    return this.sql.rows<Food>('SELECT * FROM foods WHERE id=?', [id])[0] ?? null
  }
  foodByBarcode(code: string) {
    return this.sql.rows<Food>('SELECT * FROM foods WHERE barcode=?', [code])[0] ?? null
  }

  private writeFood(f: Food, isDemo = 0, existing: 'update' | 'keep' = 'update') {
    const row: Record<string, Value> = {
      id: f.id,
      name: f.name.trim(),
      icon: f.icon ?? null,
      barcode: f.barcode,
      brand: f.brand,
      source: f.source,
      default_serving_g: f.default_serving_g,
      default_serving_label: f.default_serving_label,
      sugar_known: f.sugar_known ?? Number(f.sugar_per_100g != null),
      sodium_known: f.sodium_known ?? Number(f.sodium_mg_per_100g != null),
      sugar_per_100g: f.sugar_per_100g ?? 0,
      sodium_mg_per_100g: f.sodium_mg_per_100g ?? 0,
      estimated_kcal: f.estimated_kcal ?? 0,
      cooked_g: f.cooked_g ?? null,
    }
    for (const key of densityColumns) row[key] = f[key]
    const update = Object.keys(row)
      .filter((k) => k !== 'id')
      .map((k) => k + '=excluded.' + k)
    insert(
      this.sql,
      'foods',
      {
        ...row,
        is_demo: isDemo,
        updated_at: time(),
        is_favorite: f.is_favorite,
        use_count: f.use_count,
        last_used_at: f.last_used_at ?? null,
      },
      existing === 'keep'
        ? 'ON CONFLICT(id) DO NOTHING'
        : 'ON CONFLICT(id) DO UPDATE SET ' +
            [...update, 'updated_at=excluded.updated_at', 'is_demo=excluded.is_demo'].join(','),
    )
  }
  setFoodIcon(id: string, icon: string | null) {
    const rows = this.sql.rows('UPDATE foods SET icon=?, updated_at=? WHERE id=? RETURNING id', [
      icon,
      time(),
      id,
    ])
    if (!rows.length) throw Error('food-unavailable')
  }
  saveFood(food: Food) {
    this.writeFood(food)
  }
  favorite(id: string, enabled: boolean) {
    transaction(this.sql, () => {
      this.sql.run('UPDATE foods SET is_favorite=?, is_demo=0 WHERE id=?', [Number(enabled), id])
      this.keepIngredients(id)
    })
  }
  recipeItems(id: string) {
    return this.sql.rows<Ingredient>(
      'SELECT ingredient_food_id, grams FROM recipe_items WHERE recipe_food_id=? ORDER BY rowid',
      [id],
    )
  }
  private keepIngredients(recipeId: string) {
    this.sql.run(
      `WITH RECURSIVE deps(id) AS (
      SELECT ? UNION SELECT ingredient_food_id FROM recipe_items JOIN deps ON deps.id=recipe_food_id
    ) UPDATE foods SET is_demo=0 WHERE id IN (SELECT id FROM deps) AND is_demo=1`,
      [recipeId],
    )
  }
  saveRecipe(food: Food, items: Ingredient[], editing = false) {
    if (food.source !== 'recipe' || !items.length) throw new Error('A recipe needs ingredients')
    transaction(this.sql, () => {
      const existing = this.foodById(food.id)
      if (editing && !existing) throw new Error('food-unavailable')
      const previousItems = existing ? this.recipeItems(food.id) : []
      const changedComposition =
        items.length !== previousItems.length ||
        items.some(
          (item, i) =>
            item.ingredient_food_id !== previousItems[i]?.ingredient_food_id ||
            item.grams !== previousItems[i]?.grams,
        )
      this.writeFood(food)
      if (
        food.cooked_g &&
        (existing?.cooked_g !== food.cooked_g ||
          changedComposition ||
          densityColumns.some((k) => existing?.[k] !== food[k]))
      )
        this.startBatch(food.id)
      this.sql.run('DELETE FROM recipe_items WHERE recipe_food_id=?', [food.id])
      for (const item of items) {
        insert(this.sql, 'recipe_items', {
          id: uuid(),
          recipe_food_id: food.id,
          ingredient_food_id: item.ingredient_food_id,
          grams: item.grams,
        })
        this.keepIngredients(item.ingredient_food_id)
      }
    })
  }
  private snapshot(
    date: string,
    slot: MealSlot,
    portion: Portion,
    via: Via,
    demoId?: string,
    capture?: { id: string; title?: string; thumbnail?: string },
  ) {
    const f = portion.food
    const stamp = time()
    const id = demoId ?? uuid()
    insert(this.sql, 'diary_entries', {
      id,
      icon: f.icon ?? null,
      batch_id: !demoId && f.cooked_g ? (this.batch(f.id)?.id ?? null) : null,
      date,
      meal_slot: slot,
      food_id: f.id,
      food_name: f.name,
      brand: f.brand,
      grams: portion.grams,
      serving_label: f.default_serving_label,
      ...nutritionFor(f, portion.grams),
      sugar_g: f.sugar_known ? (f.sugar_per_100g! * portion.grams) / 100 : null,
      sodium_mg: f.sodium_known ? (f.sodium_mg_per_100g! * portion.grams) / 100 : null,
      logged_via: via,
      capture_id: capture?.id ?? null,
      capture_title: capture?.title ?? null,
      thumbnail: capture?.thumbnail ?? null,
      created_at: demoId
        ? new Date(
            date +
              'T' +
              { breakfast: '08:15', lunch: '13:10', dinner: '19:30', snacks: '16:40' }[slot] +
              ':00',
          ).toISOString()
        : stamp,
      is_demo: demoId ? 1 : 0,
    })
    if (!demoId) {
      this.sql.run('UPDATE foods SET use_count=use_count+1,last_used_at=? WHERE id=?', [stamp, f.id])
      this.keepIngredients(f.id)
    }
    return { id, grams: portion.grams }
  }
  log(
    date: string,
    slot: MealSlot,
    portions: Portion[],
    via: Via,
    metadata?: { title?: string; thumbnail?: string },
  ) {
    const capture = { id: uuid(), ...metadata }
    return transaction(this.sql, () => {
      const entries = portions.map(({ food, grams }) => {
        if (food.source === 'recipe' && !this.recipeItems(food.id).length) throw new Error('food-unavailable')
        this.writeFood(food, 0, 'keep')
        return this.snapshot(date, slot, { food: this.foodById(food.id)!, grams }, via, undefined, capture)
      })
      return { date, slot, name: metadata?.title || portions.map((p) => p.food.name).join(', '), entries }
    })
  }
  portionDetails(id: string) {
    const food = this.foodById(id)
    return {
      exists: !!food,
      measures: this.measures(id),
      batch: food?.cooked_g ? this.batch(id) : null,
      last: this.lastPortion(id),
    }
  }
  measures(foodId: string) {
    return this.sql.rows<{ name: string; grams: number }>(
      'SELECT name,grams FROM measures WHERE food_id=? ORDER BY name',
      [foodId],
    )
  }
  saveMeasure(foodId: string, name: string, grams: number) {
    transaction(this.sql, () => {
      this.sql.run(
        'INSERT INTO measures VALUES(?,?,?) ON CONFLICT(food_id,name) DO UPDATE SET grams=excluded.grams',
        [foodId, name.trim(), grams],
      )
      this.keepIngredients(foodId)
    })
  }
  startBatch(foodId: string) {
    const food = this.foodById(foodId)
    if (!food?.cooked_g || food.source !== 'recipe') throw new Error('food-unavailable')
    this.sql.run('INSERT INTO recipe_batches VALUES(?,?,?)', [uuid(), foodId, food.cooked_g])
  }
  batch(foodId: string): { id: string; total_g: number; remaining: number } | null {
    return (
      this.sql.rows<{ id: string; total_g: number; remaining: number }>(
        `SELECT b.id,b.total_g,b.total_g-coalesce((SELECT sum(grams) FROM diary_entries WHERE batch_id=b.id),0) AS remaining
      FROM recipe_batches b WHERE b.food_id=? ORDER BY b.rowid DESC LIMIT 1`,
        [foodId],
      )[0] ?? null
    )
  }
  proteinMeals(start: string, end: string) {
    return this.sql.rows<{ date: string; slot: MealSlot; protein: number }>(
      `SELECT date,meal_slot AS slot,sum(protein_g) AS protein FROM diary_entries WHERE date BETWEEN ? AND ? GROUP BY date,meal_slot HAVING protein>0 ORDER BY date DESC,min(created_at)`,
      [start, end],
    )
  }
  private catalogPortions(items: { food_id: string; grams: number }[]): Portion[] {
    if (!items.length) throw new Error('food-unavailable')
    return items.map(({ food_id, grams }) => {
      const food = this.foodById(food_id)
      if (!food || (food.source === 'recipe' && !this.recipeItems(food.id).length))
        throw new Error('food-unavailable')
      if (!Number.isFinite(grams) || grams <= 0) throw new Error('Invalid portion')
      return { food, grams }
    })
  }
  logCatalog(date: string, slot: MealSlot, items: { food_id: string; grams: number }[], title?: string) {
    return transaction(this.sql, () => this.recordCatalog(date, slot, items, title))
  }
  private recordCatalog(
    date: string,
    slot: MealSlot,
    items: { food_id: string; grams: number }[],
    title?: string,
  ) {
    const portions = this.catalogPortions(items)
    const name = title || portions.map((p) => p.food.name).join(', ')
    const capture = { id: uuid(), title: name }
    const entries = portions.map((p) =>
      this.snapshot(date, slot, p, p.food.source === 'recipe' ? 'recipe' : 'search', undefined, capture),
    )
    return { date, slot, name, entries }
  }
  undoLog(receipt: { date: string; slot: MealSlot; entries: { id: string; grams: number }[] }) {
    transaction(this.sql, () => {
      for (const item of receipt.entries) {
        const rows = this.sql.rows(
          'DELETE FROM diary_entries WHERE id=? AND date=? AND meal_slot=? AND grams=? RETURNING id',
          [item.id, receipt.date, receipt.slot, item.grams],
        )
        if (!rows.length) throw Error('entry-changed')
      }
    })
  }
  pinMeal(id: string, enabled: boolean) {
    transaction(this.sql, () => {
      const meal = this.sql.rows<{ pin: number | null }>('SELECT pin FROM meal_templates WHERE id=?', [id])[0]
      if (!meal) throw Error('food-unavailable')
      if (enabled && meal.pin === null) {
        const used = this.sql.rows<{ pin: number }>('SELECT pin FROM meal_templates WHERE pin IS NOT NULL')
        const free = [1, 2, 3].find((n) => !used.some((row) => row.pin === n))
        if (!free) throw Error('pins-full')
        this.sql.run('UPDATE meal_templates SET pin=? WHERE id=?', [free, id])
      } else if (!enabled) this.sql.run('UPDATE meal_templates SET pin=NULL WHERE id=?', [id])
    })
  }
  pinnedMeals() {
    return this.sql.rows<{
      id: string
      name: string
      slot: MealSlot
      pin: number
      grams: number
      icon: string | null
      first_name: string
      source: Food['source']
    }>(`SELECT m.id,m.name,m.slot,m.pin,
      (SELECT sum(grams) FROM template_items WHERE template_id=m.id) AS grams,f.icon,f.name AS first_name,f.source
      FROM meal_templates m JOIN foods f ON f.id=(SELECT food_id FROM template_items WHERE template_id=m.id ORDER BY rowid LIMIT 1)
      WHERE m.pin IS NOT NULL ORDER BY m.pin`)
  }
  logPinned(date: string, id: string) {
    return transaction(this.sql, () => {
      const meal = this.sql.rows<{ name: string; slot: MealSlot }>(
        'SELECT name,slot FROM meal_templates WHERE id=? AND pin IS NOT NULL',
        [id],
      )[0]
      if (!meal) throw Error('food-unavailable')
      const items = this.sql.rows<{ food_id: string; grams: number }>(
        'SELECT food_id,grams FROM template_items WHERE template_id=? ORDER BY rowid',
        [id],
      )
      return this.recordCatalog(date, meal.slot, items, meal.name)
    })
  }
  fridge() {
    return this.sql.rows<{
      id: string
      food_id: string
      name: string
      icon: string | null
      serving: number
      remaining: number
    }>(`SELECT b.id,f.id AS food_id,f.name,f.icon,f.default_serving_g AS serving,
      b.total_g-coalesce((SELECT sum(grams) FROM diary_entries WHERE batch_id=b.id),0) AS remaining
      FROM foods f JOIN recipe_batches b ON b.rowid=(SELECT max(rowid) FROM recipe_batches WHERE food_id=f.id)
      WHERE f.cooked_g IS NOT NULL AND remaining>0.000001 ORDER BY f.name COLLATE NOCASE`)
  }
  logFromFridge(
    date: string,
    slot: MealSlot,
    foodId: string,
    batchId: string,
    grams: number,
    expectedRemaining: number,
  ) {
    return transaction(this.sql, () => {
      const batch = this.batch(foodId),
        food = this.foodById(foodId)
      if (
        !food ||
        !batch ||
        batch.id !== batchId ||
        Math.abs(batch.remaining - expectedRemaining) > 0.000001 ||
        Math.abs(Math.min(food.default_serving_g, batch.remaining) - grams) > 0.000001
      )
        throw Error('batch-capacity')
      return this.recordCatalog(date, slot, [{ food_id: foodId, grams }])
    })
  }
  calendarMeals(start: string, end: string) {
    return this.sql.rows<{ date: string; name: string; food_name: string; icon: string | null }>(
      `WITH meals AS (
      SELECT date,coalesce(nullif(capture_title,''),food_name) AS name,
      first_value(food_name) OVER meal AS food_name,first_value(icon) OVER meal AS icon,
      row_number() OVER (PARTITION BY date ORDER BY created_at DESC,rowid DESC) AS priority FROM diary_entries
      WHERE date BETWEEN ? AND ?
      WINDOW meal AS (PARTITION BY date,meal_slot,coalesce(capture_id,CASE WHEN id LIKE 'demo:%' THEN 'demo' ELSE id END) ORDER BY rowid))
      SELECT date,name,food_name,icon FROM meals WHERE priority=1 ORDER BY date`,
      [start, end],
    )
  }
  saveMeal(name: string, slot: MealSlot, items: { food_id: string; grams: number }[]) {
    transaction(this.sql, () => {
      const id = uuid()
      this.sql.run('INSERT INTO meal_templates(id,name,slot) VALUES(?,?,?)', [id, name.trim(), slot])
      for (const { food, grams } of this.catalogPortions(items)) {
        this.sql.run('INSERT INTO template_items VALUES(?,?,?)', [id, food.id, grams])
        this.keepIngredients(food.id)
      }
    })
  }
  deleteMeal(id: string) {
    this.sql.run('DELETE FROM meal_templates WHERE id=?', [id])
  }
  habitualMeals(date: string) {
    type Item = { food_id: string; grams: number; name: string }
    const saved = this.sql
      .rows<{ id: string; name: string; slot: MealSlot; pin: number | null }>(
        'SELECT * FROM meal_templates ORDER BY name',
      )
      .map((row) => ({
        ...row,
        items: this.sql.rows<Item>(
          'SELECT i.food_id,i.grams,f.name FROM template_items i JOIN foods f ON f.id=i.food_id WHERE template_id=? ORDER BY i.rowid',
          [row.id],
        ),
      }))
    const records = this.sql.rows<Item & { date: string; slot: MealSlot }>(
      `SELECT e.date,e.meal_slot AS slot,e.food_id,f.name,sum(e.grams) AS grams FROM diary_entries e JOIN foods f ON f.id=e.food_id WHERE e.date BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM diary_entries d WHERE d.date=e.date AND d.meal_slot=e.meal_slot AND d.food_id IS NULL) GROUP BY e.date,e.meal_slot,e.food_id ORDER BY e.date DESC,e.meal_slot,e.food_id`,
      [dayOffset(date, -59), date],
    )
    const groups = new Map<string, typeof records>()
    for (const row of records) {
      const key = row.date + row.slot
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(row)
    }
    const signature = (slot: MealSlot, items: Item[]) =>
      JSON.stringify([slot, ...items.map((i) => i.food_id).sort()])
    const known = new Set(saved.map((s) => signature(s.slot, s.items)))
    const patterns = new Map<string, { slot: MealSlot; items: Item[]; days: number }>()
    for (const items of groups.values()) {
      if (items.length < 2) continue
      const slot = items[0].slot,
        key = signature(slot, items)
      if (known.has(key)) continue
      const pattern = patterns.get(key)
      if (pattern) pattern.days++
      else patterns.set(key, { slot, items, days: 1 })
    }
    return {
      saved,
      suggestions: [...patterns.values()]
        .filter((p) => p.days >= 2)
        .sort((a, b) => b.days - a.days)
        .slice(0, 5),
    }
  }
  shareRecipe(id: string) {
    const bundle: RecipeBundle = { openmacrosRecipe: 1, foods: [] }
    const indices = new Map<string, number>()
    const visit = (foodId: string): number => {
      const known = indices.get(foodId)
      if (known !== undefined) return known
      const f = this.foodById(foodId)
      if (!f) throw Error('food-unavailable')
      const items = this.recipeItems(f.id).map(
        (i) => [visit(i.ingredient_food_id), i.grams] as [number, number],
      )
      const index =
        bundle.foods.push({
          name: f.name,
          brand: f.brand,
          barcode: f.barcode,
          serving: f.default_serving_g,
          label: f.default_serving_label,
          values: [f.kcal_per_100g, f.protein_per_100g, f.carbs_per_100g, f.fat_per_100g, f.fiber_per_100g],
          cooked: f.cooked_g ?? null,
          items,
        }) - 1
      indices.set(f.id, index)
      return index
    }
    visit(id)
    const json = JSON.stringify(bundle)
    parseRecipe(json)
    return json
  }
  private sharedMatch(f: SharedFood) {
    if (f.items.length) return null
    const candidates = this.sql.rows<Food>(
      "SELECT * FROM foods WHERE source!='recipe' AND name=? AND brand IS ? AND barcode IS ?",
      [f.name, f.brand, f.barcode],
    )
    return candidates.find((c) => densityColumns.every((key, i) => c[key] === f.values[i])) ?? null
  }
  previewRecipe(json: string) {
    const bundle = parseRecipe(json)
    return { bundle, existing: bundle.foods.map((f) => Boolean(this.sharedMatch(f))) }
  }
  importRecipe(json: string) {
    const bundle = parseRecipe(json)
    return transaction(this.sql, () => {
      const ids: string[] = []
      for (const row of bundle.foods) {
        const matched = this.sharedMatch(row)
        if (matched) {
          this.keepIngredients(matched.id)
          ids.push(matched.id)
          continue
        }
        const [kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, fiber_per_100g] = row.values
        const f: Food = {
          id: uuid(),
          name: row.name,
          brand: row.brand,
          barcode: row.barcode && !this.foodByBarcode(row.barcode) ? row.barcode : null,
          default_serving_g: row.serving,
          default_serving_label: row.label,
          source: row.items.length ? 'recipe' : 'custom',
          cooked_g: row.items.length ? row.cooked : null,
          kcal_per_100g,
          protein_per_100g,
          carbs_per_100g,
          fat_per_100g,
          fiber_per_100g,
          is_favorite: 0,
          use_count: 0,
        }
        this.writeFood(f)
        for (const [child, grams] of row.items)
          this.sql.run('INSERT INTO recipe_items VALUES(?,?,?,?)', [uuid(), f.id, ids[child], grams])
        if (f.cooked_g) this.startBatch(f.id)
        ids.push(f.id)
      }
      return ids[ids.length - 1]
    })
  }
  editEntry(id: string, grams: number) {
    this.sql.run(
      `UPDATE diary_entries SET kcal=kcal*?/grams, protein_g=protein_g*?/grams, carbs_g=carbs_g*?/grams,
      fat_g=fat_g*?/grams, fiber_g=fiber_g*?/grams, sugar_g=sugar_g*?/grams,sodium_mg=sodium_mg*?/grams, grams=? WHERE id=?`,
      [grams, grams, grams, grams, grams, grams, grams, grams, id],
    )
  }
  removeEntry(id: string) {
    this.sql.run('DELETE FROM diary_entries WHERE id=?', [id])
  }
  restoreEntry(entry: Entry) {
    const row: Record<string, Value> = {}
    for (const key of entryFields) row[key] = entry[key] ?? null
    row.food_id = entry.food_id && this.foodById(entry.food_id) ? entry.food_id : null
    row.batch_id =
      entry.batch_id && this.sql.rows('SELECT 1 FROM recipe_batches WHERE id=?', [entry.batch_id]).length
        ? entry.batch_id
        : null
    row.is_demo = 'is_demo' in entry && entry.is_demo === 1 ? 1 : 0
    insert(this.sql, 'diary_entries', row, 'ON CONFLICT(id) DO NOTHING')
  }
  private copySnapshot(entry: Entry, date: string, capture?: { id: string; title: string }) {
    const copy: Entry = {
      ...entry,
      id: uuid(),
      capture_id: capture?.id ?? null,
      capture_title: capture?.title ?? null,
      date,
      logged_via: 'copy',
      created_at: time(),
    }
    const row: Record<string, Value> = {}
    for (const key of entryFields) row[key] = copy[key] ?? null
    row.batch_id =
      copy.food_id && this.foodById(copy.food_id)?.cooked_g ? (this.batch(copy.food_id)?.id ?? null) : null
    insert(this.sql, 'diary_entries', row)
    if (copy.food_id) this.keepIngredients(copy.food_id)
    return { id: copy.id, grams: copy.grams }
  }
  removeMeal(ids: string[]) {
    transaction(this.sql, () => {
      for (const id of ids) this.removeEntry(id)
    })
  }
  duplicateMeal(ids: string[], title: string) {
    return transaction(this.sql, () => {
      const capture = { id: uuid(), title }
      const sources = [...new Set(ids)].map(
        (id) => this.sql.rows<Entry>('SELECT * FROM diary_entries WHERE id=?', [id])[0],
      )
      const first = sources[0]
      if (!first || sources.some((e) => !e || e.date !== first.date || e.meal_slot !== first.meal_slot))
        throw Error('entry-changed')
      const entries = sources.map((e) => this.copySnapshot(e, e.date, capture))
      return { date: first.date, slot: first.meal_slot, name: title, entries }
    })
  }
  duplicateEntry(id: string) {
    return transaction(this.sql, () => {
      const entry = this.sql.rows<Entry>('SELECT * FROM diary_entries WHERE id=?', [id])[0]
      if (!entry) throw Error('entry-changed')
      return {
        date: entry.date,
        slot: entry.meal_slot,
        name: entry.food_name,
        entries: [this.copySnapshot(entry, entry.date)],
      }
    })
  }
  moveEntry(id: string, slot: MealSlot) {
    const moved = this.sql.rows('UPDATE diary_entries SET meal_slot=? WHERE id=? RETURNING id', [slot, id])
    if (!moved.length) throw new Error('Diary entry no longer exists')
  }
  copyYesterday(date: string, slot?: MealSlot) {
    return transaction(this.sql, () => {
      const entries = this.sql.rows<Entry>(
        'SELECT * FROM diary_entries WHERE date=? AND (? IS NULL OR meal_slot=?) ORDER BY created_at,rowid',
        [dayOffset(date, -1), slot ?? null, slot ?? null],
      )
      const groups = new Map<string, string>()
      for (const entry of entries) {
        const key = entry.capture_id ?? (entry.id.startsWith('demo:') ? entry.meal_slot : entry.id)
        if (!groups.has(key)) groups.set(key, uuid())
        this.copySnapshot(entry, date, { id: groups.get(key)!, title: entry.capture_title ?? '' })
      }
      return entries.length
    })
  }
  water(date: string, delta: number) {
    if (!Number.isSafeInteger(delta)) throw new Error('Invalid water amount')
    if (delta === 0) return
    this.sql.run(
      `INSERT INTO daily_metrics(date,water_ml)
       SELECT ?, max(0,?) WHERE ?>0 OR EXISTS(SELECT 1 FROM daily_metrics WHERE date=? AND water_ml+demo_water_ml>0)
       ON CONFLICT(date) DO UPDATE SET water_ml=max(0,water_ml+?),
       demo_water_ml=max(0,demo_water_ml+min(0,water_ml+?))`,
      [date, delta, delta, date, delta, delta],
    )
  }
  weight(date: string, kg: number) {
    this.sql.run(
      'INSERT INTO daily_metrics(date,weight_kg) VALUES(?,?) ON CONFLICT(date) DO UPDATE SET weight_kg=excluded.weight_kg',
      [date, kg],
    )
  }
  targets(date: string, targets: Targets) {
    const row: Record<string, Value> = { effective_from: date }
    for (const key of targetFields) row[key] = targets[key]
    insert(
      this.sql,
      'daily_targets',
      row,
      'ON CONFLICT(effective_from) DO UPDATE SET is_demo=0,' +
        targetFields.map((k) => k + '=excluded.' + k).join(','),
    )
  }
  demo(enabled: boolean, names?: DemoNames) {
    transaction(this.sql, () => {
      const active = this.sql.rows("SELECT 1 FROM app_settings WHERE key='demo'").length > 0
      if (enabled === active) return
      if (!enabled) {
        this.sql.script(`DELETE FROM diary_entries WHERE is_demo=1;
          DELETE FROM recipe_items WHERE recipe_food_id IN (SELECT id FROM foods WHERE is_demo=1);
          DELETE FROM foods WHERE is_demo=1; DELETE FROM daily_targets WHERE is_demo=1;
          DELETE FROM daily_metrics WHERE demo_weight_kg IS NOT NULL AND weight_kg IS NULL AND water_ml=0 AND steps=0 AND steps_goal=10000 AND walk_kcal=0 AND exercise_kcal=0 AND notes IS NULL;
          UPDATE daily_metrics SET demo_weight_kg=NULL, demo_water_ml=0 WHERE demo_weight_kg IS NOT NULL;
          DELETE FROM app_settings WHERE key='demo'`)
        return
      }
      const seed = demoSeed(localDate(), names)
      for (const f of seed.foods) this.writeFood(f, 1, 'keep')
      if (!this.recipeItems(seed.recipe.id).length) {
        for (const item of seed.ingredients)
          insert(this.sql, 'recipe_items', {
            id: 'demo:ingredient:' + item.ingredient_food_id,
            recipe_food_id: seed.recipe.id,
            ...item,
          })
      }
      for (const { date, meals, weight, water } of seed.days) {
        meals.forEach(({ slot, food, grams }, i) =>
          this.snapshot(date, slot, { food, grams }, 'quick', 'demo:' + date + ':' + i),
        )
        this.sql.run(
          `INSERT INTO daily_metrics(date,demo_weight_kg,demo_water_ml) VALUES(?,?,?)
          ON CONFLICT(date) DO UPDATE SET demo_weight_kg=excluded.demo_weight_kg,demo_water_ml=excluded.demo_water_ml`,
          [date, weight, water],
        )
      }
      if (!this.sql.rows('SELECT 1 FROM daily_targets LIMIT 1').length) {
        insert(this.sql, 'daily_targets', {
          ...defaultTargets,
          effective_from: seed.days[0].date,
          is_demo: 1,
        })
      }
      this.sql.run("INSERT INTO app_settings VALUES('demo','true')")
    })
  }
  status() {
    const { entries, demo, bytes, firstPersonalDate } = this.sql.rows<{
      entries: number
      demo: number
      bytes: number
      firstPersonalDate: string | null
    }>(`SELECT
      (SELECT min(date) FROM (
        SELECT min(date) AS date FROM diary_entries WHERE is_demo=0
        UNION ALL SELECT min(date) FROM daily_metrics WHERE weight_kg IS NOT NULL OR water_ml>0 OR steps>0 OR walk_kcal>0 OR exercise_kcal>0
        UNION ALL SELECT min(effective_from) FROM week_plans
      )) AS firstPersonalDate,
      (SELECT count(*) FROM diary_entries) AS entries, EXISTS(SELECT 1 FROM app_settings WHERE key='demo') AS demo,
      (SELECT page_count FROM pragma_page_count)*(SELECT page_size FROM pragma_page_size) AS bytes`)[0]
    return { backend: this.backend, entries, demo: Boolean(demo), bytes, firstPersonalDate }
  }
  exportJson() {
    const tables = Object.fromEntries(
      tableNames.map((name) => [name, this.sql.rows('SELECT * FROM ' + name + ' ORDER BY rowid')]),
    )
    return JSON.stringify({ version: 5, tables })
  }
  exportCsv() {
    return diaryCsv(this.sql.rows<Entry>('SELECT * FROM diary_entries ORDER BY date,created_at,rowid'))
  }
  exportSqlite() {
    return this.bytes()
  }
  private empty() {
    for (const table of [...tableNames].reverse()) this.sql.run('DELETE FROM ' + table)
  }
  clear() {
    transaction(this.sql, () => this.empty())
  }
  private restore(backup: ReturnType<typeof parseBackup>) {
    this.empty()
    for (const table of tableNames) for (const row of backup.tables[table]) insert(this.sql, table, row)
  }
  previewImport(json: string) {
    const backup = parseBackup(json)
    this.sql.script('SAVEPOINT preview')
    try {
      this.restore(backup)
    } finally {
      this.sql.script('ROLLBACK TO preview; RELEASE preview')
    }
    return { foods: backup.tables.foods.length, entries: backup.tables.diary_entries.length }
  }
  importIfUnchanged(json: string, expected: string) {
    const backup = parseBackup(json)
    return transaction(this.sql, () => {
      if (this.exportJson() !== expected) throw new Error('local-changed')
      this.restore(backup)
      return this.exportJson()
    })
  }
  importJson(json: string) {
    const backup = parseBackup(json)
    transaction(this.sql, () => this.restore(backup))
  }
}
