import { Injectable } from '@nestjs/common';
import { computeWeeklyCheckinAverages, round2 } from '@afyattude/clinical-math';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService, OutboxService } from '../audit/audit-outbox.service.js';
import { AiServiceClient } from '../../common/ai-service.client.js';
import { StorageService } from '../../common/storage.service.js';
import { notFound, policyDenied } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';
import { buildMinimalPdfDocument } from './clinician-workspace.service.js';

@Injectable()
export class ReportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly aiClient: AiServiceClient,
    private readonly storage: StorageService,
  ) {}

  async generateReport(
    actor: AuthenticatedActor,
    input: {
      member_id: string;
      report_period: 'weekly' | 'monthly' | 'day_90' | 'month_6';
      period_start: string;
      period_end: string;
    },
  ) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);

    const computed = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const dailyRes = await exec.query<{
          log_date: string;
          weight_kg: string | number | null;
          waist_cm: string | number | null;
          fasting_glucose_mmol: string | number | null;
          steps_count: number | null;
          sleep_hours: string | number | null;
          energy_level: number | null;
          stress_level: number | null;
        }>(
          `SELECT log_date::text, weight_kg, waist_cm, fasting_glucose_mmol,
                  steps_count, sleep_hours, energy_level, stress_level
           FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND log_date >= $3::date AND log_date <= $4::date
           ORDER BY log_date ASC`,
          [input.member_id, actor.tenantId, input.period_start, input.period_end],
        );

        const mealsRes = await exec.query<{ log_date: string; net_carbs: string | number }>(
          `SELECT log_date::text, COALESCE(SUM(total_net_carbs_g), 0) AS net_carbs
           FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND log_date >= $3::date AND log_date <= $4::date
           GROUP BY log_date`,
          [input.member_id, actor.tenantId, input.period_start, input.period_end],
        );
        const carbsByDate = new Map(mealsRes.rows.map((r) => [r.log_date, Number(r.net_carbs)]));

        const fastsRes = await exec.query<{ count: string | number; avg_minutes: string | number | null }>(
          `SELECT COUNT(*) AS count, AVG(computed_duration_minutes) AS avg_minutes
           FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'completed'
             AND started_at >= $3::timestamptz AND started_at <= ($4::date + INTERVAL '1 day')`,
          [input.member_id, actor.tenantId, input.period_start, input.period_end],
        );

        const allDates = new Set<string>([
          ...dailyRes.rows.map((r) => r.log_date),
          ...mealsRes.rows.map((r) => r.log_date),
        ]);
        const dailyByDate = new Map(dailyRes.rows.map((r) => [r.log_date, r]));

        const checkinInputs = [...allDates].map((d) => {
          const row = dailyByDate.get(d);
          return {
            weightKg: row?.weight_kg != null ? Number(row.weight_kg) : null,
            waistCm: row?.waist_cm != null ? Number(row.waist_cm) : null,
            fastingGlucoseMmol:
              row?.fasting_glucose_mmol != null ? Number(row.fasting_glucose_mmol) : null,
            dailyNetCarbsG: carbsByDate.get(d) ?? null,
            stepsCount: row?.steps_count ?? null,
          };
        });

        const averages = computeWeeklyCheckinAverages(checkinInputs);

        const avgOf = (vals: number[]) =>
          vals.length > 0 ? round2(vals.reduce((a, b) => a + b, 0) / vals.length) : null;

        const firstWeight = dailyRes.rows.find((r) => r.weight_kg != null)?.weight_kg;
        const lastWeight = [...dailyRes.rows].reverse().find((r) => r.weight_kg != null)?.weight_kg;
        const weightDelta =
          firstWeight != null && lastWeight != null
            ? round2(Number(lastWeight) - Number(firstWeight))
            : null;

        return {
          days_logged: dailyRes.rows.length,
          avg_weight_kg: averages.averageWeightKg,
          avg_waist_cm: averages.averageWaistCm,
          avg_fasting_glucose_mmol: averages.averageFastingGlucoseMmol,
          avg_daily_net_carbs_g: averages.averageDailyNetCarbsG,
          avg_daily_steps: averages.averageStepsCount != null ? Math.round(averages.averageStepsCount) : null,
          avg_sleep_hours: avgOf(
            dailyRes.rows.filter((r) => r.sleep_hours != null).map((r) => Number(r.sleep_hours)),
          ),
          avg_energy_level: avgOf(
            dailyRes.rows.filter((r) => r.energy_level != null).map((r) => Number(r.energy_level)),
          ),
          avg_stress_level: avgOf(
            dailyRes.rows.filter((r) => r.stress_level != null).map((r) => Number(r.stress_level)),
          ),
          weight_delta_kg: weightDelta,
          completed_fasts_count: Number(fastsRes.rows[0]?.count ?? 0),
          avg_fasting_hours:
            fastsRes.rows[0]?.avg_minutes != null
              ? round2(Number(fastsRes.rows[0].avg_minutes) / 60)
              : null,
        };
      },
    );

    const aiNarrativeDraft = await this.aiClient.draftReportNarrative({
      tenant_id: actor.tenantId,
      member_id: input.member_id,
      report_period: input.report_period,
      computed_metrics: computed,
    });

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        // Always created in pending_clinician_review so RLS hides it from member until clinician approves
        const inserted = await exec.query<Record<string, unknown>>(
          `INSERT INTO clinical.progress_reports (
            tenant_id, member_id, report_period, period_start, period_end,
            computed_metrics, ai_narrative_draft, review_status
          ) VALUES (
            $1, $2, $3, $4::date, $5::date,
            $6::jsonb, $7, 'pending_clinician_review'
          )
          RETURNING *`,
          [
            actor.tenantId,
            input.member_id,
            input.report_period,
            input.period_start,
            input.period_end,
            JSON.stringify(computed),
            aiNarrativeDraft,
          ],
        );

        const report = inserted.rows[0]!;
        const actionId =
          input.report_period === 'weekly' ? 'report.generate_weekly' : 'report.generate_monthly';

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId,
          targetType: 'progress_report',
          targetId: String(report.id),
          decision: 'allow',
          requestId: actor.traceId,
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'report.ready_for_review',
          traceId: actor.traceId,
          payload: {
            report_id: String(report.id),
            member_id: input.member_id,
            report_period: input.report_period,
            period_start: input.period_start,
            period_end: input.period_end,
            review_status: 'pending_clinician_review',
          },
        });

        return report;
      },
    );
  }

  async listClinicianQueue(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['clinician', 'coach', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM clinical.progress_reports
           WHERE tenant_id = $1 AND review_status = 'pending_clinician_review'
           ORDER BY created_at DESC`,
          [actor.tenantId],
        );
        return { items: res.rows };
      },
    );
  }

  async approveRelease(
    actor: AuthenticatedActor,
    reportId: string,
    input: { decision: 'approved_released' | 'rejected'; final_narrative?: string | null },
  ) {
    assertRoles(actor.role, ['clinician', 'admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const existingRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.progress_reports WHERE id = $1 AND tenant_id = $2',
          [reportId, actor.tenantId],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Progress report not found', actor.traceId);
        }

        const finalNarrative =
          input.final_narrative ?? String(existing.ai_narrative_draft ?? '');
        const releasedAt = input.decision === 'approved_released' ? new Date().toISOString() : null;

        let pdfObjectKey: string | null = null;
        if (input.decision === 'approved_released') {
          pdfObjectKey = `reports/${actor.tenantId}/${String(existing.member_id)}/${reportId}.pdf`;
          const pdfBuf = buildMinimalPdfDocument(
            `Afyattude ${String(existing.report_period).toUpperCase()} Progress Report`,
            [
              `Period: ${String(existing.period_start).slice(0, 10)} to ${String(existing.period_end).slice(0, 10)}`,
              `Metrics: ${JSON.stringify(existing.computed_metrics)}`,
              `Clinician Note: ${finalNarrative}`,
            ],
          );
          await this.storage.putObject(pdfObjectKey, pdfBuf, 'application/pdf');
        }

        const updatedRes = await exec.query<Record<string, unknown>>(
          `UPDATE clinical.progress_reports
           SET review_status = $3,
               reviewed_by = $4,
               final_narrative = $5,
               pdf_object_key = $6,
               released_to_member_at = $7::timestamptz
           WHERE id = $1 AND tenant_id = $2
           RETURNING *`,
          [
            reportId,
            actor.tenantId,
            input.decision,
            actor.actorId,
            finalNarrative,
            pdfObjectKey,
            releasedAt,
          ],
        );
        const updated = updatedRes.rows[0]!;

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'report.clinician_approve_release',
          targetType: 'progress_report',
          targetId: reportId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { decision: input.decision },
        });

        if (input.decision === 'approved_released') {
          await this.outbox.enqueue(exec, {
            tenantId: actor.tenantId,
            actorId: actor.actorId,
            eventType: 'report.released',
            traceId: actor.traceId,
            payload: {
              report_id: reportId,
              member_id: String(existing.member_id),
              reviewed_by: actor.actorId,
              report_period: String(existing.report_period),
              released_at: releasedAt!,
            },
          });
        }

        return updated;
      },
    );
  }

  async listMyReleased(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, member_id, report_period, period_start, period_end,
                  computed_metrics, review_status, final_narrative, pdf_object_key,
                  released_to_member_at, created_at
           FROM clinical.progress_reports
           WHERE tenant_id = $1 AND member_id = $2 AND review_status = 'approved_released'
           ORDER BY released_to_member_at DESC`,
          [actor.tenantId, actor.actorId],
        );
        return { items: res.rows };
      },
    );
  }

  async exportReportPdf(actor: AuthenticatedActor, reportId: string) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.progress_reports WHERE id = $1 AND tenant_id = $2',
          [reportId, actor.tenantId],
        );
        const report = res.rows[0];
        if (!report) {
          throw notFound('Progress report not found or not released', actor.traceId);
        }
        if (actor.role === 'member' && report.review_status !== 'approved_released') {
          throw policyDenied('Report is awaiting clinician approval', actor.traceId);
        }

        let objectKey = report.pdf_object_key as string | null;
        if (!objectKey) {
          objectKey = `reports/${actor.tenantId}/${String(report.member_id)}/${reportId}.pdf`;
          const pdfBuf = buildMinimalPdfDocument(
            `Afyattude ${String(report.report_period).toUpperCase()} Report`,
            [
              `Metrics: ${JSON.stringify(report.computed_metrics)}`,
              `Summary: ${String(report.final_narrative ?? report.ai_narrative_draft ?? '')}`,
            ],
          );
          await this.storage.putObject(objectKey, pdfBuf, 'application/pdf');
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'report.export_pdf',
          targetType: 'progress_report',
          targetId: reportId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        const downloadUrl = await this.storage.createPresignedDownloadUrl(objectKey);
        return { object_key: objectKey, download_url: downloadUrl };
      },
    );
  }
}
