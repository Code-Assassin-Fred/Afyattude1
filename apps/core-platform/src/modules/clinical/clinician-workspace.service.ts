import { Injectable } from '@nestjs/common';
import { MealTrackCode } from '@afyattude/shared-types';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService } from '../audit/audit-outbox.service.js';
import { StorageService } from '../../common/storage.service.js';
import { notFound } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';

@Injectable()
export class ClinicianWorkspaceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async listRiskFlaggedCohort(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const members = await exec.query<{
          member_id: string;
          full_name: string;
          email: string | null;
          selected_track_code: MealTrackCode;
          age: number | null;
          biological_sex: string | null;
          height_cm: number | null;
          baseline_weight_kg: number | null;
          baseline_waist_cm: number | null;
          medical_conditions: string[] | null;
          medications_supplements: Array<{ name?: string }> | null;
          support_system: string | null;
          custom_carb_target_g: number | null;
          custom_protein_target_g: number | null;
          custom_fasting_protocol: string | null;
          approved_at: string | null;
          risk_bands: Record<string, string> | null;
          urgent_triage_count: string | number;
          last_log_date: string | null;
        }>(
          `SELECT
            mp.user_id AS member_id,
            u.full_name,
            u.email,
            mp.selected_track_code,
            mp.age,
            mp.biological_sex,
            mp.height_cm,
            mp.baseline_weight_kg,
            mp.baseline_waist_cm,
            mp.medical_conditions,
            mp.medications_supplements,
            mp.support_system,
            mp.custom_carb_target_g,
            mp.custom_protein_target_g,
            mp.custom_fasting_protocol,
            mp.approved_at::text,
            (
              SELECT ba.risk_bands
              FROM clinical.biomarker_assessments ba
              WHERE ba.member_id = mp.user_id AND ba.tenant_id = mp.tenant_id
              ORDER BY ba.recorded_at DESC LIMIT 1
            ) AS risk_bands,
            (
              SELECT COUNT(*)
              FROM triage.triage_requests tr
              WHERE tr.member_id = mp.user_id AND tr.tenant_id = mp.tenant_id
                AND tr.is_urgent_red_flag = true AND tr.clinician_status = 'pending_clinician_review'
            ) AS urgent_triage_count,
            (
              SELECT MAX(dl.log_date)::text
              FROM journal.daily_logs dl
              WHERE dl.member_id = mp.user_id AND dl.tenant_id = mp.tenant_id
            ) AS last_log_date
          FROM clinical.member_profiles mp
          JOIN identity.users u ON u.id = mp.user_id
          WHERE mp.tenant_id = $1 AND mp.enrollment_status = 'approved_active'`,
          [actor.tenantId],
        );

        const todayMs = Date.now();
        const items = members.rows
          .map((row) => {
            const bands = row.risk_bands ?? {};
            const highestRiskCount = Object.values(bands).filter((b) => b === 'highest').length;
            const urgentCount = Number(row.urgent_triage_count ?? 0);
            const daysSinceLastLog = row.last_log_date
              ? Math.max(0, Math.floor((todayMs - Date.parse(row.last_log_date)) / 86_400_000))
              : null;
            return {
              member_id: row.member_id,
              full_name: row.full_name,
              email: row.email,
              selected_track_code: row.selected_track_code,
              age: row.age,
              biological_sex: row.biological_sex,
              height_cm: row.height_cm != null ? Number(row.height_cm) : null,
              baseline_weight_kg: row.baseline_weight_kg != null ? Number(row.baseline_weight_kg) : null,
              baseline_waist_cm: row.baseline_waist_cm != null ? Number(row.baseline_waist_cm) : null,
              medical_conditions: row.medical_conditions ?? [],
              medications_supplements: row.medications_supplements ?? [],
              support_system: row.support_system,
              custom_carb_target_g: row.custom_carb_target_g,
              custom_protein_target_g: row.custom_protein_target_g,
              custom_fasting_protocol: row.custom_fasting_protocol,
              approved_at: row.approved_at,
              highest_risk_count: highestRiskCount,
              urgent_triage_count: urgentCount,
              days_since_last_log: daysSinceLastLog,
            };
          })
          .sort(
            (a, b) =>
              b.urgent_triage_count - a.urgent_triage_count ||
              b.highest_risk_count - a.highest_risk_count ||
              (b.days_since_last_log ?? -1) - (a.days_since_last_log ?? -1),
          );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'member.list_risk_flagged',
          targetType: 'cohort',
          decision: 'allow',
          requestId: actor.traceId,
        });

        return { items };
      },
    );
  }

  async getMemberWellnessOverlay(actor: AuthenticatedActor, memberId: string, days = 365) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const sinceDate = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
        const dailyLogs = await exec.query<Record<string, unknown>>(
          `SELECT log_date::text AS date, weight_kg, waist_cm, fasting_glucose_mmol, energy_level, stress_level
           FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2 AND log_date >= $3::date
           ORDER BY log_date ASC`,
          [memberId, actor.tenantId, sinceDate],
        );

        const meals = await exec.query<{ date: string; net_carbs_g: string | number }>(
          `SELECT log_date::text AS date, COALESCE(SUM(total_net_carbs_g), 0) AS net_carbs_g
           FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2 AND log_date >= $3::date
           GROUP BY log_date`,
          [memberId, actor.tenantId, sinceDate],
        );
        const carbsByDate = new Map(meals.rows.map((r) => [r.date, Number(r.net_carbs_g)]));

        const fasts = await exec.query<{ date: string; total_minutes: string | number }>(
          `SELECT ended_at::date::text AS date, COALESCE(SUM(computed_duration_minutes), 0) AS total_minutes
           FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'completed' AND ended_at >= $3::timestamptz
           GROUP BY ended_at::date`,
          [memberId, actor.tenantId, sinceDate],
        );
        const fastingByDate = new Map(
          fasts.rows.map((r) => [r.date, Math.round((Number(r.total_minutes) / 60) * 100) / 100]),
        );

        const seriesMap = new Map<string, Record<string, unknown>>();
        for (const log of dailyLogs.rows) {
          const d = String(log.date);
          seriesMap.set(d, {
            date: d,
            weight_kg: log.weight_kg != null ? Number(log.weight_kg) : null,
            waist_cm: log.waist_cm != null ? Number(log.waist_cm) : null,
            fasting_glucose_mmol:
              log.fasting_glucose_mmol != null ? Number(log.fasting_glucose_mmol) : null,
            net_carbs_g: carbsByDate.get(d) ?? null,
            fasting_hours: fastingByDate.get(d) ?? null,
            energy_level: log.energy_level != null ? Number(log.energy_level) : null,
            stress_level: log.stress_level != null ? Number(log.stress_level) : null,
          });
        }
        for (const [d, carbs] of carbsByDate) {
          if (!seriesMap.has(d)) {
            seriesMap.set(d, {
              date: d,
              weight_kg: null,
              waist_cm: null,
              fasting_glucose_mmol: null,
              net_carbs_g: carbs,
              fasting_hours: fastingByDate.get(d) ?? null,
              energy_level: null,
              stress_level: null,
            });
          }
        }

        const series = [...seriesMap.values()].sort((a, b) =>
          String(a.date).localeCompare(String(b.date)),
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'clinician.wellness_overlay.read',
          targetType: 'member',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return { member_id: memberId, series };
      },
    );
  }

  async getMealAuditStream(actor: AuthenticatedActor, memberId: string) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2
           ORDER BY logged_at DESC LIMIT 100`,
          [memberId, actor.tenantId],
        );
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'clinician.meal_audit.read',
          targetType: 'member',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
        });
        return { items: res.rows };
      },
    );
  }

  async updateProtocol(
    actor: AuthenticatedActor,
    memberId: string,
    input: {
      selected_track_code?: MealTrackCode;
      custom_carb_target_g?: number | null;
      custom_protein_target_g?: number | null;
      custom_fasting_protocol?: string | null;
    },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `UPDATE clinical.member_profiles
           SET selected_track_code = COALESCE($3, selected_track_code),
               custom_carb_target_g = $4,
               custom_protein_target_g = $5,
               custom_fasting_protocol = $6,
               updated_at = now()
           WHERE user_id = $1 AND tenant_id = $2
           RETURNING *`,
          [
            memberId,
            actor.tenantId,
            input.selected_track_code ?? null,
            input.custom_carb_target_g ?? null,
            input.custom_protein_target_g ?? null,
            input.custom_fasting_protocol ?? null,
          ],
        );
        if (!res.rows[0]) {
          throw notFound('Member profile not found', actor.traceId);
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'member.update_protocol',
          targetType: 'member_profile',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { selected_track_code: input.selected_track_code ?? null },
        });
        return res.rows[0];
      },
    );
  }

  async removeMember(actor: AuthenticatedActor, memberId: string) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `UPDATE clinical.member_profiles
           SET enrollment_status = 'paused', updated_at = now()
           WHERE user_id = $1 AND tenant_id = $2
           RETURNING user_id AS member_id, enrollment_status`,
          [memberId, actor.tenantId],
        );
        if (!res.rows[0]) {
          throw notFound('Member profile not found', actor.traceId);
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'member.remove',
          targetType: 'member_profile',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
        });
        return res.rows[0];
      },
    );
  }

  async scheduleLabFollowup(
    actor: AuthenticatedActor,
    memberId: string,
    input: {
      milestone: 'day_30' | 'day_60' | 'day_90' | 'month_6' | 'custom';
      due_date: string;
      ordered_markers: string[];
      notes?: string | null;
    },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO clinical.lab_followups
            (tenant_id, member_id, clinician_id, milestone, due_date, ordered_markers, notes)
           VALUES ($1, $2, $3, $4, $5::date, $6, $7)
           RETURNING *`,
          [
            actor.tenantId,
            memberId,
            actor.actorId,
            input.milestone,
            input.due_date,
            input.ordered_markers,
            input.notes ?? null,
          ],
        );
        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'lab_followup.schedule',
          targetType: 'lab_followup',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return row;
      },
    );
  }

  async generateConsultationPdf(actor: AuthenticatedActor, memberId: string) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    const summaryData = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const userRes = await exec.query<{ full_name: string; email: string }>(
          'SELECT full_name, email FROM identity.users WHERE id = $1 AND tenant_id = $2',
          [memberId, actor.tenantId],
        );
        const profileRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
          [memberId, actor.tenantId],
        );
        const scorecardRes = await exec.query<Record<string, unknown>>(
          `SELECT * FROM clinical.biomarker_assessments
           WHERE member_id = $1 AND tenant_id = $2
           ORDER BY recorded_at DESC LIMIT 1`,
          [memberId, actor.tenantId],
        );
        if (!userRes.rows[0]) {
          throw notFound('Member not found', actor.traceId);
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'consultation.export_pdf',
          targetType: 'member',
          targetId: memberId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return {
          user: userRes.rows[0],
          profile: profileRes.rows[0] ?? {},
          scorecard: scorecardRes.rows[0] ?? {},
        };
      },
    );

    const pdfContent = buildMinimalPdfDocument(
      `Afyattude Clinical Consultation Summary`,
      [
        `Member: ${summaryData.user.full_name} (${summaryData.user.email})`,
        `Track: ${String(summaryData.profile.selected_track_code ?? 'moderate')}`,
        `BMI: ${String(summaryData.scorecard.computed_bmi ?? 'N/A')} | WHtR: ${String(summaryData.scorecard.computed_whtr ?? 'N/A')} | HOMA-IR: ${String(summaryData.scorecard.computed_homa_ir ?? 'N/A')}`,
        `Generated At: ${new Date().toISOString()}`,
      ],
    );

    const objectKey = `consultations/${actor.tenantId}/${memberId}/consultation-${Date.now()}.pdf`;
    await this.storage.putObject(objectKey, pdfContent, 'application/pdf');
    const downloadUrl = await this.storage.createPresignedDownloadUrl(objectKey);

    return { object_key: objectKey, download_url: downloadUrl };
  }
}

/**
 * Generates a valid, deterministic single-page PDF 1.4 buffer with Helvetica text lines.
 */
export function buildMinimalPdfDocument(title: string, lines: string[]): Buffer {
  const escapePdfText = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textOps = [
    'BT',
    '/F1 14 Tf',
    '50 760 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 10 Tf',
    ...lines.map((line) => `0 -18 Td (${escapePdfText(line)}) Tj`),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(textOps, 'utf8')} >> stream\n${textOps}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}
