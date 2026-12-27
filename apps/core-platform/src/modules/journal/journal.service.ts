import { Injectable } from '@nestjs/common';
import {
  computeFastingDurationMinutes,
  computeWeeklyCheckinAverages,
} from '@afyattude/clinical-math';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService, OutboxService } from '../audit/audit-outbox.service.js';
import { conflict, notFound, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertMemberApprovedIfMember } from '../clinical/onboarding-approval.service.js';
import { SavedMealItemInput, SavedMealService } from '../nutrition/nutrition.service.js';

@Injectable()
export class JournalService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly savedMealService: SavedMealService,
  ) {}

  private normalizeMealLog(row: Record<string, unknown>) {
    return {
      ...row,
      id: String(row.id),
      log_date: String(row.log_date).slice(0, 10),
      total_kcal: Number(row.total_kcal),
      total_carbs_g: Number(row.total_carbs_g),
      total_fiber_g: Number(row.total_fiber_g),
      total_net_carbs_g: Number(row.total_net_carbs_g),
      total_protein_g: Number(row.total_protein_g),
      total_fat_g: Number(row.total_fat_g),
    };
  }

  async startFasting(
    actor: AuthenticatedActor,
    input: { protocol: '14:10' | '16:8' | '18:6' | 'custom'; target_hours: number; started_at?: string },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const active = await exec.query<{ id: string }>(
          `SELECT id FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'active'`,
          [actor.actorId, actor.tenantId],
        );
        if (active.rows[0]) {
          throw conflict('An active fasting session is already running', actor.traceId);
        }

        const startedAt = input.started_at ?? new Date().toISOString();
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.fasting_sessions
            (tenant_id, member_id, protocol, target_hours, started_at, status)
           VALUES ($1, $2, $3, $4, $5::timestamptz, 'active')
           RETURNING *`,
          [actor.tenantId, actor.actorId, input.protocol, input.target_hours, startedAt],
        );
        const session = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'fasting.start',
          targetType: 'fasting_session',
          targetId: String(session.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return {
          ...session,
          target_hours: Number(session.target_hours),
        };
      },
    );
  }

  async stopFasting(
    actor: AuthenticatedActor,
    input: { ended_at?: string; cancel?: boolean },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const activeRes = await exec.query<{ id: string; started_at: string }>(
          `SELECT id, started_at FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'active'
           ORDER BY started_at DESC LIMIT 1`,
          [actor.actorId, actor.tenantId],
        );
        const active = activeRes.rows[0];
        if (!active) {
          throw notFound('No active fasting session found', actor.traceId);
        }

        const endedAt = input.ended_at ?? new Date().toISOString();
        const durationMinutes = computeFastingDurationMinutes(active.started_at, endedAt);
        const nextStatus = input.cancel ? 'cancelled' : 'completed';

        const updatedRes = await exec.query<Record<string, unknown>>(
          `UPDATE journal.fasting_sessions
           SET ended_at = $2::timestamptz,
               computed_duration_minutes = $3,
               status = $4
           WHERE id = $1
           RETURNING *`,
          [active.id, endedAt, durationMinutes, nextStatus],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'fasting.stop',
          targetType: 'fasting_session',
          targetId: active.id,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { status: nextStatus, duration_minutes: durationMinutes },
        });

        const row = updatedRes.rows[0]!;
        return {
          ...row,
          target_hours: Number(row.target_hours),
        };
      },
    );
  }

  async getActiveFasting(actor: AuthenticatedActor) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'active'
           ORDER BY started_at DESC LIMIT 1`,
          [actor.actorId, actor.tenantId],
        );
        const row = res.rows[0];
        return {
          session: row ? { ...row, target_hours: Number(row.target_hours) } : null,
        };
      },
    );
  }

  async upsertDailyLog(
    actor: AuthenticatedActor,
    logDate: string,
    input: {
      fasting_glucose_mmol?: number | null;
      post_meal_glucose_mmol?: number | null;
      weight_kg?: number | null;
      waist_cm?: number | null;
      movement_minutes?: number;
      movement_type?: string | null;
      steps_count?: number;
      hydration_cups?: number;
      sleep_hours?: number | null;
      sleep_quality?: number | null;
      energy_level?: number | null;
      stress_level?: number | null;
      coping_strategies?: string[];
      digestive_notes?: string | null;
      symptoms_noticed?: string[];
      reflection_note?: string | null;
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.daily_logs (
            tenant_id, member_id, log_date,
            fasting_glucose_mmol, post_meal_glucose_mmol, weight_kg, waist_cm,
            movement_minutes, movement_type, steps_count, hydration_cups,
            sleep_hours, sleep_quality, energy_level, stress_level,
            coping_strategies, digestive_notes, symptoms_noticed, reflection_note, updated_at
          ) VALUES (
            $1, $2, $3::date,
            $4, $5, $6, $7,
            $8, $9, $10, $11,
            $12, $13, $14, $15,
            $16, $17, $18, $19, now()
          )
          ON CONFLICT (member_id, log_date) DO UPDATE SET
            fasting_glucose_mmol = EXCLUDED.fasting_glucose_mmol,
            post_meal_glucose_mmol = EXCLUDED.post_meal_glucose_mmol,
            weight_kg = EXCLUDED.weight_kg,
            waist_cm = EXCLUDED.waist_cm,
            movement_minutes = EXCLUDED.movement_minutes,
            movement_type = EXCLUDED.movement_type,
            steps_count = EXCLUDED.steps_count,
            hydration_cups = EXCLUDED.hydration_cups,
            sleep_hours = EXCLUDED.sleep_hours,
            sleep_quality = EXCLUDED.sleep_quality,
            energy_level = EXCLUDED.energy_level,
            stress_level = EXCLUDED.stress_level,
            coping_strategies = EXCLUDED.coping_strategies,
            digestive_notes = EXCLUDED.digestive_notes,
            symptoms_noticed = EXCLUDED.symptoms_noticed,
            reflection_note = EXCLUDED.reflection_note,
            updated_at = now()
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            logDate,
            input.fasting_glucose_mmol ?? null,
            input.post_meal_glucose_mmol ?? null,
            input.weight_kg ?? null,
            input.waist_cm ?? null,
            input.movement_minutes ?? 0,
            input.movement_type ?? null,
            input.steps_count ?? 0,
            input.hydration_cups ?? 0,
            input.sleep_hours ?? null,
            input.sleep_quality ?? null,
            input.energy_level ?? null,
            input.stress_level ?? null,
            input.coping_strategies ?? [],
            input.digestive_notes ?? null,
            input.symptoms_noticed ?? [],
            input.reflection_note ?? null,
          ],
        );

        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'journal.log_daily',
          targetType: 'daily_log',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { log_date: logDate },
        });
        return {
          ...row,
          log_date: String(row.log_date).slice(0, 10),
        };
      },
    );
  }

  async listDailyLogs(actor: AuthenticatedActor, from?: string, to?: string) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND ($3::date IS NULL OR log_date >= $3::date)
             AND ($4::date IS NULL OR log_date <= $4::date)
           ORDER BY log_date DESC`,
          [actor.actorId, actor.tenantId, from ?? null, to ?? null],
        );
        return {
          items: res.rows.map((r) => ({ ...r, log_date: String(r.log_date).slice(0, 10) })),
        };
      },
    );
  }

  async createManualMealLog(
    actor: AuthenticatedActor,
    input: {
      log_date: string;
      meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2';
      logging_method: 'manual' | 'saved_meal' | 'barcode' | 'typed_text' | 'snap_verify';
      saved_meal_id?: string | null;
      title: string;
      photo_object_key?: string | null;
      items: SavedMealItemInput[];
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const { totals, itemSnapshots } =
          await this.savedMealService.computeDeterministicTotalsForItems(
            exec,
            actor.tenantId,
            input.items,
            1,
            actor.traceId,
          );

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.meal_logs (
            tenant_id, member_id, log_date, meal_slot, logging_method,
            saved_meal_id, title, items_snapshot,
            total_kcal, total_carbs_g, total_fiber_g, total_net_carbs_g,
            total_protein_g, total_fat_g, photo_object_key
          ) VALUES (
            $1, $2, $3::date, $4, $5,
            $6, $7, $8::jsonb,
            $9, $10, $11, $12,
            $13, $14, $15
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.log_date,
            input.meal_slot,
            input.logging_method,
            input.saved_meal_id ?? null,
            input.title,
            JSON.stringify(itemSnapshots),
            totals.kcal,
            totals.carbsG,
            totals.fiberG,
            totals.netCarbsG,
            totals.proteinG,
            totals.fatG,
            input.photo_object_key ?? null,
          ],
        );
        const mealLog = this.normalizeMealLog(res.rows[0]!);

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'meal_log.create_manual',
          targetType: 'meal_log',
          targetId: String(mealLog.id),
          decision: 'allow',
          requestId: actor.traceId,
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'meal.logged',
          traceId: actor.traceId,
          payload: {
            meal_log_id: String(mealLog.id),
            member_id: actor.actorId,
            log_date: input.log_date,
            meal_slot: input.meal_slot,
            logging_method: input.logging_method,
            total_kcal: totals.kcal,
            total_net_carbs_g: totals.netCarbsG,
          },
        });

        return mealLog;
      },
    );
  }

  async confirmPlannedMeal(
    actor: AuthenticatedActor,
    input: { weekly_slot_id: string; log_date: string; portion_multiplier?: number },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const slotRes = await exec.query<{
          id: string;
          meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2';
          saved_meal_id: string | null;
          custom_food_id: string | null;
          planned_title: string | null;
          grams: string | number | null;
          portion_multiplier: string | number;
        }>(
          `SELECT ss.* FROM meal_plan.schedule_slots ss
           JOIN meal_plan.weekly_schedules ws ON ws.id = ss.schedule_id
           WHERE ss.id = $1 AND ws.tenant_id = $2`,
          [input.weekly_slot_id, actor.tenantId],
        );
        const slot = slotRes.rows[0];
        if (!slot) {
          throw notFound('Weekly schedule slot not found', actor.traceId);
        }

        const multiplier = (input.portion_multiplier ?? 1.0) * Number(slot.portion_multiplier ?? 1.0);
        let items: SavedMealItemInput[] = [];
        let title = slot.planned_title?.trim() || 'Planned Meal';

        if (slot.saved_meal_id) {
          const smRes = await exec.query<{ name: string }>(
            'SELECT name FROM nutrition.saved_meals WHERE id = $1',
            [slot.saved_meal_id],
          );
          title = smRes.rows[0]?.name ?? title;
          const smItems = await exec.query<SavedMealItemInput>(
            'SELECT food_id, grams, household_qty_label FROM nutrition.saved_meal_items WHERE saved_meal_id = $1',
            [slot.saved_meal_id],
          );
          items = smItems.rows.map((i) => ({
            food_id: i.food_id,
            grams: Number(i.grams),
            household_qty_label: i.household_qty_label,
          }));
        } else if (slot.custom_food_id) {
          const fRes = await exec.query<{ name: string; serving_grams: string | number }>(
            'SELECT name, serving_grams FROM nutrition.foods WHERE id = $1',
            [slot.custom_food_id],
          );
          if (fRes.rows[0]) {
            title = slot.planned_title?.trim() || fRes.rows[0].name;
            const slotGrams = slot.grams != null ? Number(slot.grams) : Number(fRes.rows[0].serving_grams);
            items = [{ food_id: slot.custom_food_id, grams: slotGrams }];
          }
        }

        if (items.length === 0) {
          throw validationFailed('Planned slot has no food items assigned', actor.traceId);
        }

        const { totals, itemSnapshots } =
          await this.savedMealService.computeDeterministicTotalsForItems(
            exec,
            actor.tenantId,
            items,
            multiplier,
            actor.traceId,
          );

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.meal_logs (
            tenant_id, member_id, log_date, meal_slot, logging_method,
            saved_meal_id, weekly_slot_id, title, items_snapshot,
            total_kcal, total_carbs_g, total_fiber_g, total_net_carbs_g,
            total_protein_g, total_fat_g
          ) VALUES (
            $1, $2, $3::date, $4, 'weekly_plan_confirm',
            $5, $6, $7, $8::jsonb,
            $9, $10, $11, $12,
            $13, $14
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.log_date,
            slot.meal_slot,
            slot.saved_meal_id,
            slot.id,
            title,
            JSON.stringify(itemSnapshots),
            totals.kcal,
            totals.carbsG,
            totals.fiberG,
            totals.netCarbsG,
            totals.proteinG,
            totals.fatG,
          ],
        );
        const mealLog = this.normalizeMealLog(res.rows[0]!);

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'meal_log.confirm_planned',
          targetType: 'meal_log',
          targetId: String(mealLog.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { weekly_slot_id: slot.id },
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'meal.logged',
          traceId: actor.traceId,
          payload: {
            meal_log_id: String(mealLog.id),
            member_id: actor.actorId,
            log_date: input.log_date,
            meal_slot: slot.meal_slot,
            logging_method: 'weekly_plan_confirm',
            total_kcal: totals.kcal,
            total_net_carbs_g: totals.netCarbsG,
          },
        });

        return mealLog;
      },
    );
  }

  async swapPlannedMeal(
    actor: AuthenticatedActor,
    input: {
      weekly_slot_id: string;
      log_date: string;
      saved_meal_id?: string | null;
      title: string;
      update_weekly_schedule?: boolean;
      items: SavedMealItemInput[];
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const slotRes = await exec.query<{
          id: string;
          meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2';
        }>(
          `SELECT ss.id, ss.meal_slot FROM meal_plan.schedule_slots ss
           JOIN meal_plan.weekly_schedules ws ON ws.id = ss.schedule_id
           WHERE ss.id = $1 AND ws.tenant_id = $2`,
          [input.weekly_slot_id, actor.tenantId],
        );
        const slot = slotRes.rows[0];
        if (!slot) {
          throw notFound('Weekly schedule slot not found', actor.traceId);
        }

        const { totals, itemSnapshots } =
          await this.savedMealService.computeDeterministicTotalsForItems(
            exec,
            actor.tenantId,
            input.items,
            1,
            actor.traceId,
          );

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.meal_logs (
            tenant_id, member_id, log_date, meal_slot, logging_method,
            saved_meal_id, weekly_slot_id, title, items_snapshot,
            total_kcal, total_carbs_g, total_fiber_g, total_net_carbs_g,
            total_protein_g, total_fat_g
          ) VALUES (
            $1, $2, $3::date, $4, 'weekly_plan_swap',
            $5, $6, $7, $8::jsonb,
            $9, $10, $11, $12,
            $13, $14
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.log_date,
            slot.meal_slot,
            input.saved_meal_id ?? null,
            slot.id,
            input.title,
            JSON.stringify(itemSnapshots),
            totals.kcal,
            totals.carbsG,
            totals.fiberG,
            totals.netCarbsG,
            totals.proteinG,
            totals.fatG,
          ],
        );

        // Non-destructive by default: only update shared weekly schedule if explicitly requested
        if (input.update_weekly_schedule && input.saved_meal_id) {
          await exec.query(
            'UPDATE meal_plan.schedule_slots SET saved_meal_id = $2, custom_food_id = NULL WHERE id = $1',
            [slot.id, input.saved_meal_id],
          );
        }

        const mealLog = this.normalizeMealLog(res.rows[0]!);

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'meal_log.swap_planned',
          targetType: 'meal_log',
          targetId: String(mealLog.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { update_weekly_schedule: Boolean(input.update_weekly_schedule) },
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'meal.logged',
          traceId: actor.traceId,
          payload: {
            meal_log_id: String(mealLog.id),
            member_id: actor.actorId,
            log_date: input.log_date,
            meal_slot: slot.meal_slot,
            logging_method: 'weekly_plan_swap',
            total_kcal: totals.kcal,
            total_net_carbs_g: totals.netCarbsG,
          },
        });

        return mealLog;
      },
    );
  }

  async prefillWeeklyCheckin(actor: AuthenticatedActor, weekNumber: number) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const profileRes = await exec.query<{ program_start_date: string | null }>(
          'SELECT program_start_date::text FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const startDateStr =
          profileRes.rows[0]?.program_start_date ?? new Date().toISOString().slice(0, 10);
        const weekStartMs = Date.parse(startDateStr) + (weekNumber - 1) * 7 * 86_400_000;
        const weekStartDate = new Date(weekStartMs).toISOString().slice(0, 10);
        const weekEndDate = new Date(weekStartMs + 6 * 86_400_000).toISOString().slice(0, 10);

        const dailyRes = await exec.query<{
          log_date: string;
          weight_kg: string | number | null;
          waist_cm: string | number | null;
          fasting_glucose_mmol: string | number | null;
          steps_count: number | null;
        }>(
          `SELECT log_date::text, weight_kg, waist_cm, fasting_glucose_mmol, steps_count
           FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND log_date >= $3::date AND log_date <= $4::date`,
          [actor.actorId, actor.tenantId, weekStartDate, weekEndDate],
        );

        const mealCarbsRes = await exec.query<{ log_date: string; net_carbs: string | number }>(
          `SELECT log_date::text, COALESCE(SUM(total_net_carbs_g), 0) AS net_carbs
           FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND log_date >= $3::date AND log_date <= $4::date
           GROUP BY log_date`,
          [actor.actorId, actor.tenantId, weekStartDate, weekEndDate],
        );
        const carbsByDate = new Map(mealCarbsRes.rows.map((r) => [r.log_date, Number(r.net_carbs)]));

        const allDates = new Set([
          ...dailyRes.rows.map((r) => r.log_date),
          ...mealCarbsRes.rows.map((r) => r.log_date),
        ]);
        const dailyByDate = new Map(dailyRes.rows.map((r) => [r.log_date, r]));

        const avgs = computeWeeklyCheckinAverages(
          [...allDates].map((d) => {
            const row = dailyByDate.get(d);
            return {
              weightKg: row?.weight_kg != null ? Number(row.weight_kg) : null,
              waistCm: row?.waist_cm != null ? Number(row.waist_cm) : null,
              fastingGlucoseMmol:
                row?.fasting_glucose_mmol != null ? Number(row.fasting_glucose_mmol) : null,
              dailyNetCarbsG: carbsByDate.get(d) ?? null,
              stepsCount: row?.steps_count ?? null,
            };
          }),
        );

        return {
          week_number: weekNumber,
          week_start_date: weekStartDate,
          prefilled_weight_kg: avgs.averageWeightKg,
          prefilled_waist_cm: avgs.averageWaistCm,
          prefilled_avg_fasting_glucose_mmol: avgs.averageFastingGlucoseMmol,
          prefilled_avg_daily_net_carbs_g: avgs.averageDailyNetCarbsG,
          prefilled_avg_daily_steps:
            avgs.averageStepsCount != null ? Math.round(avgs.averageStepsCount) : null,
        };
      },
    );
  }

  async submitWeeklyCheckin(
    actor: AuthenticatedActor,
    input: {
      week_number: number;
      week_start_date: string;
      confirmed_weight_kg?: number | null;
      confirmed_waist_cm?: number | null;
      wins?: string | null;
      challenges?: string | null;
      next_week_adjustments?: string | null;
    },
  ) {
    const prefill = await this.prefillWeeklyCheckin(actor, input.week_number);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.weekly_checkins (
            tenant_id, member_id, week_number, week_start_date,
            prefilled_weight_kg, prefilled_waist_cm, prefilled_avg_fasting_glucose_mmol,
            prefilled_avg_daily_net_carbs_g, prefilled_avg_daily_steps,
            confirmed_weight_kg, confirmed_waist_cm, wins, challenges, next_week_adjustments
          ) VALUES (
            $1, $2, $3, $4::date,
            $5, $6, $7,
            $8, $9,
            $10, $11, $12, $13, $14
          )
          ON CONFLICT (member_id, week_number) DO UPDATE SET
            confirmed_weight_kg = EXCLUDED.confirmed_weight_kg,
            confirmed_waist_cm = EXCLUDED.confirmed_waist_cm,
            wins = EXCLUDED.wins,
            challenges = EXCLUDED.challenges,
            next_week_adjustments = EXCLUDED.next_week_adjustments,
            submitted_at = now()
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            input.week_number,
            input.week_start_date,
            prefill.prefilled_weight_kg,
            prefill.prefilled_waist_cm,
            prefill.prefilled_avg_fasting_glucose_mmol,
            prefill.prefilled_avg_daily_net_carbs_g,
            prefill.prefilled_avg_daily_steps,
            input.confirmed_weight_kg ?? prefill.prefilled_weight_kg,
            input.confirmed_waist_cm ?? prefill.prefilled_waist_cm,
            input.wins ?? null,
            input.challenges ?? null,
            input.next_week_adjustments ?? null,
          ],
        );

        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'checkin.submit_weekly',
          targetType: 'weekly_checkin',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return row;
      },
    );
  }

  async listWeeklyThemes() {
    return this.db.withSystemContext(async (exec) => {
      const res = await exec.query<Record<string, unknown>>(
        'SELECT * FROM journal.weekly_themes ORDER BY week_number ASC',
      );
      return { themes: res.rows };
    });
  }

  async getProgressCharts(actor: AuthenticatedActor, days = 30) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const sinceDate = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
        const dailyLogs = await exec.query<Record<string, unknown>>(
          `SELECT log_date::text AS date, weight_kg, waist_cm, fasting_glucose_mmol, energy_level, stress_level
           FROM journal.daily_logs
           WHERE member_id = $1 AND tenant_id = $2 AND log_date >= $3::date
           ORDER BY log_date ASC`,
          [actor.actorId, actor.tenantId, sinceDate],
        );

        const meals = await exec.query<{ date: string; net_carbs_g: string | number }>(
          `SELECT log_date::text AS date, COALESCE(SUM(total_net_carbs_g), 0) AS net_carbs_g
           FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2 AND log_date >= $3::date
           GROUP BY log_date`,
          [actor.actorId, actor.tenantId, sinceDate],
        );
        const carbsByDate = new Map(meals.rows.map((r) => [r.date, Number(r.net_carbs_g)]));

        const fasts = await exec.query<{ date: string; total_minutes: string | number }>(
          `SELECT ended_at::date::text AS date, COALESCE(SUM(computed_duration_minutes), 0) AS total_minutes
           FROM journal.fasting_sessions
           WHERE member_id = $1 AND tenant_id = $2 AND status = 'completed' AND ended_at >= $3::timestamptz
           GROUP BY ended_at::date`,
          [actor.actorId, actor.tenantId, sinceDate],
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

        return {
          member_id: actor.actorId,
          series: [...seriesMap.values()].sort((a, b) =>
            String(a.date).localeCompare(String(b.date)),
          ),
        };
      },
    );
  }

  async upsertFertilityLog(
    actor: AuthenticatedActor,
    logDate: string,
    input: {
      cycle_day?: number | null;
      menstrual_flow?: string | null;
      ovulation_indicator?: string | null;
      basal_body_temp_c?: number | null;
      pcos_symptoms?: string[];
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        await assertMemberApprovedIfMember(exec, actor);

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO journal.fertility_logs (
            tenant_id, member_id, log_date, cycle_day, menstrual_flow,
            ovulation_indicator, basal_body_temp_c, pcos_symptoms
          ) VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8)
          ON CONFLICT (member_id, log_date) DO UPDATE SET
            cycle_day = EXCLUDED.cycle_day,
            menstrual_flow = EXCLUDED.menstrual_flow,
            ovulation_indicator = EXCLUDED.ovulation_indicator,
            basal_body_temp_c = EXCLUDED.basal_body_temp_c,
            pcos_symptoms = EXCLUDED.pcos_symptoms
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            logDate,
            input.cycle_day ?? null,
            input.menstrual_flow ?? null,
            input.ovulation_indicator ?? null,
            input.basal_body_temp_c ?? null,
            input.pcos_symptoms ?? [],
          ],
        );

        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'fertility.log_cycle',
          targetType: 'fertility_log',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return { ...row, log_date: String(row.log_date).slice(0, 10) };
      },
    );
  }

  async listFertilityLogs(actor: AuthenticatedActor, from?: string, to?: string) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM journal.fertility_logs
           WHERE member_id = $1 AND tenant_id = $2
             AND ($3::date IS NULL OR log_date >= $3::date)
             AND ($4::date IS NULL OR log_date <= $4::date)
           ORDER BY log_date DESC`,
          [actor.actorId, actor.tenantId, from ?? null, to ?? null],
        );
        return {
          items: res.rows.map((r) => ({ ...r, log_date: String(r.log_date).slice(0, 10) })),
        };
      },
    );
  }
}
