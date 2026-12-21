-- 006_households_saved_meals_and_weekly_schedules.sql
-- Family households, saved meals, and weekly meal schedules.

CREATE TABLE IF NOT EXISTS nutrition.households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  created_by UUID NOT NULL REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nutrition.household_members (
  household_id UUID NOT NULL REFERENCES nutrition.households(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('creator', 'member')),
  share_saved_meals BOOLEAN NOT NULL DEFAULT true,
  share_weekly_schedule BOOLEAN NOT NULL DEFAULT true,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE IF NOT EXISTS nutrition.saved_meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES nutrition.households(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'family', 'admin_template')),
  name TEXT NOT NULL,
  description TEXT,
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  serving_kcal NUMERIC(8,2) NOT NULL,
  serving_carbs_g NUMERIC(8,2) NOT NULL,
  serving_fiber_g NUMERIC(8,2) NOT NULL,
  serving_net_carbs_g NUMERIC(8,2) NOT NULL,
  serving_protein_g NUMERIC(8,2) NOT NULL,
  serving_fat_g NUMERIC(8,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nutrition.saved_meal_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saved_meal_id UUID NOT NULL REFERENCES nutrition.saved_meals(id) ON DELETE CASCADE,
  food_id UUID NOT NULL REFERENCES nutrition.foods(id),
  grams NUMERIC(8,2) NOT NULL CHECK (grams > 0),
  household_qty_label TEXT
);

CREATE TABLE IF NOT EXISTS meal_plan.weekly_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES identity.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES nutrition.households(id) ON DELETE CASCADE,
  track_code TEXT CHECK (track_code IN ('liberal', 'moderate', 'strict')),
  is_admin_template BOOLEAN NOT NULL DEFAULT false,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  auto_rollover BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (owner_user_id IS NOT NULL OR household_id IS NOT NULL OR is_admin_template = true)
);

CREATE TABLE IF NOT EXISTS meal_plan.schedule_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES meal_plan.weekly_schedules(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2')),
  saved_meal_id UUID REFERENCES nutrition.saved_meals(id) ON DELETE SET NULL,
  custom_food_id UUID REFERENCES nutrition.foods(id) ON DELETE SET NULL,
  portion_multiplier NUMERIC(5,2) NOT NULL DEFAULT 1.0 CHECK (portion_multiplier > 0),
  notes TEXT,
  UNIQUE (schedule_id, day_of_week, meal_slot)
);
