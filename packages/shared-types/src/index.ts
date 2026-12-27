export type * as CoreContract from './core';
export type * as NutritionContract from './nutrition';
export type * as AiContract from './ai';

export type Role = 'member' | 'clinician' | 'coach' | 'admin';

export type AccountStatus = 'active' | 'deactivated' | 'deletion_pending' | 'anonymized';

export type EnrollmentStatus =
  | 'onboarding_incomplete'
  | 'pending_clinician_approval'
  | 'changes_requested'
  | 'approved_active'
  | 'paused';

export type GlucoseUnit = 'mmol_l' | 'mg_dl';

export const CURRENT_KENYA_DPA_POLICY_VERSION = '2026-ke-dpa-v1';

export type MealTrackCode = 'liberal' | 'moderate' | 'strict';

export type RiskBand = 'low' | 'moderate' | 'highest';

export type AiProviderId = 'openai' | 'deepseek' | 'anthropic' | 'google';

export type AiWorkloadScope = 'global' | 'client_triage' | 'admin_copilot' | 'reports';

export type ErrorCode =
  | 'policy_denied'
  | 'approval_required'
  | 'member_pending_approval'
  | 'validation_failed'
  | 'not_found'
  | 'conflict';

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    trace_id: string;
    details?: Record<string, unknown>;
  };
}

export type EventType =
  | 'member.onboarded'
  | 'member.approved'
  | 'meal.logged'
  | 'triage.requested'
  | 'triage.urgent_flagged'
  | 'report.ready_for_review'
  | 'report.released'
  | 'ai_config.updated';

export const CANONICAL_ACTION_IDS = [
  // Auth & Consent
  'auth.register',
  'auth.login',
  'auth.refresh',
  'auth.logout',
  'auth.request_password_reset',
  'auth.reset_password',
  'consent.record',

  // Onboarding & Clinician Enrollment Gate
  'onboarding.submit_baseline',
  'scorecard.record_baseline',
  'letter.lock_future_self',
  'enrollment.list_pending',
  'enrollment.approve',
  'enrollment.request_changes',

  // Nutrition & Family Planning
  'food.search',
  'food.lookup_barcode',
  'household.create',
  'household.join',
  'saved_meal.create',
  'saved_meal.update',
  'weekly_plan.upsert',
  'weekly_plan.apply_template',

  // Daily & Weekly Journal & Meal Logs
  'meal_log.confirm_planned',
  'meal_log.create_manual',
  'meal_log.swap_planned',
  'fasting.start',
  'fasting.stop',
  'journal.log_daily',
  'checkin.submit_weekly',
  'fertility.log_cycle',

  // AI Triage, Coaching Copilot & Snap & Verify
  'triage.submit_request',
  'triage.clinician_review',
  'coach_draft.generate',
  'coach_draft.approve_send',
  'snap_verify.presign_upload',
  'snap_verify.analyze_meal',
  'snap_verify.parse_text',

  // Curated Progress Reports
  'report.generate_weekly',
  'report.generate_monthly',
  'report.clinician_approve_release',
  'report.export_pdf',

  // Clinician Controls
  'member.list_risk_flagged',
  'member.update_protocol',
  'member.remove',
  'lab_followup.schedule',
  'consultation.export_pdf',

  // Admin Console
  'admin.user_upsert',
  'admin.user_toggle_active',
  'admin.food_upsert',
  'admin.template_upsert',
  'admin.audit_list',
  'admin.consent_list',
  'admin.ai_provider_config_upsert',
  'admin.ai_provider_config_test',

  // Kenya DPA Privacy
  'privacy.export_my_data',
  'privacy.request_account_deletion',
] as const;

export type ActionId = (typeof CANONICAL_ACTION_IDS)[number];

export interface ActionDefinition {
  actionId: ActionId;
  objectType: string;
  action: string;
  riskTier: 'low' | 'medium' | 'high';
  allowedRoles: ReadonlyArray<Role | 'public'>;
  requiresApprovedEnrollment: boolean;
}
