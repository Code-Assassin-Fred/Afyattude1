-- 012_weekly_schedule_slot_details.sql
-- Support direct meal titles and explicit gram amounts on weekly schedule slots.

ALTER TABLE meal_plan.schedule_slots
  ADD COLUMN IF NOT EXISTS planned_title TEXT;

ALTER TABLE meal_plan.schedule_slots
  ADD COLUMN IF NOT EXISTS grams NUMERIC(8,2) CHECK (grams IS NULL OR grams > 0);
