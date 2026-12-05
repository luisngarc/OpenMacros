CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE foods(
  id TEXT PRIMARY KEY NOT NULL, barcode TEXT UNIQUE, name TEXT NOT NULL CHECK(length(trim(name))>0), brand TEXT,
  source TEXT NOT NULL CHECK(source IN ('off','custom','recipe','ai')),
  kcal_per_100g REAL NOT NULL CHECK(kcal_per_100g >= 0),
  protein_per_100g REAL NOT NULL CHECK(protein_per_100g >= 0),
  carbs_per_100g REAL NOT NULL CHECK(carbs_per_100g >= 0),
  fat_per_100g REAL NOT NULL CHECK(fat_per_100g >= 0),
  fiber_per_100g REAL NOT NULL DEFAULT 0 CHECK(fiber_per_100g >= 0),
  sugar_per_100g REAL NOT NULL DEFAULT 0 CHECK(sugar_per_100g >= 0),
  sodium_mg_per_100g REAL NOT NULL DEFAULT 0 CHECK(sodium_mg_per_100g >= 0),
  default_serving_g REAL NOT NULL DEFAULT 100 CHECK(default_serving_g>0), default_serving_label TEXT NOT NULL DEFAULT '100 g',
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0,1)), use_count INTEGER NOT NULL DEFAULT 0 CHECK(use_count>=0),
  last_used_at TEXT, estimated_kcal INTEGER NOT NULL DEFAULT 0 CHECK(estimated_kcal IN (0,1)),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIRTUAL TABLE foods_fts USING fts5(name, brand, content='foods', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
INSERT INTO foods_fts(foods_fts,rank) VALUES('secure-delete',1);
CREATE TRIGGER foods_ai AFTER INSERT ON foods BEGIN
  INSERT INTO foods_fts(rowid,name,brand) VALUES(new.rowid,new.name,new.brand);
END;
CREATE TRIGGER foods_ad AFTER DELETE ON foods BEGIN
  INSERT INTO foods_fts(foods_fts,rowid,name,brand) VALUES('delete',old.rowid,old.name,old.brand);
END;
CREATE TRIGGER foods_au AFTER UPDATE OF name,brand ON foods BEGIN
  INSERT INTO foods_fts(foods_fts,rowid,name,brand) VALUES('delete',old.rowid,old.name,old.brand);
  INSERT INTO foods_fts(rowid,name,brand) VALUES(new.rowid,new.name,new.brand);
END;
CREATE TABLE recipe_items(
  id TEXT PRIMARY KEY NOT NULL, recipe_food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  ingredient_food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
  grams REAL NOT NULL CHECK(grams>0), CHECK(recipe_food_id <> ingredient_food_id)
);
CREATE INDEX recipe_owner ON recipe_items(recipe_food_id);
CREATE TRIGGER recipe_valid BEFORE INSERT ON recipe_items BEGIN
  SELECT RAISE(ABORT,'An ingredient must belong to a recipe')
    WHERE (SELECT source FROM foods WHERE id=new.recipe_food_id) <> 'recipe';
  SELECT RAISE(ABORT,'A recipe cannot contain itself') WHERE EXISTS(
    WITH RECURSIVE deps(id) AS (
      SELECT new.ingredient_food_id UNION SELECT r.ingredient_food_id FROM recipe_items r JOIN deps ON deps.id=r.recipe_food_id
    ) SELECT 1 FROM deps WHERE id=new.recipe_food_id
  );
END;
CREATE TABLE diary_entries(
  id TEXT PRIMARY KEY NOT NULL, date TEXT NOT NULL, meal_slot TEXT NOT NULL CHECK(meal_slot IN ('breakfast','lunch','dinner','snacks')),
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL, food_name TEXT NOT NULL, brand TEXT,
  grams REAL NOT NULL CHECK(grams>0), serving_label TEXT, kcal REAL NOT NULL CHECK(kcal>=0),
  protein_g REAL NOT NULL CHECK(protein_g>=0), carbs_g REAL NOT NULL CHECK(carbs_g>=0),
  fat_g REAL NOT NULL CHECK(fat_g>=0), fiber_g REAL NOT NULL DEFAULT 0 CHECK(fiber_g>=0),
  logged_via TEXT NOT NULL CHECK(logged_via IN ('search','barcode','ai_text','ai_photo','recipe','quick','copy')),
  created_at TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1))
);
CREATE INDEX idx_diary_date_slot ON diary_entries(date,meal_slot);
CREATE TABLE daily_targets(
  effective_from TEXT PRIMARY KEY NOT NULL, kcal_target REAL NOT NULL CHECK(kcal_target>0),
  protein_g_target REAL NOT NULL CHECK(protein_g_target>=0), carbs_g_target REAL NOT NULL CHECK(carbs_g_target>=0),
  fat_g_target REAL NOT NULL CHECK(fat_g_target>=0), fiber_g_target REAL NOT NULL DEFAULT 30 CHECK(fiber_g_target>=0),
  water_ml_target INTEGER NOT NULL DEFAULT 2500 CHECK(water_ml_target>0),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1))
);
CREATE TABLE daily_metrics(
  date TEXT PRIMARY KEY NOT NULL, water_ml INTEGER NOT NULL DEFAULT 0 CHECK(water_ml>=0),
  weight_kg REAL CHECK(weight_kg>0), notes TEXT,
  demo_water_ml INTEGER NOT NULL DEFAULT 0 CHECK(demo_water_ml>=0), demo_weight_kg REAL CHECK(demo_weight_kg>0)
);
CREATE TABLE app_settings(key TEXT PRIMARY KEY NOT NULL CHECK(key='demo'), value_json TEXT NOT NULL CHECK(value_json='true'));
INSERT INTO schema_migrations VALUES(1,CURRENT_TIMESTAMP);
PRAGMA user_version=1;
