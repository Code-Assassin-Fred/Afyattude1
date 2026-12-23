import { Injectable } from '@nestjs/common';
import {
  BiologicalSex,
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  evaluate7MarkerScorecard,
  glucoseMgDlToMmol,
  hdlMgDlToMmol,
  triglyceridesMgDlToMmol,
} from '@afyattude/clinical-math';
import {
  CURRENT_KENYA_DPA_POLICY_VERSION,
  EnrollmentStatus,
  GlucoseUnit,
  MealTrackCode,
  Role,
} from '@afyattude/shared-types';
import { DatabaseService, DbExecutor } from '../../db/database.service.js';
import { AuditService, OutboxService } from '../audit/audit-outbox.service.js';
import {
  conflict,
  memberPendingApproval,
  notFound,
  policyDenied,
  validationFailed,
} from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';

export async function assertMemberApprovedIfMember(
  db: DbExecutor,
  actor: { tenantId: string; actorId: string; role: Role; traceId: string },
): Promise<void> {
  if (actor.role !== 'member') {
    return;
  }
  const res = await db.query<{ enrollment_status: string }>(
    'SELECT enrollment_status FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
    [actor.actorId, actor.tenantId],
  );
  const status = res.rows[0]?.enrollment_status;
  if (status !== 'approved_active') {
    throw memberPendingApproval(
      `Action blocked: enrollment_status is '${status ?? 'onboarding_incomplete'}' (clinician approval required)`,
      actor.traceId,
    );
  }
}

async function queryOnboardingProgress(
  exec: DbExecutor,
  actorId: string,
  tenantId: string,
) {
  const result = await exec.query<{
    account_completed: boolean;
    profile_completed: boolean;
    scorecard_completed: boolean;
    plan_completed: boolean;
    letter_completed: boolean;
    enrollment_status: string;
  }>(
    `WITH latest_required_consents AS (
       SELECT DISTINCT ON (consent_type) consent_type, policy_version, granted
       FROM identity.consent_records
       WHERE user_id = $1 AND tenant_id = $2
         AND consent_type IN ('dpa_health_data', 'ai_draft_processing', 'terms_of_service')
       ORDER BY consent_type, recorded_at DESC, id DESC
     )
     SELECT
       (SELECT COUNT(*) = 3 FROM latest_required_consents
        WHERE policy_version = $3 AND granted) AS account_completed,
       COALESCE((
         SELECT age IS NOT NULL AND biological_sex IS NOT NULL
           AND height_cm > 0 AND baseline_weight_kg > 0 AND baseline_waist_cm > 0
         FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2
       ), false) AS profile_completed,
       EXISTS (
         SELECT 1 FROM clinical.biomarker_assessments
         WHERE member_id = $1 AND tenant_id = $2 AND assessment_type = 'baseline'
       ) AS scorecard_completed,
       COALESCE((
         SELECT selected_track_code IS NOT NULL
           AND jsonb_typeof(weekly_smart_goals) = 'array'
           AND jsonb_array_length(weekly_smart_goals) > 0
         FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2
       ), false) AS plan_completed,
       EXISTS (
         SELECT 1 FROM clinical.future_self_letters
         WHERE member_id = $1 AND tenant_id = $2
       ) AS letter_completed,
       COALESCE((
         SELECT enrollment_status FROM clinical.member_profiles
         WHERE user_id = $1 AND tenant_id = $2
       ), 'onboarding_incomplete') AS enrollment_status`,
    [actorId, tenantId, CURRENT_KENYA_DPA_POLICY_VERSION],
  );
  return result.rows[0]!;
}

@Injectable()
export class OnboardingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async submitBaseline(
    actor: AuthenticatedActor,
    input: {
      age: number;
      biological_sex: BiologicalSex;
      height_cm: number;
      baseline_weight_kg: number;
      baseline_waist_cm: number;
      medical_conditions?: string[];
      medications_supplements?: Array<Record<string, unknown>>;
      support_system?: string | null;
      fertility_module_enabled?: boolean;
      selected_track_code?: MealTrackCode;
      weekly_smart_goals?: string[];
    },
  ) {
    if (
      !Number.isInteger(input.age) ||
      input.age < 13 ||
      input.age > 120 ||
      !['female', 'male', 'other'].includes(input.biological_sex) ||
      [input.height_cm, input.baseline_weight_kg, input.baseline_waist_cm].some(
        (value) => !Number.isFinite(value) || value <= 0,
      ) ||
      (input.selected_track_code !== undefined &&
        !['liberal', 'moderate', 'strict'].includes(input.selected_track_code)) ||
      (input.weekly_smart_goals !== undefined &&
        !input.weekly_smart_goals.some((goal) => goal.trim().length > 0))
    ) {
      throw validationFailed('Baseline profile contains invalid or incomplete values.', actor.traceId);
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const progress = await queryOnboardingProgress(exec, actor.actorId, actor.tenantId);
        if (!progress.account_completed) {
          throw validationFailed(
            'Record the required current-version consents before saving your health profile.',
            actor.traceId,
          );
        }
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO clinical.member_profiles (
            user_id, tenant_id, enrollment_status, age, biological_sex,
            height_cm, baseline_weight_kg, baseline_waist_cm,
            medical_conditions, medications_supplements, support_system,
            fertility_module_enabled, selected_track_code, weekly_smart_goals,
            updated_at
          ) VALUES (
            $1, $2, 'onboarding_incomplete', $3, $4,
            $5, $6, $7,
            $8, $9::jsonb, $10,
            $11, COALESCE($12, 'moderate'), COALESCE($13::jsonb, '[]'::jsonb),
            now()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            enrollment_status = CASE
              WHEN clinical.member_profiles.enrollment_status = 'approved_active' THEN 'approved_active'
              WHEN clinical.member_profiles.enrollment_status = 'pending_clinician_approval' THEN 'pending_clinician_approval'
              WHEN clinical.member_profiles.enrollment_status = 'changes_requested' THEN 'changes_requested'
              ELSE 'onboarding_incomplete'
            END,
            age = EXCLUDED.age,
            biological_sex = EXCLUDED.biological_sex,
            height_cm = EXCLUDED.height_cm,
            baseline_weight_kg = EXCLUDED.baseline_weight_kg,
            baseline_waist_cm = EXCLUDED.baseline_waist_cm,
            medical_conditions = EXCLUDED.medical_conditions,
            medications_supplements = EXCLUDED.medications_supplements,
            support_system = EXCLUDED.support_system,
            fertility_module_enabled = EXCLUDED.fertility_module_enabled,
            selected_track_code = COALESCE($12, clinical.member_profiles.selected_track_code),
            weekly_smart_goals = COALESCE($13::jsonb, clinical.member_profiles.weekly_smart_goals),
            updated_at = now()
          RETURNING *`,
          [
            actor.actorId,
            actor.tenantId,
            input.age,
            input.biological_sex,
            input.height_cm,
            input.baseline_weight_kg,
            input.baseline_waist_cm,
            input.medical_conditions ?? [],
            JSON.stringify(input.medications_supplements ?? []),
            input.support_system ?? null,
            Boolean(input.fertility_module_enabled),
            input.selected_track_code ?? null,
            input.weekly_smart_goals === undefined
              ? null
              : JSON.stringify(input.weekly_smart_goals),
          ],
        );

        const profile = res.rows[0]!;

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'onboarding.submit_baseline',
          targetType: 'member_profile',
          targetId: actor.actorId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { selected_track_code: input.selected_track_code },
        });

        if (input.selected_track_code && input.weekly_smart_goals !== undefined) {
          const progress = await queryOnboardingProgress(exec, actor.actorId, actor.tenantId);
          if (
            progress.enrollment_status === 'changes_requested' &&
            progress.account_completed &&
            progress.profile_completed &&
            progress.scorecard_completed &&
            progress.plan_completed &&
            progress.letter_completed
          ) {
            await exec.query(
              `UPDATE clinical.member_profiles
               SET enrollment_status = CASE
                 WHEN enrollment_status = 'paused' THEN 'paused'
                 ELSE 'approved_active'
               END,
               program_start_date = COALESCE(program_start_date, CURRENT_DATE),
               day_90_unlock_date = COALESCE(day_90_unlock_date, CURRENT_DATE + 90),
               updated_at = now()
               WHERE user_id = $1 AND tenant_id = $2`,
              [actor.actorId, actor.tenantId],
            );
            await this.audit.record(exec, {
              tenantId: actor.tenantId,
              actorId: actor.actorId,
              actorRole: actor.role,
              actionId: 'onboarding.complete',
              targetType: 'member_profile',
              targetId: actor.actorId,
              decision: 'allow',
              requestId: actor.traceId,
              metadata: { enrollment_status: 'approved_active' },
            });
            const latestAssessment = await exec.query<{
              risk_bands: Record<string, string>;
            }>(
              `SELECT risk_bands FROM clinical.biomarker_assessments
               WHERE member_id = $1 AND tenant_id = $2 AND assessment_type = 'baseline'
               ORDER BY recorded_at DESC LIMIT 1`,
              [actor.actorId, actor.tenantId],
            );
            await this.outbox.enqueue(exec, {
              tenantId: actor.tenantId,
              actorId: actor.actorId,
              eventType: 'member.onboarded',
              traceId: actor.traceId,
              payload: {
                member_id: actor.actorId,
                enrollment_status: 'approved_active',
                selected_track_code: input.selected_track_code,
                highest_risk_count: Object.values(
                  latestAssessment.rows[0]?.risk_bands ?? {},
                ).filter((band) => band === 'highest').length,
                fertility_module_enabled: Boolean(input.fertility_module_enabled),
              },
            });
          }
        }

        return profile;
      },
    );
  }

  async getProgress(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      (exec) => queryOnboardingProgress(exec, actor.actorId, actor.tenantId),
    );
  }

  async completeOnboarding(actor: AuthenticatedActor) {
    if (actor.role !== 'member') {
      throw policyDenied('Only member accounts can complete member onboarding', actor.traceId);
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const progress = await queryOnboardingProgress(exec, actor.actorId, actor.tenantId);
        if (
          !progress.account_completed ||
          !progress.profile_completed ||
          !progress.scorecard_completed ||
          !progress.plan_completed ||
          !progress.letter_completed
        ) {
          throw validationFailed(
            'Complete every onboarding step before activating your member dashboard.',
            actor.traceId,
          );
        }

        if (
          progress.enrollment_status === 'onboarding_incomplete' ||
          progress.enrollment_status === 'pending_clinician_approval' ||
          progress.enrollment_status === 'changes_requested'
        ) {
          await exec.query(
            `UPDATE clinical.member_profiles
             SET enrollment_status = 'approved_active',
                 program_start_date = COALESCE(program_start_date, CURRENT_DATE),
                 day_90_unlock_date = COALESCE(day_90_unlock_date, CURRENT_DATE + 90),
                 updated_at = now()
             WHERE user_id = $1 AND tenant_id = $2
               AND enrollment_status IN (
                 'onboarding_incomplete',
                 'pending_clinician_approval',
                 'changes_requested'
               )`,
            [actor.actorId, actor.tenantId],
          );
          await this.audit.record(exec, {
            tenantId: actor.tenantId,
            actorId: actor.actorId,
            actorRole: actor.role,
            actionId: 'onboarding.complete',
            targetType: 'member_profile',
            targetId: actor.actorId,
            decision: 'allow',
            requestId: actor.traceId,
            metadata: { enrollment_status: 'approved_active' },
          });
        }

        return { ...progress, enrollment_status:
          progress.enrollment_status === 'paused' ? 'paused' : 'approved_active' };
      },
    );
  }

  async recordScorecard(
    actor: AuthenticatedActor,
    input: {
      assessment_type: 'baseline' | 'day_30' | 'day_60' | 'day_90' | 'month_6' | 'adhoc';
      input_unit?: GlucoseUnit;
      weight_kg?: number;
      waist_cm?: number;
      systolic_bp?: number;
      diastolic_bp?: number;
      fasting_glucose?: number;
      hba1c_percent?: number;
      fasting_insulin_uiu_ml?: number;
      triglycerides?: number;
      hdl?: number;
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const progress = await queryOnboardingProgress(exec, actor.actorId, actor.tenantId);
        if (!progress.account_completed || !progress.profile_completed) {
          throw validationFailed(
            'Complete account consent and your baseline profile before submitting health markers.',
            actor.traceId,
          );
        }
        const profileRes = await exec.query<{
          height_cm: string | number;
          baseline_weight_kg: string | number;
          baseline_waist_cm: string | number;
          biological_sex: BiologicalSex | null;
        }>(
          'SELECT height_cm, baseline_weight_kg, baseline_waist_cm, biological_sex FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const profile = profileRes.rows[0];
        const heightCm = Number(profile?.height_cm ?? 170);
        const weightKg = input.weight_kg ?? Number(profile?.baseline_weight_kg ?? 75);
        const waistCm = input.waist_cm ?? Number(profile?.baseline_waist_cm ?? 90);
        const sex: BiologicalSex = profile?.biological_sex ?? 'other';

        const unit: GlucoseUnit = input.input_unit ?? 'mmol_l';
        const fastingGlucoseMmol =
          input.fasting_glucose != null
            ? unit === 'mg_dl'
              ? glucoseMgDlToMmol(input.fasting_glucose)
              : input.fasting_glucose
            : null;
        const triglyceridesMmol =
          input.triglycerides != null
            ? unit === 'mg_dl'
              ? triglyceridesMgDlToMmol(input.triglycerides)
              : input.triglycerides
            : null;
        const hdlMmol =
          input.hdl != null
            ? unit === 'mg_dl'
              ? hdlMgDlToMmol(input.hdl)
              : input.hdl
            : null;

        const computedBmi = computeBmi(weightKg, heightCm);
        const computedWhtr = computeWhtr(waistCm, heightCm);
        const computedHomaIr =
          fastingGlucoseMmol != null && input.fasting_insulin_uiu_ml != null
            ? computeHomaIrFromMmol(fastingGlucoseMmol, input.fasting_insulin_uiu_ml)
            : null;

        const scorecard = evaluate7MarkerScorecard(
          {
            waistCm,
            systolicBp: input.systolic_bp ?? null,
            diastolicBp: input.diastolic_bp ?? null,
            fastingGlucoseMmol,
            hba1cPercent: input.hba1c_percent ?? null,
            fastingInsulinUiuMl: input.fasting_insulin_uiu_ml ?? null,
            triglyceridesMmol,
            hdlMmol,
          },
          sex,
        );

        const nonNullBands: Record<string, string> = {};
        for (const [marker, band] of Object.entries(scorecard.markers)) {
          if (band) {
            nonNullBands[marker] = band;
          }
        }

        const inserted = await exec.query<Record<string, unknown>>(
          `INSERT INTO clinical.biomarker_assessments (
            tenant_id, member_id, assessment_type,
            weight_kg, waist_cm, systolic_bp, diastolic_bp,
            fasting_glucose_mmol, hba1c_percent, fasting_insulin_uiu_ml,
            triglycerides_mmol, hdl_mmol,
            computed_bmi, computed_whtr, computed_homa_ir, risk_bands
          ) VALUES (
            $1, $2, $3,
            $4, $5, $6, $7,
            $8, $9, $10,
            $11, $12,
            $13, $14, $15, $16::jsonb
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.assessment_type,
            weightKg,
            waistCm,
            input.systolic_bp ?? null,
            input.diastolic_bp ?? null,
            fastingGlucoseMmol,
            input.hba1c_percent ?? null,
            input.fasting_insulin_uiu_ml ?? null,
            triglyceridesMmol,
            hdlMmol,
            computedBmi,
            computedWhtr,
            computedHomaIr,
            JSON.stringify(nonNullBands),
          ],
        );

        const row = inserted.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'scorecard.record_baseline',
          targetType: 'biomarker_assessment',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { overall_risk: scorecard.summary.overallRisk },
        });

        return {
          ...row,
          weight_kg: Number(row.weight_kg),
          waist_cm: Number(row.waist_cm),
          fasting_glucose_mmol: row.fasting_glucose_mmol != null ? Number(row.fasting_glucose_mmol) : null,
          hba1c_percent: row.hba1c_percent != null ? Number(row.hba1c_percent) : null,
          fasting_insulin_uiu_ml:
            row.fasting_insulin_uiu_ml != null ? Number(row.fasting_insulin_uiu_ml) : null,
          triglycerides_mmol: row.triglycerides_mmol != null ? Number(row.triglycerides_mmol) : null,
          hdl_mmol: row.hdl_mmol != null ? Number(row.hdl_mmol) : null,
          computed_bmi: Number(row.computed_bmi),
          computed_whtr: Number(row.computed_whtr),
          computed_homa_ir: row.computed_homa_ir != null ? Number(row.computed_homa_ir) : null,
        };
      },
    );
  }

  async getLatestScorecard(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM clinical.biomarker_assessments
           WHERE member_id = $1 AND tenant_id = $2
           ORDER BY recorded_at DESC LIMIT 1`,
          [actor.actorId, actor.tenantId],
        );
        if (!res.rows[0]) {
          throw notFound('No scorecard assessment recorded yet', actor.traceId);
        }
        return res.rows[0];
      },
    );
  }

  async lockFutureSelfLetter(
    actor: AuthenticatedActor,
    input: { letter_text: string; audio_object_key?: string | null },
  ) {
    const letterText = input.letter_text.trim();
    if (letterText.length < 10 || letterText.length > 20000) {
      throw validationFailed(
        'Future Self letter must be between 10 and 20,000 characters.',
        actor.traceId,
      );
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const progress = await queryOnboardingProgress(exec, actor.actorId, actor.tenantId);
        if (
          !progress.account_completed ||
          !progress.profile_completed ||
          !progress.scorecard_completed ||
          !progress.plan_completed
        ) {
          throw validationFailed(
            'Complete account consent, your baseline, health markers, and plan before submitting onboarding.',
            actor.traceId,
          );
        }

        const existing = await exec.query<{ id: string }>(
          'SELECT id FROM clinical.future_self_letters WHERE member_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        if (existing.rows[0]) {
          throw conflict('Future Self letter is already locked', actor.traceId);
        }

        const unlockDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const inserted = await exec.query<Record<string, unknown>>(
          `INSERT INTO clinical.future_self_letters
            (tenant_id, member_id, letter_text, audio_object_key, unlock_date, is_unlocked)
           VALUES ($1, $2, $3, $4, $5::date, false)
           RETURNING id, member_id, unlock_date, is_unlocked`,
          [actor.tenantId, actor.actorId, letterText, input.audio_object_key ?? null, unlockDate],
        );
        await exec.query(
          `UPDATE clinical.member_profiles
           SET enrollment_status = CASE
             WHEN enrollment_status = 'paused' THEN 'paused'
             ELSE 'approved_active'
           END,
           program_start_date = COALESCE(program_start_date, CURRENT_DATE),
           day_90_unlock_date = COALESCE(day_90_unlock_date, CURRENT_DATE + 90),
           updated_at = now()
           WHERE user_id = $1 AND tenant_id = $2`,
          [actor.actorId, actor.tenantId],
        );
        const latestAssessment = await exec.query<{ risk_bands: Record<string, string> }>(
          `SELECT risk_bands FROM clinical.biomarker_assessments
           WHERE member_id = $1 AND tenant_id = $2 AND assessment_type = 'baseline'
           ORDER BY recorded_at DESC LIMIT 1`,
          [actor.actorId, actor.tenantId],
        );
        const profile = await exec.query<{
          selected_track_code: MealTrackCode;
          fertility_module_enabled: boolean;
          enrollment_status: EnrollmentStatus;
        }>(
          `SELECT selected_track_code, fertility_module_enabled, enrollment_status
           FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2`,
          [actor.actorId, actor.tenantId],
        );
        const bands = latestAssessment.rows[0]?.risk_bands ?? {};
        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'member.onboarded',
          traceId: actor.traceId,
          payload: {
            member_id: actor.actorId,
            enrollment_status: profile.rows[0]?.enrollment_status ?? 'approved_active',
            selected_track_code: profile.rows[0]?.selected_track_code,
            highest_risk_count: Object.values(bands).filter((band) => band === 'highest').length,
            fertility_module_enabled: profile.rows[0]?.fertility_module_enabled ?? false,
          },
        });
        const letter = inserted.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'onboarding.complete',
          targetType: 'member_profile',
          targetId: actor.actorId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: {
            enrollment_status: profile.rows[0]?.enrollment_status ?? 'approved_active',
          },
        });
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'letter.lock_future_self',
          targetType: 'future_self_letter',
          targetId: String(letter.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return {
          ...letter,
          letter_text: null,
          audio_object_key: null,
        };
      },
    );
  }

  async getFutureSelfLetter(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<{
          id: string;
          member_id: string;
          letter_text: string | null;
          audio_object_key: string | null;
          unlock_date: string;
          is_unlocked: boolean;
        }>(
          'SELECT * FROM clinical.future_self_letters WHERE member_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const row = res.rows[0];
        if (!row) {
          throw notFound('Future Self letter not found', actor.traceId);
        }
        if (!row.is_unlocked) {
          return {
            id: row.id,
            member_id: row.member_id,
            unlock_date: row.unlock_date,
            is_unlocked: false,
            letter_text: null,
            audio_object_key: null,
          };
        }
        return row;
      },
    );
  }
}

@Injectable()
export class EnrollmentApprovalService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async listPending(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const profiles = await exec.query<Record<string, unknown>>(
          `SELECT mp.*, u.id AS u_id, u.email AS u_email, u.phone AS u_phone,
                  u.full_name AS u_full_name, u.role AS u_role,
                  u.account_status AS u_account_status, u.preferred_glucose_unit AS u_glucose_unit
           FROM clinical.member_profiles mp
           JOIN identity.users u ON u.id = mp.user_id
           WHERE mp.tenant_id = $1 AND mp.enrollment_status = 'pending_clinician_approval'
           ORDER BY mp.updated_at ASC`,
          [actor.tenantId],
        );

        const items = [];
        for (const row of profiles.rows) {
          const scorecardRes = await exec.query<Record<string, unknown>>(
            `SELECT * FROM clinical.biomarker_assessments
             WHERE member_id = $1 AND tenant_id = $2
             ORDER BY recorded_at DESC LIMIT 1`,
            [row.user_id, actor.tenantId],
          );
          items.push({
            user: {
              id: row.u_id,
              tenant_id: actor.tenantId,
              email: row.u_email,
              phone: row.u_phone,
              full_name: row.u_full_name,
              role: row.u_role,
              account_status: row.u_account_status,
              preferred_glucose_unit: row.u_glucose_unit,
            },
            profile: row,
            latest_scorecard: scorecardRes.rows[0] ?? null,
          });
        }
        return { items };
      },
    );
  }

  async approve(
    actor: AuthenticatedActor,
    memberId: string,
    input: {
      selected_track_code: MealTrackCode;
      custom_carb_target_g?: number | null;
      custom_protein_target_g?: number | null;
      custom_fasting_protocol?: string | null;
      clinician_review_notes?: string | null;
    },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const startDate = new Date().toISOString().slice(0, 10);
        const day90Date = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

        const res = await exec.query<Record<string, unknown>>(
          `UPDATE clinical.member_profiles
           SET enrollment_status = 'approved_active',
               assigned_clinician_id = $3,
               program_start_date = COALESCE(program_start_date, $4::date),
               day_90_unlock_date = COALESCE(day_90_unlock_date, $5::date),
               selected_track_code = $6,
               custom_carb_target_g = $7,
               custom_protein_target_g = $8,
               custom_fasting_protocol = $9,
               clinician_review_notes = $10,
               approved_by = $3,
               approved_at = now(),
               updated_at = now()
           WHERE user_id = $1 AND tenant_id = $2
           RETURNING *`,
          [
            memberId,
            actor.tenantId,
            actor.actorId,
            startDate,
            day90Date,
            input.selected_track_code,
            input.custom_carb_target_g ?? null,
            input.custom_protein_target_g ?? null,
            input.custom_fasting_protocol ?? null,
            input.clinician_review_notes ?? null,
          ],
        );
        const updated = res.rows[0];
        if (!updated) {
          throw notFound('Member profile not found', actor.traceId);
        }

        // Sync unlock_date on future_self_letters if present
        await exec.query(
          `UPDATE clinical.future_self_letters
           SET unlock_date = $3::date
           WHERE member_id = $1 AND tenant_id = $2`,
          [memberId, actor.tenantId, day90Date],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'enrollment.approve',
          targetType: 'member_profile',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { selected_track_code: input.selected_track_code },
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'member.approved',
          traceId: actor.traceId,
          payload: {
            member_id: memberId,
            approved_by: actor.actorId,
            selected_track_code: input.selected_track_code,
            program_start_date: String(updated.program_start_date ?? startDate).slice(0, 10),
            day_90_unlock_date: String(updated.day_90_unlock_date ?? day90Date).slice(0, 10),
          },
        });

        return updated;
      },
    );
  }

  async requestChanges(
    actor: AuthenticatedActor,
    memberId: string,
    input: { clinician_review_notes: string },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `UPDATE clinical.member_profiles
           SET enrollment_status = 'changes_requested',
               clinician_review_notes = $3,
               updated_at = now()
           WHERE user_id = $1 AND tenant_id = $2
           RETURNING *`,
          [memberId, actor.tenantId, input.clinician_review_notes],
        );
        if (!res.rows[0]) {
          throw notFound('Member profile not found', actor.traceId);
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'enrollment.request_changes',
          targetType: 'member_profile',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { notes: input.clinician_review_notes },
        });
        return res.rows[0];
      },
    );
  }
}
