ALTER TABLE foods ADD COLUMN cooked_g REAL CHECK(cooked_g > 0);

CREATE TABLE recipe_batches(
  id TEXT PRIMARY KEY NOT NULL,
  food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  total_g REAL NOT NULL CHECK(total_g > 0)
);
CREATE INDEX batches_food ON recipe_batches(food_id);
ALTER TABLE diary_entries ADD COLUMN batch_id TEXT REFERENCES recipe_batches(id) ON DELETE SET NULL;
CREATE INDEX entries_batch ON diary_entries(batch_id) WHERE batch_id IS NOT NULL;

-- The diary is the consumption ledger. Editing, removing or restoring a portion updates stock.
CREATE TRIGGER batch_insert BEFORE INSERT ON diary_entries WHEN new.batch_id IS NOT NULL BEGIN
  SELECT RAISE(ABORT,'batch-capacity') WHERE NOT EXISTS(
    SELECT 1 FROM recipe_batches
    WHERE id = new.batch_id AND food_id = new.food_id
      AND total_g + 0.000001 >= new.grams + coalesce(
        (SELECT sum(grams) FROM diary_entries WHERE batch_id = new.batch_id), 0
      )
  );
END;

CREATE TRIGGER batch_update BEFORE UPDATE OF grams,batch_id ON diary_entries WHEN new.batch_id IS NOT NULL BEGIN
  SELECT RAISE(ABORT,'batch-capacity') WHERE NOT EXISTS(
    SELECT 1 FROM recipe_batches
    WHERE id = new.batch_id AND food_id = new.food_id
      AND total_g + 0.000001 >= new.grams + coalesce(
        (SELECT sum(grams) FROM diary_entries WHERE batch_id = new.batch_id AND id != old.id), 0
      )
  );
END;

CREATE TABLE measures(
  food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  grams REAL NOT NULL CHECK(grams > 0),
  PRIMARY KEY(food_id, name)
);
CREATE TABLE meal_templates(
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  slot TEXT NOT NULL CHECK(slot IN ('breakfast','lunch','dinner','snacks'))
);
CREATE TABLE template_items(
  template_id TEXT NOT NULL REFERENCES meal_templates(id) ON DELETE CASCADE,
  food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
  grams REAL NOT NULL CHECK(grams > 0)
);
CREATE INDEX template_owner ON template_items(template_id);

INSERT INTO schema_migrations VALUES(3, CURRENT_TIMESTAMP);
PRAGMA user_version=3;
