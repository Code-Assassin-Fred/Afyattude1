import { Injectable } from '@nestjs/common';
import AjvModule, { type ValidateFunction } from 'ajv';
import addFormatsModule from 'ajv-formats';

// ajv / ajv-formats ship CommonJS with default exports; normalize for NodeNext ESM interop.
const Ajv = ((AjvModule as unknown as { default?: unknown }).default ?? AjvModule) as unknown as typeof AjvModule.default;
const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ?? addFormatsModule) as unknown as typeof addFormatsModule.default;
import {
  ActionDefinition,
  ActionId,
  CANONICAL_ACTION_IDS,
  Role,
} from '@afyattude/shared-types';
import { policyDenied, notFound, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { DatabaseService } from '../../db/database.service.js';
import { assertMemberApprovedIfMember } from '../clinical/onboarding-approval.service.js';
import { IdentityService, ConsentService } from '../identity/identity.service.js';
import { OnboardingService, EnrollmentApprovalService } from '../clinical/onboarding-approval.service.js';
import { ClinicianWorkspaceService } from '../clinical/clinician-workspace.service.js';
import { ReportService } from '../clinical/report.service.js';
import { NutritionService, HouseholdService, SavedMealService } from '../nutrition/nutrition.service.js';
import { WeeklyMealPlanService } from '../meal-plan/weekly-meal-plan.service.js';
import { JournalService } from '../journal/journal.service.js';
import { TriageService, CoachingService, SnapAndVerifyService } from '../triage/triage.service.js';
import { AdminService, AiConfigService, PrivacyDpaService } from '../admin/admin.service.js';

export interface RegisteredAction extends ActionDefinition {
  inputSchema: Record<string, unknown>;
}

const ALL_STAFF: ReadonlyArray<Role> = ['clinician', 'coach', 'admin'];
const ALL_AUTHENTICATED: ReadonlyArray<Role> = ['member', 'clinician', 'coach', 'admin'];

export const ACTION_CATALOG: ReadonlyArray<RegisteredAction> = [
  // Auth & Consent (7)
  {
    actionId: 'auth.register',
    objectType: 'auth',
    action: 'register',
    riskTier: 'low',
    allowedRoles: ['public'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['email', 'full_name', 'password'],
      properties: {
        email: { type: 'string', format: 'email' },
        full_name: { type: 'string', minLength: 2 },
        password: { type: 'string', minLength: 8 },
        phone: { type: ['string', 'null'] },
        preferred_glucose_unit: { type: 'string', enum: ['mmol_l', 'mg_dl'] },
      },
    },
  },
  {
    actionId: 'auth.login',
    objectType: 'auth',
    action: 'login',
    riskTier: 'low',
    allowedRoles: ['public'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', format: 'email' },
        password: { type: 'string', minLength: 1 },
      },
    },
  },
  {
    actionId: 'auth.refresh',
    objectType: 'auth',
    action: 'refresh',
    riskTier: 'low',
    allowedRoles: ['public'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['refresh_token'],
      properties: { refresh_token: { type: 'string', minLength: 1 } },
    },
  },
  {
    actionId: 'auth.logout',
    objectType: 'auth',
    action: 'logout',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      properties: { refresh_token: { type: 'string' } },
    },
  },
  {
    actionId: 'auth.request_password_reset',
    objectType: 'auth',
    action: 'request_password_reset',
    riskTier: 'medium',
    allowedRoles: ['public'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['email'],
      properties: { email: { type: 'string', format: 'email' } },
    },
  },
  {
    actionId: 'auth.reset_password',
    objectType: 'auth',
    action: 'reset_password',
    riskTier: 'high',
    allowedRoles: ['public'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['token', 'new_password'],
      properties: {
        token: { type: 'string', minLength: 1 },
        new_password: { type: 'string', minLength: 8 },
      },
    },
  },
  {
    actionId: 'consent.record',
    objectType: 'consent',
    action: 'record',
    riskTier: 'medium',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['consent_type', 'policy_version', 'granted'],
      properties: {
        consent_type: {
          type: 'string',
          enum: ['dpa_health_data', 'ai_draft_processing', 'fertility_tracking', 'terms_of_service'],
        },
        policy_version: { type: 'string', minLength: 1 },
        granted: { type: 'boolean' },
      },
    },
  },

  // Onboarding & Clinician Enrollment Gate (6)
  {
    actionId: 'onboarding.submit_baseline',
    objectType: 'onboarding',
    action: 'submit_baseline',
    riskTier: 'medium',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['age', 'biological_sex', 'height_cm', 'baseline_weight_kg', 'baseline_waist_cm', 'selected_track_code'],
      properties: {
        age: { type: 'integer', minimum: 13, maximum: 120 },
        biological_sex: { type: 'string', enum: ['female', 'male', 'other'] },
        height_cm: { type: 'number', exclusiveMinimum: 0 },
        baseline_weight_kg: { type: 'number', exclusiveMinimum: 0 },
        baseline_waist_cm: { type: 'number', exclusiveMinimum: 0 },
        selected_track_code: { type: 'string', enum: ['liberal', 'moderate', 'strict'] },
        fertility_module_enabled: { type: 'boolean' },
      },
    },
  },
  {
    actionId: 'scorecard.record_baseline',
    objectType: 'scorecard',
    action: 'record_baseline',
    riskTier: 'medium',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['assessment_type'],
      properties: {
        assessment_type: { type: 'string', enum: ['baseline', 'day_30', 'day_60', 'day_90', 'month_6', 'adhoc'] },
        input_unit: { type: 'string', enum: ['mmol_l', 'mg_dl'] },
      },
    },
  },
  {
    actionId: 'letter.lock_future_self',
    objectType: 'letter',
    action: 'lock_future_self',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['letter_text'],
      properties: {
        letter_text: { type: 'string', minLength: 10 },
        audio_object_key: { type: ['string', 'null'] },
      },
    },
  },
  {
    actionId: 'enrollment.list_pending',
    objectType: 'enrollment',
    action: 'list_pending',
    riskTier: 'low',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: { type: 'object' },
  },
  {
    actionId: 'enrollment.approve',
    objectType: 'enrollment',
    action: 'approve',
    riskTier: 'high',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'selected_track_code'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        selected_track_code: { type: 'string', enum: ['liberal', 'moderate', 'strict'] },
      },
    },
  },
  {
    actionId: 'enrollment.request_changes',
    objectType: 'enrollment',
    action: 'request_changes',
    riskTier: 'medium',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'clinician_review_notes'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        clinician_review_notes: { type: 'string', minLength: 5 },
      },
    },
  },

  // Nutrition & Family Planning (8)
  {
    actionId: 'food.search',
    objectType: 'food',
    action: 'search',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['q'],
      properties: {
        q: { type: 'string', minLength: 1 },
        source: { type: 'string', enum: ['all', 'kfct_2018', 'usda_fdc', 'open_food_facts', 'admin_custom'] },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
  },
  {
    actionId: 'food.lookup_barcode',
    objectType: 'food',
    action: 'lookup_barcode',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['barcode'],
      properties: { barcode: { type: 'string', minLength: 1 } },
    },
  },
  {
    actionId: 'household.create',
    objectType: 'household',
    action: 'create',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string', minLength: 2 } },
    },
  },
  {
    actionId: 'household.join',
    objectType: 'household',
    action: 'join',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['invite_code'],
      properties: { invite_code: { type: 'string', minLength: 3 } },
    },
  },
  {
    actionId: 'saved_meal.create',
    objectType: 'saved_meal',
    action: 'create',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', minLength: 1 },
        scope: { type: 'string', enum: ['personal', 'family', 'admin_template'] },
        items: { type: 'array' },
      },
    },
  },
  {
    actionId: 'saved_meal.update',
    objectType: 'saved_meal',
    action: 'update',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['saved_meal_id', 'name', 'scope', 'items'],
      properties: {
        saved_meal_id: { type: 'string', format: 'uuid' },
        name: { type: 'string', minLength: 1 },
        scope: { type: 'string', enum: ['personal', 'family', 'admin_template'] },
        items: { type: 'array', minItems: 1 },
      },
    },
  },
  {
    actionId: 'weekly_plan.upsert',
    objectType: 'weekly_plan',
    action: 'upsert',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['slots'],
      properties: {
        name: { type: 'string' },
        slots: { type: 'array' },
      },
    },
  },
  {
    actionId: 'weekly_plan.apply_template',
    objectType: 'weekly_plan',
    action: 'apply_template',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['template_id'],
      properties: {
        template_id: { type: 'string', format: 'uuid' },
        household_id: { type: ['string', 'null'], format: 'uuid' },
      },
    },
  },

  // Daily & Weekly Journal & Meal Logs (8) — ALL require approved enrollment for members!
  {
    actionId: 'meal_log.confirm_planned',
    objectType: 'meal_log',
    action: 'confirm_planned',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['weekly_slot_id', 'log_date'],
      properties: {
        weekly_slot_id: { type: 'string', format: 'uuid' },
        log_date: { type: 'string', format: 'date' },
        portion_multiplier: { type: 'number', minimum: 0.1 },
      },
    },
  },
  {
    actionId: 'meal_log.create_manual',
    objectType: 'meal_log',
    action: 'create_manual',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['log_date', 'meal_slot', 'logging_method', 'title'],
      properties: {
        log_date: { type: 'string', format: 'date' },
        meal_slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2'] },
        logging_method: { type: 'string', enum: ['manual', 'saved_meal', 'barcode', 'typed_text', 'snap_verify'] },
        title: { type: 'string', minLength: 1 },
        items: { type: 'array' },
      },
    },
  },
  {
    actionId: 'meal_log.swap_planned',
    objectType: 'meal_log',
    action: 'swap_planned',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['weekly_slot_id', 'log_date', 'title', 'items'],
      properties: {
        weekly_slot_id: { type: 'string', format: 'uuid' },
        log_date: { type: 'string', format: 'date' },
        title: { type: 'string', minLength: 1 },
        items: { type: 'array', minItems: 1 },
      },
    },
  },
  {
    actionId: 'fasting.start',
    objectType: 'fasting',
    action: 'start',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['protocol', 'target_hours'],
      properties: {
        protocol: { type: 'string', enum: ['14:10', '16:8', '18:6', 'custom'] },
        target_hours: { type: 'number', minimum: 8, maximum: 48 },
      },
    },
  },
  {
    actionId: 'fasting.stop',
    objectType: 'fasting',
    action: 'stop',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      properties: {
        ended_at: { type: 'string', format: 'date-time' },
        cancel: { type: 'boolean' },
      },
    },
  },
  {
    actionId: 'journal.log_daily',
    objectType: 'journal',
    action: 'log_daily',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['log_date'],
      properties: { log_date: { type: 'string', format: 'date' } },
    },
  },
  {
    actionId: 'checkin.submit_weekly',
    objectType: 'checkin',
    action: 'submit_weekly',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['week_number', 'week_start_date'],
      properties: {
        week_number: { type: 'integer', minimum: 1, maximum: 52 },
        week_start_date: { type: 'string', format: 'date' },
      },
    },
  },
  {
    actionId: 'fertility.log_cycle',
    objectType: 'fertility',
    action: 'log_cycle',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['log_date'],
      properties: { log_date: { type: 'string', format: 'date' } },
    },
  },

  // AI Triage, Coaching Copilot & Snap & Verify (7)
  {
    actionId: 'triage.submit_request',
    objectType: 'triage',
    action: 'submit_request',
    riskTier: 'high',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['symptoms_text'],
      properties: { symptoms_text: { type: 'string', minLength: 3 } },
    },
  },
  {
    actionId: 'triage.clinician_review',
    objectType: 'triage',
    action: 'clinician_review',
    riskTier: 'high',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['triage_id', 'clinician_status'],
      properties: {
        triage_id: { type: 'string', format: 'uuid' },
        clinician_status: { type: 'string', enum: ['confirmed', 'edited_confirmed', 'rejected'] },
      },
    },
  },
  {
    actionId: 'coach_draft.generate',
    objectType: 'coach_draft',
    action: 'generate',
    riskTier: 'medium',
    allowedRoles: ALL_STAFF,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'draft_type'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        draft_type: { type: 'string', enum: ['weekly_feedback', 'kenyan_meal_swap', 'pre_visit_summary'] },
      },
    },
  },
  {
    actionId: 'coach_draft.approve_send',
    objectType: 'coach_draft',
    action: 'approve_send',
    riskTier: 'high',
    allowedRoles: ALL_STAFF,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['draft_id', 'action'],
      properties: {
        draft_id: { type: 'string', format: 'uuid' },
        action: { type: 'string', enum: ['approve_send', 'discard'] },
      },
    },
  },
  {
    actionId: 'snap_verify.presign_upload',
    objectType: 'snap_verify',
    action: 'presign_upload',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['content_type', 'byte_size'],
      properties: {
        content_type: { type: 'string', enum: ['image/jpeg', 'image/png', 'image/webp'] },
        byte_size: { type: 'integer', maximum: 8388608 },
      },
    },
  },
  {
    actionId: 'snap_verify.analyze_meal',
    objectType: 'snap_verify',
    action: 'analyze_meal',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['object_key'],
      properties: { object_key: { type: 'string', minLength: 1 } },
    },
  },
  {
    actionId: 'snap_verify.parse_text',
    objectType: 'snap_verify',
    action: 'parse_text',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: true,
    inputSchema: {
      type: 'object',
      required: ['text'],
      properties: { text: { type: 'string', minLength: 2 } },
    },
  },

  // Curated Progress Reports (4)
  {
    actionId: 'report.generate_weekly',
    objectType: 'report',
    action: 'generate_weekly',
    riskTier: 'medium',
    allowedRoles: ALL_STAFF,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'period_start', 'period_end'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        period_start: { type: 'string', format: 'date' },
        period_end: { type: 'string', format: 'date' },
      },
    },
  },
  {
    actionId: 'report.generate_monthly',
    objectType: 'report',
    action: 'generate_monthly',
    riskTier: 'medium',
    allowedRoles: ALL_STAFF,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'period_start', 'period_end'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        period_start: { type: 'string', format: 'date' },
        period_end: { type: 'string', format: 'date' },
      },
    },
  },
  {
    actionId: 'report.clinician_approve_release',
    objectType: 'report',
    action: 'clinician_approve_release',
    riskTier: 'high',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['report_id', 'decision'],
      properties: {
        report_id: { type: 'string', format: 'uuid' },
        decision: { type: 'string', enum: ['approved_released', 'rejected'] },
      },
    },
  },
  {
    actionId: 'report.export_pdf',
    objectType: 'report',
    action: 'export_pdf',
    riskTier: 'low',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['report_id'],
      properties: { report_id: { type: 'string', format: 'uuid' } },
    },
  },

  // Clinician Controls (4)
  {
    actionId: 'member.list_risk_flagged',
    objectType: 'member',
    action: 'list_risk_flagged',
    riskTier: 'low',
    allowedRoles: ALL_STAFF,
    requiresApprovedEnrollment: false,
    inputSchema: { type: 'object' },
  },
  {
    actionId: 'member.update_protocol',
    objectType: 'member',
    action: 'update_protocol',
    riskTier: 'high',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        selected_track_code: { type: 'string', enum: ['liberal', 'moderate', 'strict'] },
      },
    },
  },
  {
    actionId: 'member.remove',
    objectType: 'member',
    action: 'remove',
    riskTier: 'high',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
      },
    },
  },
  {
    actionId: 'lab_followup.schedule',
    objectType: 'lab_followup',
    action: 'schedule',
    riskTier: 'medium',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id', 'milestone', 'due_date', 'ordered_markers'],
      properties: {
        member_id: { type: 'string', format: 'uuid' },
        milestone: { type: 'string', enum: ['day_30', 'day_60', 'day_90', 'month_6', 'custom'] },
        due_date: { type: 'string', format: 'date' },
        ordered_markers: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  {
    actionId: 'consultation.export_pdf',
    objectType: 'consultation',
    action: 'export_pdf',
    riskTier: 'low',
    allowedRoles: ['clinician', 'admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['member_id'],
      properties: { member_id: { type: 'string', format: 'uuid' } },
    },
  },

  // Admin Console (8)
  {
    actionId: 'admin.user_upsert',
    objectType: 'admin',
    action: 'user_upsert',
    riskTier: 'high',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['email', 'full_name', 'role'],
      properties: {
        email: { type: 'string', format: 'email' },
        full_name: { type: 'string', minLength: 1 },
        role: { type: 'string', enum: ['member', 'clinician', 'coach', 'admin'] },
      },
    },
  },
  {
    actionId: 'admin.user_toggle_active',
    objectType: 'admin',
    action: 'user_toggle_active',
    riskTier: 'high',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['user_id', 'active'],
      properties: {
        user_id: { type: 'string', format: 'uuid' },
        active: { type: 'boolean' },
      },
    },
  },
  {
    actionId: 'admin.food_upsert',
    objectType: 'admin',
    action: 'food_upsert',
    riskTier: 'medium',
    allowedRoles: ['admin', 'clinician'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['name', 'category', 'afyattude_group', 'kcal_per_100g', 'carbs_g_per_100g', 'fiber_g_per_100g', 'protein_g_per_100g', 'fat_g_per_100g'],
      properties: {
        name: { type: 'string', minLength: 1 },
        category: { type: 'string', minLength: 1 },
        afyattude_group: { type: 'string', enum: ['approved', 'moderate_limit', 'avoid'] },
      },
    },
  },
  {
    actionId: 'admin.template_upsert',
    objectType: 'admin',
    action: 'template_upsert',
    riskTier: 'medium',
    allowedRoles: ['admin', 'clinician'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['slots'],
      properties: {
        name: { type: 'string' },
        slots: { type: 'array' },
      },
    },
  },
  {
    actionId: 'admin.audit_list',
    objectType: 'admin',
    action: 'audit_list',
    riskTier: 'low',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: { type: 'object' },
  },
  {
    actionId: 'admin.consent_list',
    objectType: 'admin',
    action: 'consent_list',
    riskTier: 'low',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: { type: 'object' },
  },
  {
    actionId: 'admin.ai_provider_config_upsert',
    objectType: 'admin',
    action: 'ai_provider_config_upsert',
    riskTier: 'high',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['provider_id', 'workload_scope', 'model_name', 'is_enabled'],
      properties: {
        provider_id: { type: 'string', enum: ['openai', 'deepseek', 'anthropic', 'google'] },
        workload_scope: { type: 'string', enum: ['global', 'client_triage', 'admin_copilot', 'reports'] },
        model_name: { type: 'string', minLength: 1 },
        is_enabled: { type: 'boolean' },
      },
    },
  },
  {
    actionId: 'admin.ai_provider_config_test',
    objectType: 'admin',
    action: 'ai_provider_config_test',
    riskTier: 'low',
    allowedRoles: ['admin'],
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      required: ['config_id'],
      properties: { config_id: { type: 'string', format: 'uuid' } },
    },
  },

  // Kenya DPA Privacy (2)
  {
    actionId: 'privacy.export_my_data',
    objectType: 'privacy',
    action: 'export_my_data',
    riskTier: 'medium',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: { type: 'object' },
  },
  {
    actionId: 'privacy.request_account_deletion',
    objectType: 'privacy',
    action: 'request_account_deletion',
    riskTier: 'high',
    allowedRoles: ALL_AUTHENTICATED,
    requiresApprovedEnrollment: false,
    inputSchema: {
      type: 'object',
      properties: { reason: { type: 'string' }, immediate_anonymize: { type: 'boolean' } },
    },
  },
];

@Injectable()
export class ActionRegistryService {
  private readonly ajv = new Ajv({ allErrors: true, strict: false });
  private readonly validators = new Map<ActionId, ValidateFunction>();
  private readonly actionsById = new Map<string, RegisteredAction>();

  constructor(
    private readonly db: DatabaseService,
    private readonly identity: IdentityService,
    private readonly consent: ConsentService,
    private readonly onboarding: OnboardingService,
    private readonly enrollment: EnrollmentApprovalService,
    private readonly clinician: ClinicianWorkspaceService,
    private readonly reports: ReportService,
    private readonly nutrition: NutritionService,
    private readonly households: HouseholdService,
    private readonly savedMeals: SavedMealService,
    private readonly mealPlan: WeeklyMealPlanService,
    private readonly journal: JournalService,
    private readonly triage: TriageService,
    private readonly coaching: CoachingService,
    private readonly snapVerify: SnapAndVerifyService,
    private readonly admin: AdminService,
    private readonly aiConfig: AiConfigService,
    private readonly privacy: PrivacyDpaService,
  ) {
    addFormats(this.ajv);
    for (const def of ACTION_CATALOG) {
      this.actionsById.set(def.actionId, def);
      this.validators.set(def.actionId, this.ajv.compile(def.inputSchema));
    }

    // Startup invariant: verify 100% alignment with CANONICAL_ACTION_IDS
    for (const id of CANONICAL_ACTION_IDS) {
      if (!this.actionsById.has(id)) {
        throw new Error(`Missing action registry definition for canonical action '${id}'`);
      }
    }
  }

  listActionsForActor(role: Role) {
    return ACTION_CATALOG.filter(
      (a) => a.allowedRoles.includes(role) || a.allowedRoles.includes('public'),
    ).map((a) => ({
      action_id: a.actionId,
      object_type: a.objectType,
      action: a.action,
      risk_tier: a.riskTier,
      allowed_roles: a.allowedRoles.filter((r): r is Role => r !== 'public'),
      requires_approved_enrollment: a.requiresApprovedEnrollment,
      input_schema: a.inputSchema,
    }));
  }

  async execute(
    actor: AuthenticatedActor,
    objectType: string,
    action: string,
    body: Record<string, unknown>,
  ): Promise<{ action_id: ActionId; trace_id: string; data: unknown }> {
    const actionId = `${objectType}.${action}` as ActionId;
    const def = this.actionsById.get(actionId);
    if (!def) {
      throw notFound(`Action '${actionId}' is not registered`, actor.traceId);
    }

    if (!def.allowedRoles.includes(actor.role) && !def.allowedRoles.includes('public')) {
      throw policyDenied(
        `Role '${actor.role}' is not permitted to invoke '${actionId}'`,
        actor.traceId,
      );
    }

    const validator = this.validators.get(actionId)!;
    const valid = validator(body ?? {});
    if (!valid) {
      throw validationFailed(
        `Input validation failed for '${actionId}'`,
        actor.traceId,
        { errors: validator.errors },
      );
    }

    if (def.requiresApprovedEnrollment && actor.role === 'member') {
      await this.db.withActorContext(
        { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
        async (exec) => {
          await assertMemberApprovedIfMember(exec, actor);
        },
      );
    }

    const data = await this.dispatch(actionId, actor, body);
    return {
      action_id: actionId,
      trace_id: actor.traceId,
      data,
    };
  }

  private async dispatch(
    actionId: ActionId,
    actor: AuthenticatedActor,
    body: Record<string, unknown>,
  ): Promise<unknown> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = body as any;
    switch (actionId) {
      case 'auth.register':
        return this.identity.register({ ...p, traceId: actor.traceId });
      case 'auth.login':
        return this.identity.login({ ...p, traceId: actor.traceId });
      case 'auth.refresh':
        return this.identity.refresh(p.refresh_token, actor.traceId);
      case 'auth.logout':
        return this.identity.logout({
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          role: actor.role,
          refreshToken: p.refresh_token,
          traceId: actor.traceId,
        });
      case 'auth.request_password_reset':
        return this.identity.requestPasswordReset({ ...p, traceId: actor.traceId });
      case 'auth.reset_password':
        return this.identity.resetPassword({ ...p, traceId: actor.traceId });
      case 'consent.record':
        return this.consent.recordConsent(actor, p);

      case 'onboarding.submit_baseline':
        return this.onboarding.submitBaseline(actor, p);
      case 'scorecard.record_baseline':
        return this.onboarding.recordScorecard(actor, p);
      case 'letter.lock_future_self':
        return this.onboarding.lockFutureSelfLetter(actor, p);
      case 'enrollment.list_pending':
        return this.enrollment.listPending(actor);
      case 'enrollment.approve':
        return this.enrollment.approve(actor, p.member_id, p);
      case 'enrollment.request_changes':
        return this.enrollment.requestChanges(actor, p.member_id, p);

      case 'food.search':
        return this.nutrition.searchFoods(actor, p);
      case 'food.lookup_barcode':
        return this.nutrition.lookupBarcode(actor, p.barcode);
      case 'household.create':
        return this.households.createHousehold(actor, p);
      case 'household.join':
        return this.households.joinHousehold(actor, p);
      case 'saved_meal.create':
        return this.savedMeals.createSavedMeal(actor, p);
      case 'saved_meal.update':
        return this.savedMeals.updateSavedMeal(actor, p.saved_meal_id, p);
      case 'weekly_plan.upsert':
        return this.mealPlan.upsertSchedule(actor, p, false);
      case 'weekly_plan.apply_template':
        return this.mealPlan.applyTemplate(actor, p);

      case 'meal_log.confirm_planned':
        return this.journal.confirmPlannedMeal(actor, p);
      case 'meal_log.create_manual':
        return this.journal.createManualMealLog(actor, p);
      case 'meal_log.swap_planned':
        return this.journal.swapPlannedMeal(actor, p);
      case 'fasting.start':
        return this.journal.startFasting(actor, p);
      case 'fasting.stop':
        return this.journal.stopFasting(actor, p);
      case 'journal.log_daily':
        return this.journal.upsertDailyLog(actor, p.log_date, p);
      case 'checkin.submit_weekly':
        return this.journal.submitWeeklyCheckin(actor, p);
      case 'fertility.log_cycle':
        return this.journal.upsertFertilityLog(actor, p.log_date, p);

      case 'triage.submit_request':
        return this.triage.submitRequest(actor, p);
      case 'triage.clinician_review':
        return this.triage.clinicianReview(actor, p.triage_id, p);
      case 'coach_draft.generate':
        return this.coaching.generateDraft(actor, p);
      case 'coach_draft.approve_send':
        return this.coaching.approveSend(actor, p.draft_id, p);
      case 'snap_verify.presign_upload':
        return this.snapVerify.presignUpload(actor, p);
      case 'snap_verify.analyze_meal':
        return this.snapVerify.analyzeMeal(actor, p);
      case 'snap_verify.parse_text':
        return this.snapVerify.parseText(actor, p);

      case 'report.generate_weekly':
        return this.reports.generateReport(actor, { ...p, report_period: 'weekly' });
      case 'report.generate_monthly':
        return this.reports.generateReport(actor, { ...p, report_period: p.report_period ?? 'monthly' });
      case 'report.clinician_approve_release':
        return this.reports.approveRelease(actor, p.report_id, p);
      case 'report.export_pdf':
        return this.reports.exportReportPdf(actor, p.report_id);

      case 'member.list_risk_flagged':
        return this.clinician.listRiskFlaggedCohort(actor);
      case 'member.update_protocol':
        return this.clinician.updateProtocol(actor, p.member_id, p);
      case 'member.remove':
        return this.clinician.removeMember(actor, p.member_id);
      case 'lab_followup.schedule':
        return this.clinician.scheduleLabFollowup(actor, p.member_id, p);
      case 'consultation.export_pdf':
        return this.clinician.generateConsultationPdf(actor, p.member_id);

      case 'admin.user_upsert':
        return this.admin.upsertUser(actor, p);
      case 'admin.user_toggle_active':
        return this.admin.toggleUserActive(actor, p.user_id, p.active);
      case 'admin.food_upsert':
        return this.nutrition.adminUpsertFood(actor, p);
      case 'admin.template_upsert':
        return this.mealPlan.upsertSchedule(actor, p, true);
      case 'admin.audit_list':
        return this.admin.listAuditLogs(actor, p);
      case 'admin.consent_list':
        return this.admin.listConsentRecords(actor);
      case 'admin.ai_provider_config_upsert':
        return this.aiConfig.upsertConfig(actor, p);
      case 'admin.ai_provider_config_test':
        return this.aiConfig.testConfig(actor, p.config_id);

      case 'privacy.export_my_data':
        return this.privacy.exportMyData(actor);
      case 'privacy.request_account_deletion':
        return this.privacy.requestAccountDeletion(actor, p);
    }
  }
}
