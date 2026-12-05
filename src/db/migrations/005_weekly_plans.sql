ALTER TABLE foods ADD COLUMN sugar_known INTEGER NOT NULL DEFAULT 0 CHECK(sugar_known IN (0,1));
ALTER TABLE foods ADD COLUMN sodium_known INTEGER NOT NULL DEFAULT 0 CHECK(sodium_known IN (0,1));
UPDATE foods SET sugar_known=sugar_per_100g>0,sodium_known=sodium_mg_per_100g>0;
ALTER TABLE diary_entries ADD COLUMN sugar_g REAL CHECK(sugar_g>=0);
ALTER TABLE diary_entries ADD COLUMN sodium_mg REAL CHECK(sodium_mg>=0);
CREATE TABLE week_plans(effective_from TEXT PRIMARY KEY, training_mask INTEGER NOT NULL CHECK(training_mask BETWEEN 0 AND 127),
  training_delta INTEGER NOT NULL, rest_delta INTEGER NOT NULL, goal_offset INTEGER NOT NULL);
CREATE TABLE energy_reviews(week TEXT PRIMARY KEY);
INSERT INTO schema_migrations VALUES(5,CURRENT_TIMESTAMP);
PRAGMA user_version=5;
