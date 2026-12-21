-- 007_weekly_checkins_themes_and_lab_followups.sql
-- 12-week educational themes, automated weekly check-ins, and clinician-scheduled lab follow-ups.

CREATE TABLE IF NOT EXISTS journal.weekly_themes (
  week_number SMALLINT PRIMARY KEY CHECK (week_number BETWEEN 1 AND 12),
  stage_name TEXT NOT NULL CHECK (stage_name IN ('Discovery', 'Commitment', 'Level Up', 'Optimise', 'Freedom')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  reflection_prompt TEXT NOT NULL,
  daily_affirmation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal.weekly_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 52),
  week_start_date DATE NOT NULL,
  prefilled_weight_kg NUMERIC(5,2),
  prefilled_waist_cm NUMERIC(5,2),
  prefilled_avg_fasting_glucose_mmol NUMERIC(6,3),
  prefilled_avg_daily_net_carbs_g NUMERIC(7,2),
  prefilled_avg_daily_steps INTEGER,
  confirmed_weight_kg NUMERIC(5,2),
  confirmed_waist_cm NUMERIC(5,2),
  wins TEXT,
  challenges TEXT,
  next_week_adjustments TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, week_number)
);
CREATE INDEX IF NOT EXISTS idx_weekly_checkins_member ON journal.weekly_checkins (tenant_id, member_id, week_number DESC);

CREATE TABLE IF NOT EXISTS clinical.lab_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  clinician_id UUID NOT NULL REFERENCES identity.users(id),
  milestone TEXT NOT NULL CHECK (milestone IN ('day_30', 'day_60', 'day_90', 'month_6', 'custom')),
  due_date DATE NOT NULL,
  ordered_markers TEXT[] NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'overdue')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lab_followups_member ON clinical.lab_followups (tenant_id, member_id, due_date);
