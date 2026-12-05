CREATE INDEX foods_recent ON foods(is_favorite DESC, last_used_at DESC, use_count DESC);
CREATE INDEX diary_last_portion ON diary_entries(food_id, is_demo, created_at DESC);
INSERT INTO schema_migrations VALUES(2, CURRENT_TIMESTAMP);
PRAGMA user_version=2;
