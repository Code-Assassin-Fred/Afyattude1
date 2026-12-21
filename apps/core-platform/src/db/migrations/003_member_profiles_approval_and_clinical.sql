-- 003_member_profiles_approval_and_clinical.sql
-- Meal tracks, member onboarding profiles & clinician approval gate, scorecard thresholds, assessments, and Future Self letters.

CREATE TABLE IF NOT EXISTS clinical.meal_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code IN ('liberal', 'moderate', 'strict')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  default_daily_carb_max_g NUMERIC(6,2) NOT NULL,
  default_daily_protein_g NUMERIC(6,2) NOT NULL,
  default_fasting_protocol TEXT NOT NULL DEFAULT '16:8',
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS clinical.member_profiles (
  user_id UUID PRIMARY KEY REFERENCES identity.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  org_unit_id UUID REFERENCES tenant.org_units(id),
  assigned_clinician_id UUID REFERENCES identity.users(id),
  enrollment_status TEXT NOT NULL DEFAULT 'onboarding_incomplete'
    CHECK (enrollment_status IN (
      'onboarding_incomplete',
      'pending_clinician_approval',
      'changes_requested',
      'approved_active',
      'paused'
    )),
  program_start_date DATE,
  day_90_unlock_date DATE,
  age INTEGER CHECK (age BETWEEN 13 AND 120),
  biological_sex TEXT CHECK (biological_sex IN ('female', 'male', 'other')),
  height_cm NUMERIC(5,2) NOT NULL,
  baseline_weight_kg NUMERIC(5,2) NOT NULL,
  baseline_waist_cm NUMERIC(5,2) NOT NULL,
  medical_conditions TEXT[] NOT NULL DEFAULT '{}',
  medications_supplements JSONB NOT NULL DEFAULT '[]',
  support_system TEXT,
  fertility_module_enabled BOOLEAN NOT NULL DEFAULT false,
  selected_track_code TEXT NOT NULL DEFAULT 'moderate' CHECK (selected_track_code IN ('liberal', 'moderate', 'strict')),
  custom_carb_target_g NUMERIC(6,2),
  custom_protein_target_g NUMERIC(6,2),
  custom_fasting_protocol TEXT,
  weekly_smart_goals JSONB NOT NULL DEFAULT '[]',
  clinician_review_notes TEXT,
  approved_by UUID REFERENCES identity.users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_member_profiles_status ON clinical.member_profiles (tenant_id, enrollment_status);

CREATE TABLE IF NOT EXISTS clinical.scorecard_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  marker_code TEXT NOT NULL CHECK (marker_code IN (
    'waist_circumference', 'blood_pressure', 'fasting_blood_sugar',
    'hba1c', 'fasting_insulin', 'triglycerides', 'hdl'
  )),
  biological_sex TEXT NOT NULL DEFAULT 'all' CHECK (biological_sex IN ('all', 'female', 'male')),
  unit TEXT NOT NULL,
  low_risk_rule JSONB NOT NULL,
  moderate_risk_rule JSONB NOT NULL,
  highest_risk_rule JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (tenant_id, marker_code, biological_sex, version)
);

CREATE TABLE IF NOT EXISTS clinical.biomarker_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('baseline', 'day_30', 'day_60', 'day_90', 'month_6', 'adhoc')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  weight_kg NUMERIC(5,2),
  waist_cm NUMERIC(5,2),
  systolic_bp INTEGER,
  diastolic_bp INTEGER,
  fasting_glucose_mmol NUMERIC(6,3),
  hba1c_percent NUMERIC(4,2),
  fasting_insulin_uiu_ml NUMERIC(6,2),
  triglycerides_mmol NUMERIC(6,3),
  hdl_mmol NUMERIC(6,3),
  computed_bmi NUMERIC(5,2),
  computed_whtr NUMERIC(5,3),
  computed_homa_ir NUMERIC(6,2),
  risk_bands JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_biomarker_assessments_member ON clinical.biomarker_assessments (tenant_id, member_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS clinical.future_self_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL UNIQUE REFERENCES identity.users(id) ON DELETE CASCADE,
  letter_text TEXT,
  audio_object_key TEXT,
  unlock_date DATE NOT NULL,
  is_unlocked BOOLEAN NOT NULL DEFAULT false,
  revisited_month_6_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
