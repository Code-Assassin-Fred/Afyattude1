-- 008_ai_triage_coaching_reports_fertility_privacy.sql
-- AI Triage requests (clinician-gated), Coaching Copilot drafts, Curated Progress Reports, Fertility logs, and Kenya DPA requests.

CREATE TABLE IF NOT EXISTS triage.triage_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  symptoms_text TEXT NOT NULL,
  structured_vitals JSONB NOT NULL DEFAULT '{}',
  is_urgent_red_flag BOOLEAN NOT NULL DEFAULT false,
  red_flag_reasons TEXT[] NOT NULL DEFAULT '{}',
  emergency_notice TEXT,
  ai_draft_assessment TEXT,
  ai_draft_recommendations TEXT,
  ai_draft_proposed_prescription TEXT,
  ai_model_id TEXT,
  clinician_status TEXT NOT NULL DEFAULT 'pending_clinician_review'
    CHECK (clinician_status IN ('pending_clinician_review', 'confirmed', 'edited_confirmed', 'rejected')),
  clinician_id UUID REFERENCES identity.users(id),
  final_member_response TEXT,
  final_prescription_note TEXT,
  clinician_internal_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_triage_requests_inbox ON triage.triage_requests (tenant_id, clinician_status, is_urgent_red_flag DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS triage.coaching_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  draft_type TEXT NOT NULL CHECK (draft_type IN ('weekly_feedback', 'kenyan_meal_swap', 'pre_visit_summary')),
  evidence_refs JSONB NOT NULL DEFAULT '[]',
  ai_draft_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved_sent', 'discarded')),
  reviewed_by UUID REFERENCES identity.users(id),
  final_sent_text TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coaching_drafts_member ON triage.coaching_drafts (tenant_id, member_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS clinical.progress_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  report_period TEXT NOT NULL CHECK (report_period IN ('weekly', 'monthly', 'day_90', 'month_6')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  computed_metrics JSONB NOT NULL,
  ai_narrative_draft TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending_clinician_review'
    CHECK (review_status IN ('pending_clinician_review', 'approved_released', 'rejected')),
  reviewed_by UUID REFERENCES identity.users(id),
  final_narrative TEXT,
  pdf_object_key TEXT,
  released_to_member_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_progress_reports_queue ON clinical.progress_reports (tenant_id, review_status, created_at DESC);

CREATE TABLE IF NOT EXISTS journal.fertility_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  cycle_day INTEGER CHECK (cycle_day BETWEEN 1 AND 180),
  menstrual_flow TEXT CHECK (menstrual_flow IN ('none', 'spotting', 'light', 'medium', 'heavy')),
  ovulation_indicator TEXT CHECK (ovulation_indicator IN ('none', 'lh_surge', 'cervical_mucus', 'confirmed')),
  basal_body_temp_c NUMERIC(4,2) CHECK (basal_body_temp_c BETWEEN 34.0 AND 41.0),
  pcos_symptoms TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, log_date)
);

CREATE TABLE IF NOT EXISTS identity.privacy_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('data_export', 'account_deletion')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  reason TEXT,
  export_object_key TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
