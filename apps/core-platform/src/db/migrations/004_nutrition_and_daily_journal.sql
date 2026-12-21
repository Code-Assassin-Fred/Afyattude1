-- 004_nutrition_and_daily_journal.sql
-- Tri-layer foods catalog, fasting sessions, daily journal logs, and meal logs.

-- array_to_string() is only STABLE, which generated columns reject; for TEXT[] it is safe
-- to declare an IMMUTABLE wrapper used by the search_vector generated column.
CREATE OR REPLACE FUNCTION nutrition.immutable_join_names(names TEXT[]) RETURNS TEXT AS $$
  SELECT coalesce(array_to_string(names, ' '), '');
$$ LANGUAGE SQL IMMUTABLE PARALLEL SAFE;

CREATE TABLE IF NOT EXISTS nutrition.foods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('kfct_2018', 'usda_fdc', 'open_food_facts', 'admin_custom')),
  external_id TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  local_names TEXT[] NOT NULL DEFAULT '{}',
  category TEXT NOT NULL,
  afyattude_group TEXT NOT NULL DEFAULT 'approved'
    CHECK (afyattude_group IN ('approved', 'moderate_limit', 'avoid')),
  serving_unit TEXT NOT NULL DEFAULT '100g',
  serving_grams NUMERIC(8,2) NOT NULL DEFAULT 100,
  household_measure TEXT,
  kcal_per_100g NUMERIC(8,2) NOT NULL,
  carbs_g_per_100g NUMERIC(8,2) NOT NULL,
  fiber_g_per_100g NUMERIC(8,2) NOT NULL DEFAULT 0,
  net_carbs_g_per_100g NUMERIC(8,2) GENERATED ALWAYS AS (GREATEST(carbs_g_per_100g - fiber_g_per_100g, 0)) STORED,
  protein_g_per_100g NUMERIC(8,2) NOT NULL,
  fat_g_per_100g NUMERIC(8,2) NOT NULL,
  sugar_g_per_100g NUMERIC(8,2) NOT NULL DEFAULT 0,
  glycemic_index INTEGER,
  is_verified BOOLEAN NOT NULL DEFAULT true,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english'::regconfig, coalesce(name, '') || ' ' || nutrition.immutable_join_names(local_names))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_foods_search ON nutrition.foods USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_foods_barcode ON nutrition.foods (barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_foods_source_external ON nutrition.foods (source, external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS journal.fasting_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  protocol TEXT NOT NULL DEFAULT '16:8',
  target_hours NUMERIC(4,1) NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  computed_duration_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fasting_sessions_member_status ON journal.fasting_sessions (tenant_id, member_id, status);

CREATE TABLE IF NOT EXISTS journal.daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  fasting_glucose_mmol NUMERIC(6,3),
  post_meal_glucose_mmol NUMERIC(6,3),
  weight_kg NUMERIC(5,2),
  waist_cm NUMERIC(5,2),
  movement_minutes INTEGER NOT NULL DEFAULT 0,
  movement_type TEXT,
  steps_count INTEGER NOT NULL DEFAULT 0,
  hydration_cups INTEGER NOT NULL DEFAULT 0,
  sleep_hours NUMERIC(4,2),
  sleep_quality INTEGER CHECK (sleep_quality BETWEEN 1 AND 5),
  energy_level INTEGER CHECK (energy_level BETWEEN 1 AND 10),
  stress_level INTEGER CHECK (stress_level BETWEEN 1 AND 10),
  coping_strategies TEXT[] NOT NULL DEFAULT '{}',
  digestive_notes TEXT,
  symptoms_noticed TEXT[] NOT NULL DEFAULT '{}',
  reflection_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_logs_member_date ON journal.daily_logs (tenant_id, member_id, log_date DESC);

CREATE TABLE IF NOT EXISTS journal.meal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2')),
  logging_method TEXT NOT NULL CHECK (logging_method IN ('manual', 'saved_meal', 'weekly_plan_confirm', 'weekly_plan_swap', 'barcode', 'typed_text', 'snap_verify')),
  saved_meal_id UUID,
  weekly_slot_id UUID,
  title TEXT NOT NULL,
  items_snapshot JSONB NOT NULL,
  total_kcal NUMERIC(8,2) NOT NULL,
  total_carbs_g NUMERIC(8,2) NOT NULL,
  total_fiber_g NUMERIC(8,2) NOT NULL,
  total_net_carbs_g NUMERIC(8,2) NOT NULL,
  total_protein_g NUMERIC(8,2) NOT NULL,
  total_fat_g NUMERIC(8,2) NOT NULL,
  photo_object_key TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_meal_logs_member_date ON journal.meal_logs (tenant_id, member_id, log_date DESC);
