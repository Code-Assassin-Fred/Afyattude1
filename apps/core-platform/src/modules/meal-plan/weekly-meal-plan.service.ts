import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MealTrackCode } from '@afyattude/shared-types';
import { DatabaseService, DbExecutor } from '../../db/database.service.js';
import { AuditService } from '../audit/audit-outbox.service.js';
import { notFound, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';

export type ScheduleSlotInput = {
  day_of_week: number;
  meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2';
  saved_meal_id?: string | null;
  custom_food_id?: string | null;
  portion_multiplier?: number;
  notes?: string | null;
}

export interface WeeklyScheduleInput {
  id?: string | null;
  name: string;
  household_id?: string | null;
  track_code?: MealTrackCode | null;
  auto_rollover?: boolean;
  slots: ScheduleSlotInput[];
}

@Injectable()
export class WeeklyMealPlanService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  private async hydrateSchedule(exec: DbExecutor, row: Record<string, unknown>) {
    const slotsRes = await exec.query<Record<string, unknown>>(
      `SELECT id, day_of_week, meal_slot, saved_meal_id, custom_food_id, portion_multiplier, notes
       FROM meal_plan.schedule_slots
       WHERE schedule_id = $1
       ORDER BY day_of_week ASC, meal_slot ASC`,
      [row.id],
    );
    return {
      ...row,
      slots: slotsRes.rows.map((s) => ({
        ...s,
        day_of_week: Number(s.day_of_week),
        portion_multiplier: Number(s.portion_multiplier),
      })),
    };
  }

  async upsertSchedule(
    actor: AuthenticatedActor,
    input: WeeklyScheduleInput,
    isAdminTemplate = false,
  ) {
    if (isAdminTemplate) {
      assertRoles(actor.role, ['admin', 'clinician'], actor.traceId);
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const scheduleId = input.id ?? crypto.randomUUID();
        const ownerUserId = isAdminTemplate || input.household_id ? null : actor.actorId;

        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO meal_plan.weekly_schedules (
            id, tenant_id, owner_user_id, household_id, track_code,
            is_admin_template, name, is_active, auto_rollover
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            household_id = EXCLUDED.household_id,
            track_code = EXCLUDED.track_code,
            auto_rollover = EXCLUDED.auto_rollover,
            is_active = true
          RETURNING *`,
          [
            scheduleId,
            actor.tenantId,
            ownerUserId,
            input.household_id ?? null,
            input.track_code ?? null,
            isAdminTemplate,
            input.name,
            input.auto_rollover ?? true,
          ],
        );

        await exec.query('DELETE FROM meal_plan.schedule_slots WHERE schedule_id = $1', [
          scheduleId,
        ]);

        for (const slot of input.slots) {
          await exec.query(
            `INSERT INTO meal_plan.schedule_slots
              (schedule_id, day_of_week, meal_slot, saved_meal_id, custom_food_id, portion_multiplier, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              scheduleId,
              slot.day_of_week,
              slot.meal_slot,
              slot.saved_meal_id ?? null,
              slot.custom_food_id ?? null,
              slot.portion_multiplier ?? 1.0,
              slot.notes ?? null,
            ],
          );
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: isAdminTemplate ? 'admin.template_upsert' : 'weekly_plan.upsert',
          targetType: 'weekly_schedule',
          targetId: scheduleId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return this.hydrateSchedule(exec, res.rows[0]!);
      },
    );
  }

  async applyTemplate(
    actor: AuthenticatedActor,
    input: { template_id: string; household_id?: string | null },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const tmplRes = await exec.query<Record<string, unknown>>(
          `SELECT * FROM meal_plan.weekly_schedules
           WHERE id = $1 AND tenant_id = $2 AND is_admin_template = true`,
          [input.template_id, actor.tenantId],
        );
        const template = tmplRes.rows[0];
        if (!template) {
          throw notFound('Admin meal plan template not found', actor.traceId);
        }

        const slotsRes = await exec.query<ScheduleSlotInput>(
          `SELECT day_of_week, meal_slot, saved_meal_id, custom_food_id, portion_multiplier, notes
           FROM meal_plan.schedule_slots WHERE schedule_id = $1`,
          [input.template_id],
        );

        const newId = crypto.randomUUID();
        const ownerUserId = input.household_id ? null : actor.actorId;
        const inserted = await exec.query<Record<string, unknown>>(
          `INSERT INTO meal_plan.weekly_schedules
            (id, tenant_id, owner_user_id, household_id, track_code, is_admin_template, name, is_active, auto_rollover)
           VALUES ($1, $2, $3, $4, $5, false, $6, true, true)
           RETURNING *`,
          [
            newId,
            actor.tenantId,
            ownerUserId,
            input.household_id ?? null,
            template.track_code,
            `${String(template.name)} (My Plan)`,
          ],
        );

        for (const slot of slotsRes.rows) {
          await exec.query(
            `INSERT INTO meal_plan.schedule_slots
              (schedule_id, day_of_week, meal_slot, saved_meal_id, custom_food_id, portion_multiplier, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              newId,
              slot.day_of_week,
              slot.meal_slot,
              slot.saved_meal_id ?? null,
              slot.custom_food_id ?? null,
              slot.portion_multiplier ?? 1.0,
              slot.notes ?? null,
            ],
          );
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'weekly_plan.apply_template',
          targetType: 'weekly_schedule',
          targetId: newId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { template_id: input.template_id },
        });

        return this.hydrateSchedule(exec, inserted.rows[0]!);
      },
    );
  }

  async getTodayPlannedMeals(actor: AuthenticatedActor, dateStr?: string) {
    const targetDate = dateStr ?? new Date().toISOString().slice(0, 10);
    const parsed = new Date(`${targetDate}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      throw validationFailed('Invalid date format (expected YYYY-MM-DD)', actor.traceId);
    }
    // ISO day of week: 1=Mon .. 7=Sun
    const jsDay = parsed.getUTCDay();
    const dayOfWeek = jsDay === 0 ? 7 : jsDay;

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        // Prioritize household schedule, then personal active schedule
        const schedRes = await exec.query<{ id: string }>(
          `SELECT id FROM meal_plan.weekly_schedules
           WHERE tenant_id = $1 AND is_active = true AND is_admin_template = false
             AND (
               household_id IN (
                 SELECT household_id FROM nutrition.household_members
                 WHERE user_id = $2 AND share_weekly_schedule = true
               )
               OR owner_user_id = $2
             )
           ORDER BY (household_id IS NOT NULL) DESC, created_at DESC
           LIMIT 1`,
          [actor.tenantId, actor.actorId],
        );
        const scheduleId = schedRes.rows[0]?.id;
        if (!scheduleId) {
          return { date: targetDate, day_of_week: dayOfWeek, slots: [] };
        }

        const slotsRes = await exec.query<{
          id: string;
          meal_slot: string;
          saved_meal_id: string | null;
          custom_food_id: string | null;
          portion_multiplier: string | number;
          saved_meal_name: string | null;
          food_name: string | null;
        }>(
          `SELECT ss.id, ss.meal_slot, ss.saved_meal_id, ss.custom_food_id, ss.portion_multiplier,
                  sm.name AS saved_meal_name, f.name AS food_name
           FROM meal_plan.schedule_slots ss
           LEFT JOIN nutrition.saved_meals sm ON sm.id = ss.saved_meal_id
           LEFT JOIN nutrition.foods f ON f.id = ss.custom_food_id
           WHERE ss.schedule_id = $1 AND ss.day_of_week = $2
           ORDER BY ss.meal_slot ASC`,
          [scheduleId, dayOfWeek],
        );

        const logsRes = await exec.query<{ weekly_slot_id: string; logging_method: string }>(
          `SELECT weekly_slot_id, logging_method
           FROM journal.meal_logs
           WHERE member_id = $1 AND tenant_id = $2 AND log_date = $3::date AND weekly_slot_id IS NOT NULL`,
          [actor.actorId, actor.tenantId, targetDate],
        );
        const logStatusBySlot = new Map(
          logsRes.rows.map((l) => [
            l.weekly_slot_id,
            l.logging_method === 'weekly_plan_swap' ? 'swapped' : 'confirmed',
          ]),
        );

        const slots = [];
        for (const s of slotsRes.rows) {
          let savedMeal = null;
          if (s.saved_meal_id) {
            const smRes = await exec.query<Record<string, unknown>>(
              'SELECT * FROM nutrition.saved_meals WHERE id = $1',
              [s.saved_meal_id],
            );
            if (smRes.rows[0]) {
              const itemsRes = await exec.query<Record<string, unknown>>(
                'SELECT food_id, grams, household_qty_label FROM nutrition.saved_meal_items WHERE saved_meal_id = $1',
                [s.saved_meal_id],
              );
              savedMeal = {
                ...smRes.rows[0],
                serving_kcal: Number(smRes.rows[0].serving_kcal),
                serving_carbs_g: Number(smRes.rows[0].serving_carbs_g),
                serving_fiber_g: Number(smRes.rows[0].serving_fiber_g),
                serving_net_carbs_g: Number(smRes.rows[0].serving_net_carbs_g),
                serving_protein_g: Number(smRes.rows[0].serving_protein_g),
                serving_fat_g: Number(smRes.rows[0].serving_fat_g),
                items: itemsRes.rows.map((i) => ({
                  food_id: i.food_id,
                  grams: Number(i.grams),
                  household_qty_label: i.household_qty_label,
                })),
              };
            }
          }

          slots.push({
            weekly_slot_id: s.id,
            meal_slot: s.meal_slot,
            status: logStatusBySlot.get(s.id) ?? 'unconfirmed',
            planned_title: s.saved_meal_name ?? s.food_name ?? null,
            portion_multiplier: Number(s.portion_multiplier),
            saved_meal: savedMeal,
          });
        }

        return {
          date: targetDate,
          day_of_week: dayOfWeek,
          slots,
        };
      },
    );
  }
}
