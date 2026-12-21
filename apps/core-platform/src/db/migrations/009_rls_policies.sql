-- 009_rls_policies.sql
-- Grants app_user permissions and applies FORCE ROW LEVEL SECURITY across all tenant/member-owned tables.

GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenant.tenants,
  tenant.org_units,
  identity.users,
  identity.refresh_sessions,
  identity.password_reset_tokens,
  identity.consent_records,
  identity.privacy_requests,
  clinical.meal_tracks,
  clinical.member_profiles,
  clinical.scorecard_thresholds,
  clinical.biomarker_assessments,
  clinical.future_self_letters,
  clinical.lab_followups,
  clinical.progress_reports,
  nutrition.foods,
  nutrition.households,
  nutrition.household_members,
  nutrition.saved_meals,
  nutrition.saved_meal_items,
  meal_plan.weekly_schedules,
  meal_plan.schedule_slots,
  journal.fasting_sessions,
  journal.daily_logs,
  journal.meal_logs,
  journal.weekly_themes,
  journal.weekly_checkins,
  journal.fertility_logs,
  triage.triage_requests,
  triage.coaching_drafts
TO app_user;

-- Ensure audit.audit_log remains strictly append-only for app_user
GRANT SELECT, INSERT ON audit.audit_log TO app_user;
REVOKE UPDATE, DELETE ON audit.audit_log FROM app_user;

-- Helper macro pattern: tenant + (self OR clinical/admin staff)
ALTER TABLE identity.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.consent_records FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS consent_records_isolation ON identity.consent_records;
CREATE POLICY consent_records_isolation ON identity.consent_records
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE identity.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.privacy_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS privacy_requests_isolation ON identity.privacy_requests;
CREATE POLICY privacy_requests_isolation ON identity.privacy_requests
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() = 'admin'
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() = 'admin'
    )
  );

ALTER TABLE clinical.member_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.member_profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS member_profiles_isolation ON clinical.member_profiles;
CREATE POLICY member_profiles_isolation ON clinical.member_profiles
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE clinical.biomarker_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.biomarker_assessments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS biomarker_assessments_isolation ON clinical.biomarker_assessments;
CREATE POLICY biomarker_assessments_isolation ON clinical.biomarker_assessments
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE clinical.future_self_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.future_self_letters FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS future_self_letters_isolation ON clinical.future_self_letters;
CREATE POLICY future_self_letters_isolation ON clinical.future_self_letters
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE clinical.lab_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.lab_followups FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lab_followups_isolation ON clinical.lab_followups;
CREATE POLICY lab_followups_isolation ON clinical.lab_followups
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND identity.current_actor_role() IN ('clinician', 'coach', 'admin')
  );

ALTER TABLE clinical.progress_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.progress_reports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS progress_reports_isolation ON clinical.progress_reports;
CREATE POLICY progress_reports_isolation ON clinical.progress_reports
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      (member_id = identity.current_actor_id() AND review_status = 'approved_released')
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND identity.current_actor_role() IN ('clinician', 'coach', 'admin', 'system')
  );

ALTER TABLE journal.fasting_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.fasting_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fasting_sessions_isolation ON journal.fasting_sessions;
CREATE POLICY fasting_sessions_isolation ON journal.fasting_sessions
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.daily_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS daily_logs_isolation ON journal.daily_logs;
CREATE POLICY daily_logs_isolation ON journal.daily_logs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.meal_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.meal_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS meal_logs_isolation ON journal.meal_logs;
CREATE POLICY meal_logs_isolation ON journal.meal_logs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.weekly_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.weekly_checkins FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS weekly_checkins_isolation ON journal.weekly_checkins;
CREATE POLICY weekly_checkins_isolation ON journal.weekly_checkins
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.fertility_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.fertility_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fertility_logs_isolation ON journal.fertility_logs;
CREATE POLICY fertility_logs_isolation ON journal.fertility_logs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE nutrition.saved_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition.saved_meals FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_meals_isolation ON nutrition.saved_meals;
CREATE POLICY saved_meals_isolation ON nutrition.saved_meals
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      scope = 'admin_template'
      OR owner_user_id = identity.current_actor_id()
      OR (
        scope = 'family'
        AND EXISTS (
          SELECT 1 FROM nutrition.household_members hm
          WHERE hm.household_id = nutrition.saved_meals.household_id
            AND hm.user_id = identity.current_actor_id()
            AND hm.share_saved_meals = true
        )
      )
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      owner_user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE meal_plan.weekly_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_plan.weekly_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS weekly_schedules_isolation ON meal_plan.weekly_schedules;
CREATE POLICY weekly_schedules_isolation ON meal_plan.weekly_schedules
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      is_admin_template = true
      OR owner_user_id = identity.current_actor_id()
      OR EXISTS (
        SELECT 1 FROM nutrition.household_members hm
        WHERE hm.household_id = meal_plan.weekly_schedules.household_id
          AND hm.user_id = identity.current_actor_id()
          AND hm.share_weekly_schedule = true
      )
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      owner_user_id = identity.current_actor_id()
      OR EXISTS (
        SELECT 1 FROM nutrition.household_members hm
        WHERE hm.household_id = meal_plan.weekly_schedules.household_id
          AND hm.user_id = identity.current_actor_id()
      )
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE triage.triage_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE triage.triage_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS triage_requests_isolation ON triage.triage_requests;
CREATE POLICY triage_requests_isolation ON triage.triage_requests
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE triage.coaching_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE triage.coaching_drafts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS coaching_drafts_isolation ON triage.coaching_drafts;
CREATE POLICY coaching_drafts_isolation ON triage.coaching_drafts
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      (member_id = identity.current_actor_id() AND status = 'approved_sent')
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND identity.current_actor_role() IN ('clinician', 'coach', 'admin')
  );
