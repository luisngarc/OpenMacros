ALTER TABLE foods ADD COLUMN icon TEXT;
ALTER TABLE diary_entries ADD COLUMN icon TEXT;
ALTER TABLE meal_templates ADD COLUMN pin INTEGER CHECK(pin BETWEEN 1 AND 3);
CREATE UNIQUE INDEX pinned_meal_position ON meal_templates(pin) WHERE pin IS NOT NULL;
CREATE TRIGGER diary_icon AFTER UPDATE OF icon ON foods WHEN old.icon IS NOT new.icon BEGIN
  UPDATE diary_entries SET icon=new.icon WHERE food_id=new.id;
END;
INSERT INTO schema_migrations VALUES(6,CURRENT_TIMESTAMP);
PRAGMA user_version=6;
