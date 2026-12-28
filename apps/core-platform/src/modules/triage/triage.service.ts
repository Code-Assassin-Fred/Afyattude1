import { Injectable } from '@nestjs/common';
import { screenTriageRedFlags } from '@afyattude/clinical-math';
import { AiWorkloadScope } from '@afyattude/shared-types';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService, OutboxService } from '../audit/audit-outbox.service.js';
import { AiServiceClient } from '../../common/ai-service.client.js';
import { StorageService } from '../../common/storage.service.js';
import { notFound, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';
import { assertMemberApprovedIfMember } from '../clinical/onboarding-approval.service.js';
import { FoodRow, normalizeFoodDto } from '../nutrition/nutrition.service.js';

@Injectable()
export class AiConfigResolver {
  constructor(private readonly db: DatabaseService) {}

  async resolveEffectiveConfig(tenantId: string, scope: AiWorkloadScope) {
    return this.db.withSystemContext(async (exec) => {
      const res = await exec.query<{
        provider_id: string;
        model_name: string;
        base_url: string | null;
        use_global_default: boolean;
        is_enabled: boolean;
      }>(
        `SELECT provider_id, model_name, base_url, use_global_default, is_enabled
         FROM tenant.ai_provider_configs
         WHERE tenant_id = $1 AND workload_scope = ANY($2::text[])`,
        [tenantId, [scope, 'global']],
      );
      const scoped = res.rows.find((r) => r.provider_id && r.use_global_default === false && scope !== 'global')
        ?? null;
      const byScope = new Map<string, (typeof res.rows)[number]>();
      // Query explicitly with workload_scope so we don't confuse rows
      const fullRes = await exec.query<{
        workload_scope: string;
        provider_id: string;
        model_name: string;
        base_url: string | null;
        use_global_default: boolean;
        is_enabled: boolean;
      }>(
        'SELECT workload_scope, provider_id, model_name, base_url, use_global_default, is_enabled FROM tenant.ai_provider_configs WHERE tenant_id = $1',
        [tenantId],
      );
      for (const row of fullRes.rows) {
        byScope.set(row.workload_scope, row);
      }

      const target = byScope.get(scope);
      const globalCfg = byScope.get('global');
      const effective =
        target && !target.use_global_default
          ? target
          : globalCfg ?? target ?? null;

      void scoped;
      return effective
        ? {
            provider_id: effective.provider_id,
            model_name: effective.model_name,
            base_url: effective.base_url,
          }
        : undefined;
    });
  }
}

@Injectable()
export class TriageService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly aiClient: AiServiceClient,
    private readonly aiResolver: AiConfigResolver,
  ) {}

  private toMemberView(row: Record<string, unknown>) {
    const isReleased =
      row.clinician_status === 'confirmed' || row.clinician_status === 'edited_confirmed';
    return {
      id: row.id,
      member_id: row.member_id,
      symptoms_text: row.symptoms_text,
      is_urgent_red_flag: Boolean(row.is_urgent_red_flag),
      red_flag_reasons: (row.red_flag_reasons as string[]) ?? [],
      emergency_notice: row.emergency_notice ?? null,
      clinician_status: row.clinician_status,
      // Strict Clinician Gate: NEVER expose unconfirmed AI drafts to members
      final_member_response: isReleased ? (row.final_member_response ?? null) : null,
      final_prescription_note: isReleased ? (row.final_prescription_note ?? null) : null,
      reviewed_at: row.reviewed_at ?? null,
      created_at: row.created_at,
    };
  }

  async submitRequest(
    actor: AuthenticatedActor,
    input: {
      symptoms_text: string;
      structured_vitals?: {
        fasting_glucose_mmol?: number | null;
        systolic_bp?: number | null;
        diastolic_bp?: number | null;
        temperature_c?: number | null;
      };
    },
  ) {
    // Gate check first
    await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);
      },
    );

    const vitals = input.structured_vitals ?? {};
    const redFlag = screenTriageRedFlags({
      symptomsText: input.symptoms_text,
      fastingGlucoseMmol: vitals.fasting_glucose_mmol ?? null,
      systolicBp: vitals.systolic_bp ?? null,
      diastolicBp: vitals.diastolic_bp ?? null,
    });

    const providerConfig = await this.aiResolver.resolveEffectiveConfig(
      actor.tenantId,
      'client_triage',
    );
    const aiDraft = await this.aiClient.draftTriage({
      tenant_id: actor.tenantId,
      member_id: actor.actorId,
      symptoms_text: input.symptoms_text,
      structured_vitals: vitals,
      is_urgent_red_flag: redFlag.isUrgentRedFlag,
      red_flag_reasons: redFlag.reasons,
      provider_config: providerConfig,
    });

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO triage.triage_requests (
            tenant_id, member_id, symptoms_text, structured_vitals,
            is_urgent_red_flag, red_flag_reasons, emergency_notice,
            ai_draft_assessment, ai_draft_recommendations, ai_draft_proposed_prescription,
            ai_model_id, clinician_status
          ) VALUES (
            $1, $2, $3, $4::jsonb,
            $5, $6, $7,
            $8, $9, $10,
            $11, 'pending_clinician_review'
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.symptoms_text,
            JSON.stringify(vitals),
            redFlag.isUrgentRedFlag,
            redFlag.reasons,
            redFlag.emergencyBannerMessage,
            aiDraft.ai_draft_assessment,
            aiDraft.ai_draft_recommendations,
            aiDraft.ai_draft_proposed_prescription,
            aiDraft.ai_model_id,
          ],
        );

        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'triage.submit_request',
          targetType: 'triage_request',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { is_urgent_red_flag: redFlag.isUrgentRedFlag },
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'triage.requested',
          traceId: actor.traceId,
          payload: {
            triage_id: String(row.id),
            member_id: actor.actorId,
            is_urgent_red_flag: redFlag.isUrgentRedFlag,
            clinician_status: 'pending_clinician_review',
          },
        });

        if (redFlag.isUrgentRedFlag) {
          await this.outbox.enqueue(exec, {
            tenantId: actor.tenantId,
            actorId: actor.actorId,
            eventType: 'triage.urgent_flagged',
            traceId: actor.traceId,
            payload: {
              triage_id: String(row.id),
              member_id: actor.actorId,
              red_flag_reasons: redFlag.reasons,
              emergency_notice_shown: true,
            },
          });
        }

        return this.toMemberView(row);
      },
    );
  }

  async listMyRequests(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM triage.triage_requests
           WHERE tenant_id = $1 AND member_id = $2
           ORDER BY created_at DESC`,
          [actor.tenantId, actor.actorId],
        );
        return { items: res.rows.map((r) => this.toMemberView(r)) };
      },
    );
  }

  async listClinicianInbox(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM triage.triage_requests
           WHERE tenant_id = $1
           ORDER BY (clinician_status = 'pending_clinician_review') DESC,
                    is_urgent_red_flag DESC,
                    created_at DESC`,
          [actor.tenantId],
        );
        return { items: res.rows };
      },
    );
  }

  async clinicianReview(
    actor: AuthenticatedActor,
    triageId: string,
    input: {
      clinician_status: 'confirmed' | 'edited_confirmed' | 'rejected';
      final_member_response?: string | null;
      final_prescription_note?: string | null;
      clinician_internal_notes?: string | null;
    },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const existingRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM triage.triage_requests WHERE id = $1 AND tenant_id = $2',
          [triageId, actor.tenantId],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Triage request not found', actor.traceId);
        }

        const defaultResponse = `${String(existing.ai_draft_assessment ?? '')}\n\n${String(existing.ai_draft_recommendations ?? '')}`.trim();
        const finalResponse =
          input.clinician_status === 'rejected'
            ? input.final_member_response ??
              'Please schedule a direct clinical consultation before following automated recommendations.'
            : input.final_member_response ?? defaultResponse;

        const updatedRes = await exec.query<Record<string, unknown>>(
          `UPDATE triage.triage_requests
           SET clinician_status = $3,
               clinician_id = $4,
               final_member_response = $5,
               final_prescription_note = $6,
               clinician_internal_notes = $7,
               reviewed_at = now()
           WHERE id = $1 AND tenant_id = $2
           RETURNING *`,
          [
            triageId,
            actor.tenantId,
            input.clinician_status,
            actor.actorId,
            finalResponse,
            input.final_prescription_note ?? null,
            input.clinician_internal_notes ?? null,
          ],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'triage.clinician_review',
          targetType: 'triage_request',
          targetId: triageId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { clinician_status: input.clinician_status },
        });

        return updatedRes.rows[0]!;
      },
    );
  }
}

@Injectable()
export class CoachingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly aiClient: AiServiceClient,
    private readonly aiResolver: AiConfigResolver,
  ) {}

  async generateDraft(
    actor: AuthenticatedActor,
    input: { member_id: string; draft_type: 'weekly_feedback' | 'kenyan_meal_swap' | 'pre_visit_summary' },
  ) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);

    const recentLogs = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, log_date::text, fasting_glucose_mmol, weight_kg, waist_cm
           FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2
           ORDER BY log_date DESC LIMIT 7`,
          [input.member_id, actor.tenantId],
        );
        return res.rows;
      },
    );

    const providerConfig = await this.aiResolver.resolveEffectiveConfig(
      actor.tenantId,
      'admin_copilot',
    );
    const aiOut = await this.aiClient.draftCoaching({
      tenant_id: actor.tenantId,
      member_id: input.member_id,
      draft_type: input.draft_type,
      recent_logs: recentLogs,
      provider_config: providerConfig,
    });

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO triage.coaching_drafts
            (tenant_id, member_id, draft_type, evidence_refs, ai_draft_text, status)
           VALUES ($1, $2, $3, $4::jsonb, $5, 'pending_review')
           RETURNING *`,
          [
            actor.tenantId,
            input.member_id,
            input.draft_type,
            JSON.stringify(aiOut.evidence_refs),
            aiOut.ai_draft_text,
          ],
        );
        const draft = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'coach_draft.generate',
          targetType: 'coaching_draft',
          targetId: String(draft.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return draft;
      },
    );
  }

  async listDrafts(actor: AuthenticatedActor, memberId?: string) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM triage.coaching_drafts
           WHERE tenant_id = $1 AND ($2::uuid IS NULL OR member_id = $2::uuid)
           ORDER BY created_at DESC`,
          [actor.tenantId, memberId ?? null],
        );
        return { items: res.rows };
      },
    );
  }

  async askSpecialist(
    actor: AuthenticatedActor,
    input: { member_id?: string | null; question: string },
  ) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    if (!input.question?.trim()) {
      throw validationFailed('A question is required.', actor.traceId);
    }

    let memberContext: Record<string, unknown> | null = null;
    if (input.member_id) {
      memberContext = await this.db.withActorContext(
        { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
        async (exec) => {
          const profileRes = await exec.query<Record<string, unknown>>(
            `SELECT mp.age, mp.biological_sex, mp.height_cm, mp.baseline_weight_kg, mp.baseline_waist_cm,
                    mp.medical_conditions, mp.medications_supplements, mp.selected_track_code,
                    u.full_name, u.email
             FROM clinical.member_profiles mp
             JOIN identity.users u ON u.id = mp.user_id
             WHERE mp.user_id = $1 AND mp.tenant_id = $2`,
            [input.member_id, actor.tenantId],
          );
          const logsRes = await exec.query<Record<string, unknown>>(
            `SELECT log_date::text, weight_kg, waist_cm, fasting_glucose_mmol, movement_minutes, steps_count, sleep_hours
             FROM journal.daily_logs
             WHERE member_id = $1 AND tenant_id = $2
             ORDER BY log_date DESC LIMIT 14`,
            [input.member_id, actor.tenantId],
          );
          return {
            profile: profileRes.rows[0] ?? null,
            recent_logs: logsRes.rows,
          };
        },
      );
    }

    const providerConfig = await this.aiResolver.resolveEffectiveConfig(
      actor.tenantId,
      'admin_copilot',
    );
    return this.aiClient.askSpecialistQuestion({
      tenant_id: actor.tenantId,
      member_id: input.member_id ?? null,
      question: input.question.trim(),
      member_context: memberContext,
      provider_config: providerConfig,
    });
  }

  async approveSend(
    actor: AuthenticatedActor,
    draftId: string,
    input: { action: 'approve_send' | 'discard'; final_sent_text?: string | null },
  ) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const existingRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM triage.coaching_drafts WHERE id = $1 AND tenant_id = $2',
          [draftId, actor.tenantId],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Coaching draft not found', actor.traceId);
        }

        const nextStatus = input.action === 'approve_send' ? 'approved_sent' : 'discarded';
        const finalText =
          input.action === 'approve_send'
            ? input.final_sent_text ?? String(existing.ai_draft_text)
            : null;

        const updatedRes = await exec.query<Record<string, unknown>>(
          `UPDATE triage.coaching_drafts
           SET status = $3,
               reviewed_by = $4,
               final_sent_text = $5,
               reviewed_at = now()
           WHERE id = $1 AND tenant_id = $2
           RETURNING *`,
          [draftId, actor.tenantId, nextStatus, actor.actorId, finalText],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'coach_draft.approve_send',
          targetType: 'coaching_draft',
          targetId: draftId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { action: input.action },
        });
        return updatedRes.rows[0]!;
      },
    );
  }
}

@Injectable()
export class SnapAndVerifyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly aiClient: AiServiceClient,
    private readonly audit: AuditService,
  ) {}

  async presignUpload(
    actor: AuthenticatedActor,
    input: { content_type: 'image/jpeg' | 'image/png' | 'image/webp'; byte_size: number },
  ) {
    if (input.byte_size > 8_388_608) {
      throw validationFailed('Max photo upload size is 8 MB', actor.traceId);
    }
    await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);
      },
    );
    const ext = input.content_type === 'image/png' ? 'png' : input.content_type === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `meal-photos/${actor.tenantId}/${actor.actorId}/${Date.now()}.${ext}`;
    return this.storage.createPresignedUploadUrl(objectKey, input.content_type);
  }

  private async groundCandidates(tenantId: string, actor: AuthenticatedActor, raw: Awaited<ReturnType<AiServiceClient['analyzeMealPhoto']>>) {
    return this.db.withActorContext(
      { tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const grounded = [];
        for (const cand of raw.candidates) {
          const searchTerms = [
            cand.food_query,
            cand.food_name,
            ...(cand.search_keywords ?? []),
          ].filter((t): t is string => Boolean(t && t.trim()));

          let food: ReturnType<typeof normalizeFoodDto> | null = null;
          for (const term of searchTerms) {
            const res = await exec.query<FoodRow>(
              `SELECT * FROM nutrition.foods
               WHERE (tenant_id IS NULL OR tenant_id = $1)
                 AND (name ILIKE '%' || $2 || '%' OR array_to_string(local_names, ' ') ILIKE '%' || $2 || '%')
               ORDER BY (source = 'kfct_2018') DESC, name ASC
               LIMIT 1`,
              [tenantId, term.trim()],
            );
            if (res.rows[0]) {
              food = normalizeFoodDto(res.rows[0]);
              break;
            }
          }

          grounded.push({
            food_id: food?.id ?? null,
            food_name: food?.name ?? cand.food_name ?? cand.food_query,
            household_qty_label: cand.household_qty_label ?? food?.household_measure ?? null,
            estimated_grams: cand.estimated_grams,
            confidence: cand.confidence,
            estimated_kcal: food
              ? Math.round((food.kcal_per_100g * cand.estimated_grams) / 100)
              : null,
            estimated_net_carbs_g: food
              ? Math.round(((food.net_carbs_g_per_100g * cand.estimated_grams) / 100) * 10) / 10
              : null,
          });
        }
        return {
          candidates: grounded,
          clarifying_prompts: raw.clarifying_prompts.slice(0, 2),
        };
      },
    );
  }

  async analyzeMeal(
    actor: AuthenticatedActor,
    input: { object_key: string; caption?: string | null },
  ) {
    await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'snap_verify.analyze_meal',
          targetType: 'meal_photo',
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { object_key: input.object_key },
        });
      },
    );
    let imageBase64: string | null = null;
    let imageMimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';
    try {
      const buf = await this.storage.getObject(input.object_key);
      if (buf && buf.length > 0) {
        imageBase64 = buf.toString('base64');
        const lower = input.object_key.toLowerCase();
        if (lower.endsWith('.png')) imageMimeType = 'image/png';
        else if (lower.endsWith('.webp')) imageMimeType = 'image/webp';
      }
    } catch {
      // Proceed with object_key + caption if storage read fails
    }
    const aiRaw = await this.aiClient.analyzeMealPhoto({
      object_key: input.object_key,
      image_base64: imageBase64,
      image_mime_type: imageMimeType,
      caption: input.caption ?? null,
    });
    return this.groundCandidates(actor.tenantId, actor, aiRaw);
  }

  async parseText(
    actor: AuthenticatedActor,
    input: { text: string; language?: 'auto' | 'en' | 'sw' },
  ) {
    await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'snap_verify.parse_text',
          targetType: 'meal_text',
          decision: 'allow',
          requestId: actor.traceId,
        });
      },
    );
    const aiRaw = await this.aiClient.parseMealText({
      text: input.text,
      language: input.language ?? 'auto',
    });
    return this.groundCandidates(actor.tenantId, actor, aiRaw);
  }
}
