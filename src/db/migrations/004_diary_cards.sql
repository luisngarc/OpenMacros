ALTER TABLE diary_entries ADD COLUMN capture_id TEXT;
ALTER TABLE diary_entries ADD COLUMN capture_title TEXT;
ALTER TABLE diary_entries ADD COLUMN thumbnail TEXT;
ALTER TABLE daily_metrics ADD COLUMN steps INTEGER NOT NULL DEFAULT 0 CHECK(steps >= 0);
ALTER TABLE daily_metrics ADD COLUMN steps_goal INTEGER NOT NULL DEFAULT 10000 CHECK(steps_goal > 0);
ALTER TABLE daily_metrics ADD COLUMN walk_kcal INTEGER NOT NULL DEFAULT 0 CHECK(walk_kcal >= 0);
ALTER TABLE daily_metrics ADD COLUMN exercise_kcal INTEGER NOT NULL DEFAULT 0 CHECK(exercise_kcal >= 0);
INSERT INTO schema_migrations VALUES(4,CURRENT_TIMESTAMP);
PRAGMA user_version=4;
