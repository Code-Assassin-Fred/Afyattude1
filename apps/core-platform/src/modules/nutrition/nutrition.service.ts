import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { computeFoodPortionMacros, sumMealMacros } from '@afyattude/clinical-math';
import { DatabaseService, DbExecutor } from '../../db/database.service.js';
import { AuditService } from '../audit/audit-outbox.service.js';
import { CacheService } from '../../common/cache.service.js';
import { notFound, policyDenied, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';

export interface FoodRow extends Record<string, unknown> {
  id: string;
  tenant_id: string | null;
  source: 'kfct_2018' | 'usda_fdc' | 'open_food_facts' | 'admin_custom';
  external_id: string | null;
  barcode: string | null;
  name: string;
  local_names: string[];
  category: string;
  afyattude_group: 'approved' | 'moderate_limit' | 'avoid';
  serving_unit: string;
  serving_grams: string | number;
  household_measure: string | null;
  kcal_per_100g: string | number;
  carbs_g_per_100g: string | number;
  fiber_g_per_100g: string | number;
  net_carbs_g_per_100g: string | number;
  protein_g_per_100g: string | number;
  fat_g_per_100g: string | number;
  sugar_g_per_100g: string | number;
  glycemic_index: number | null;
}

export function normalizeFoodDto(row: FoodRow) {
  return {
    id: row.id,
    source: row.source,
    external_id: row.external_id,
    barcode: row.barcode,
    name: row.name,
    local_names: row.local_names ?? [],
    category: row.category,
    afyattude_group: row.afyattude_group,
    serving_unit: row.serving_unit,
    serving_grams: Number(row.serving_grams),
    household_measure: row.household_measure,
    kcal_per_100g: Number(row.kcal_per_100g),
    carbs_g_per_100g: Number(row.carbs_g_per_100g),
    fiber_g_per_100g: Number(row.fiber_g_per_100g),
    net_carbs_g_per_100g: Number(row.net_carbs_g_per_100g),
    protein_g_per_100g: Number(row.protein_g_per_100g),
    fat_g_per_100g: Number(row.fat_g_per_100g),
    sugar_g_per_100g: Number(row.sugar_g_per_100g),
    glycemic_index: row.glycemic_index,
  };
}

@Injectable()
export class NutritionService {
  constructor(
    private readonly db: DatabaseService,
    private readonly cache: CacheService,
    private readonly audit: AuditService,
  ) {}

  async searchFoods(
    actor: AuthenticatedActor,
    params: { q: string; source?: string; limit?: number },
  ) {
    const query = params.q.trim();
    if (!query) {
      throw validationFailed('Search query q is required', actor.traceId);
    }
    const source = params.source ?? 'all';
    const limit = Math.min(Math.max(Number(params.limit ?? 20), 1), 50);
    const cacheKey = `food_search:${actor.tenantId}:${source}:${limit}:${query.toLowerCase()}`;
    const cached = await this.cache.get<{ items: ReturnType<typeof normalizeFoodDto>[] }>(cacheKey);
    if (cached) {
      return cached;
    }

    const dbItems = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<FoodRow>(
          `SELECT * FROM nutrition.foods
           WHERE (tenant_id IS NULL OR tenant_id = $1)
             AND ($2 = 'all' OR source = $2)
             AND (
               name ILIKE '%' || $3 || '%'
               OR array_to_string(local_names, ' ') ILIKE '%' || $3 || '%'
               OR category ILIKE '%' || $3 || '%'
             )
           ORDER BY
             CASE source
               WHEN 'admin_custom' THEN 0
               WHEN 'kfct_2018' THEN 1
               WHEN 'open_food_facts' THEN 2
               ELSE 3
             END,
             name ASC
           LIMIT $4`,
          [actor.tenantId, source, query, limit],
        );
        return res.rows.map(normalizeFoodDto);
      },
    );

    let items = dbItems;

    // Optional live USDA FDC fallback when local catalog has few results and external search is requested
    if (items.length < 3 && (source === 'all' || source === 'usda_fdc')) {
      const usdaItems = await this.fetchUsdaFdcFoods(query, limit - items.length);
      if (usdaItems.length > 0) {
        const persisted = await this.upsertExternalFoods(usdaItems);
        items = [...items, ...persisted];
      }
    }

    const payload = { items: items.slice(0, limit) };
    await this.cache.set(cacheKey, payload, 1800);
    return payload;
  }

  async lookupBarcode(actor: AuthenticatedActor, barcode: string) {
    const clean = barcode.trim();
    if (!clean) {
      throw validationFailed('Barcode is required', actor.traceId);
    }
    const cacheKey = `food_barcode:${clean}`;
    const cached = await this.cache.get<ReturnType<typeof normalizeFoodDto>>(cacheKey);
    if (cached) {
      return cached;
    }

    const local = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<FoodRow>(
          `SELECT * FROM nutrition.foods
           WHERE barcode = $1 AND (tenant_id IS NULL OR tenant_id = $2)
           LIMIT 1`,
          [clean, actor.tenantId],
        );
        return res.rows[0] ? normalizeFoodDto(res.rows[0]) : null;
      },
    );

    if (local) {
      await this.cache.set(cacheKey, local, 86400);
      return local;
    }

    const offFood = await this.fetchOpenFoodFactsByBarcode(clean);
    if (!offFood) {
      throw notFound(`No food found for barcode ${clean}`, actor.traceId);
    }
    const [saved] = await this.upsertExternalFoods([offFood]);
    if (saved) {
      await this.cache.set(cacheKey, saved, 86400);
      return saved;
    }
    throw notFound(`No food found for barcode ${clean}`, actor.traceId);
  }

  async adminUpsertFood(
    actor: AuthenticatedActor,
    input: {
      id?: string | null;
      barcode?: string | null;
      name: string;
      local_names?: string[];
      category: string;
      afyattude_group: 'approved' | 'moderate_limit' | 'avoid';
      serving_unit?: string;
      serving_grams?: number;
      household_measure?: string | null;
      kcal_per_100g: number;
      carbs_g_per_100g: number;
      fiber_g_per_100g: number;
      protein_g_per_100g: number;
      fat_g_per_100g: number;
      sugar_g_per_100g?: number;
      glycemic_index?: number | null;
    },
  ) {
    assertRoles(actor.role, ['admin', 'clinician'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const id = input.id ?? crypto.randomUUID();
        const res = await exec.query<FoodRow>(
          `INSERT INTO nutrition.foods (
            id, tenant_id, source, barcode, name, local_names, category, afyattude_group,
            serving_unit, serving_grams, household_measure,
            kcal_per_100g, carbs_g_per_100g, fiber_g_per_100g, protein_g_per_100g, fat_g_per_100g,
            sugar_g_per_100g, glycemic_index, is_verified
          ) VALUES (
            $1, $2, 'admin_custom', $3, $4, $5, $6, $7,
            $8, $9, $10,
            $11, $12, $13, $14, $15,
            $16, $17, true
          )
          ON CONFLICT (id) DO UPDATE SET
            barcode = EXCLUDED.barcode,
            name = EXCLUDED.name,
            local_names = EXCLUDED.local_names,
            category = EXCLUDED.category,
            afyattude_group = EXCLUDED.afyattude_group,
            serving_unit = EXCLUDED.serving_unit,
            serving_grams = EXCLUDED.serving_grams,
            household_measure = EXCLUDED.household_measure,
            kcal_per_100g = EXCLUDED.kcal_per_100g,
            carbs_g_per_100g = EXCLUDED.carbs_g_per_100g,
            fiber_g_per_100g = EXCLUDED.fiber_g_per_100g,
            protein_g_per_100g = EXCLUDED.protein_g_per_100g,
            fat_g_per_100g = EXCLUDED.fat_g_per_100g,
            sugar_g_per_100g = EXCLUDED.sugar_g_per_100g,
            glycemic_index = EXCLUDED.glycemic_index
          RETURNING *`,
          [
            id,
            actor.tenantId,
            input.barcode ?? null,
            input.name,
            input.local_names ?? [],
            input.category,
            input.afyattude_group,
            input.serving_unit ?? '100g',
            input.serving_grams ?? 100,
            input.household_measure ?? null,
            input.kcal_per_100g,
            input.carbs_g_per_100g,
            input.fiber_g_per_100g,
            input.protein_g_per_100g,
            input.fat_g_per_100g,
            input.sugar_g_per_100g ?? 0,
            input.glycemic_index ?? null,
          ],
        );
        const food = normalizeFoodDto(res.rows[0]!);
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'admin.food_upsert',
          targetType: 'food',
          targetId: food.id,
          decision: 'allow',
          requestId: actor.traceId,
        });
        return food;
      },
    );
  }

  private async upsertExternalFoods(
    items: Array<Omit<ReturnType<typeof normalizeFoodDto>, 'id' | 'net_carbs_g_per_100g'>>,
  ) {
    if (items.length === 0) {
      return [];
    }
    return this.db.withSystemContext(async (exec) => {
      const saved: ReturnType<typeof normalizeFoodDto>[] = [];
      for (const item of items) {
        const res = await exec.query<FoodRow>(
          `INSERT INTO nutrition.foods (
            tenant_id, source, external_id, barcode, name, local_names, category, afyattude_group,
            serving_unit, serving_grams, household_measure,
            kcal_per_100g, carbs_g_per_100g, fiber_g_per_100g, protein_g_per_100g, fat_g_per_100g,
            sugar_g_per_100g, glycemic_index, is_verified
          ) VALUES (
            NULL, $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10,
            $11, $12, $13, $14, $15,
            $16, $17, true
          )
          RETURNING *`,
          [
            item.source,
            item.external_id,
            item.barcode,
            item.name,
            item.local_names,
            item.category,
            item.afyattude_group,
            item.serving_unit,
            item.serving_grams,
            item.household_measure,
            item.kcal_per_100g,
            item.carbs_g_per_100g,
            item.fiber_g_per_100g,
            item.protein_g_per_100g,
            item.fat_g_per_100g,
            item.sugar_g_per_100g,
            item.glycemic_index,
          ],
        );
        if (res.rows[0]) {
          saved.push(normalizeFoodDto(res.rows[0]));
        }
      }
      return saved;
    });
  }

  protected async fetchUsdaFdcFoods(query: string, limit: number) {
    const apiKey = process.env.USDA_FDC_API_KEY;
    if (!apiKey || process.env.DISABLE_EXTERNAL_FOOD_APIS === 'true') {
      return [];
    }
    try {
      const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(query)}&pageSize=${limit}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        return [];
      }
      const data = (await res.json()) as {
        foods?: Array<{
          fdcId: number;
          description: string;
          foodCategory?: string;
          foodNutrients?: Array<{ nutrientNumber?: string; value?: number }>;
        }>;
      };
      return (data.foods ?? []).map((f) => {
        const getNut = (num: string) =>
          Number(f.foodNutrients?.find((n) => n.nutrientNumber === num)?.value ?? 0);
        const carbs = getNut('205');
        const fiber = getNut('291');
        const netCarbs = Math.max(carbs - fiber, 0);
        return {
          source: 'usda_fdc' as const,
          external_id: String(f.fdcId),
          barcode: null,
          name: f.description,
          local_names: [],
          category: f.foodCategory ?? 'USDA Food',
          afyattude_group: netCarbs <= 10 ? ('approved' as const) : netCarbs <= 25 ? ('moderate_limit' as const) : ('avoid' as const),
          serving_unit: '100g',
          serving_grams: 100,
          household_measure: '100g',
          kcal_per_100g: getNut('208'),
          carbs_g_per_100g: carbs,
          fiber_g_per_100g: fiber,
          protein_g_per_100g: getNut('203'),
          fat_g_per_100g: getNut('204'),
          sugar_g_per_100g: getNut('269'),
          glycemic_index: null,
        };
      });
    } catch {
      return [];
    }
  }

  protected async fetchOpenFoodFactsByBarcode(barcode: string) {
    if (process.env.DISABLE_EXTERNAL_FOOD_APIS === 'true') {
      return null;
    }
    const configuredBase = process.env.OPEN_FOOD_FACTS_BASE_URL;
    const baseUrls = configuredBase
      ? [configuredBase]
      : ['https://ke.openfoodfacts.org', 'https://world.openfoodfacts.org'];

    for (const baseUrl of baseUrls) {
      try {
        const res = await fetch(`${baseUrl}/api/v2/product/${encodeURIComponent(barcode)}.json`, {
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) {
          continue;
        }
        const data = (await res.json()) as {
          status?: number;
          product?: {
            product_name?: string;
            categories?: string;
            serving_quantity?: number | string;
            serving_size?: string;
            nutriments?: Record<string, number>;
          };
        };
        if (data.status !== 1 || !data.product?.product_name) {
          continue;
        }
        const n = data.product.nutriments ?? {};
        const carbs = Number(n['carbohydrates_100g'] ?? 0);
        const fiber = Number(n['fiber_100g'] ?? 0);
        const net = Math.max(carbs - fiber, 0);
        const servingGrams = Number(data.product.serving_quantity) > 0 ? Number(data.product.serving_quantity) : 100;
        return {
          source: 'open_food_facts' as const,
          external_id: barcode,
          barcode,
          name: data.product.product_name,
          local_names: [],
          category: (data.product.categories ?? 'Packaged Food').split(',')[0]!.trim(),
          afyattude_group: net <= 10 ? ('approved' as const) : net <= 25 ? ('moderate_limit' as const) : ('avoid' as const),
          serving_unit: data.product.serving_size ?? '100g',
          serving_grams: servingGrams,
          household_measure: data.product.serving_size ?? '100g',
          kcal_per_100g: Number(n['energy-kcal_100g'] ?? 0),
          carbs_g_per_100g: carbs,
          fiber_g_per_100g: fiber,
          protein_g_per_100g: Number(n['proteins_100g'] ?? 0),
          fat_g_per_100g: Number(n['fat_100g'] ?? 0),
          sugar_g_per_100g: Number(n['sugars_100g'] ?? 0),
          glycemic_index: null,
        };
      } catch {
        continue;
      }
    }
    return null;
  }
}

@Injectable()
export class HouseholdService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  private async loadHouseholdDto(exec: DbExecutor, householdId: string, tenantId: string) {
    const hRes = await exec.query<{ id: string; name: string; invite_code: string }>(
      'SELECT id, name, invite_code FROM nutrition.households WHERE id = $1 AND tenant_id = $2',
      [householdId, tenantId],
    );
    const household = hRes.rows[0];
    if (!household) {
      return null;
    }
    const membersRes = await exec.query<Record<string, unknown>>(
      `SELECT hm.user_id, u.full_name, hm.role, hm.share_saved_meals, hm.share_weekly_schedule
       FROM nutrition.household_members hm
       JOIN identity.users u ON u.id = hm.user_id
       WHERE hm.household_id = $1
       ORDER BY hm.joined_at ASC`,
      [householdId],
    );
    return {
      ...household,
      members: membersRes.rows,
    };
  }

  async createHousehold(actor: AuthenticatedActor, input: { name: string }) {
    if (!input.name || input.name.trim().length < 2) {
      throw validationFailed('Household name must be at least 2 characters', actor.traceId);
    }
    const inviteCode = `AFY-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<{ id: string }>(
          `INSERT INTO nutrition.households (tenant_id, name, invite_code, created_by)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [actor.tenantId, input.name.trim(), inviteCode, actor.actorId],
        );
        const householdId = res.rows[0]!.id;

        await exec.query(
          `INSERT INTO nutrition.household_members
            (household_id, user_id, role, share_saved_meals, share_weekly_schedule)
           VALUES ($1, $2, 'creator', true, true)`,
          [householdId, actor.actorId],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'household.create',
          targetType: 'household',
          targetId: householdId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return (await this.loadHouseholdDto(exec, householdId, actor.tenantId))!;
      },
    );
  }

  async joinHousehold(actor: AuthenticatedActor, input: { invite_code: string }) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const hRes = await exec.query<{ id: string }>(
          'SELECT id FROM nutrition.households WHERE invite_code = $1 AND tenant_id = $2',
          [input.invite_code.trim().toUpperCase(), actor.tenantId],
        );
        const household = hRes.rows[0];
        if (!household) {
          throw notFound('Invalid household invite code', actor.traceId);
        }

        await exec.query(
          `INSERT INTO nutrition.household_members
            (household_id, user_id, role, share_saved_meals, share_weekly_schedule)
           VALUES ($1, $2, 'member', true, true)
           ON CONFLICT (household_id, user_id) DO NOTHING`,
          [household.id, actor.actorId],
        );

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'household.join',
          targetType: 'household',
          targetId: household.id,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return (await this.loadHouseholdDto(exec, household.id, actor.tenantId))!;
      },
    );
  }

  async getHousehold(actor: AuthenticatedActor, householdId: string) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const dto = await this.loadHouseholdDto(exec, householdId, actor.tenantId);
        if (!dto) {
          throw notFound('Household not found', actor.traceId);
        }
        const isMember = dto.members.some((m) => m.user_id === actor.actorId);
        if (!isMember && actor.role === 'member') {
          throw policyDenied('You do not belong to this household', actor.traceId);
        }
        return dto;
      },
    );
  }
}

export type SavedMealItemInput = {
  food_id: string;
  grams: number;
  household_qty_label?: string | null;
}

@Injectable()
export class SavedMealService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async computeDeterministicTotalsForItems(
    exec: DbExecutor,
    tenantId: string,
    items: SavedMealItemInput[],
    portionMultiplier = 1,
    traceId = 'trace-unknown',
  ) {
    const validItems = (items ?? []).filter((i) => Boolean(i.food_id));
    if (validItems.length === 0) {
      return {
        totals: { kcal: 0, carbsG: 0, fiberG: 0, netCarbsG: 0, proteinG: 0, fatG: 0 },
        itemSnapshots: [],
      };
    }

    const foodIds = [...new Set(validItems.map((i) => i.food_id))];
    const foodRes = await exec.query<FoodRow>(
      `SELECT * FROM nutrition.foods
       WHERE id = ANY($1::uuid[]) AND (tenant_id IS NULL OR tenant_id = $2)`,
      [foodIds, tenantId],
    );
    const foodsById = new Map(foodRes.rows.map((f) => [f.id, f]));

    const itemSnapshots = [];
    const macroItems = [];

    for (const item of validItems) {
      const food = foodsById.get(item.food_id);
      if (!food) {
        throw notFound(`Food ${item.food_id} not found`, traceId);
      }
      const macros = computeFoodPortionMacros(
        {
          kcalPer100g: Number(food.kcal_per_100g),
          carbsGPer100g: Number(food.carbs_g_per_100g),
          fiberGPer100g: Number(food.fiber_g_per_100g),
          proteinGPer100g: Number(food.protein_g_per_100g),
          fatGPer100g: Number(food.fat_g_per_100g),
        },
        item.grams,
        portionMultiplier,
      );
      macroItems.push(macros);
      itemSnapshots.push({
        food_id: food.id,
        name: food.name,
        grams: Math.round(item.grams * portionMultiplier * 100) / 100,
        household_qty: item.household_qty_label ?? null,
        kcal: macros.kcal,
        carbs_g: macros.carbsG,
        fiber_g: macros.fiberG,
        net_carbs_g: macros.netCarbsG,
        protein_g: macros.proteinG,
        fat_g: macros.fatG,
      });
    }

    const totals = sumMealMacros(macroItems);
    return { totals, itemSnapshots };
  }

  private async hydrateSavedMeal(exec: DbExecutor, row: Record<string, unknown>) {
    const itemsRes = await exec.query<Record<string, unknown>>(
      `SELECT food_id, grams, household_qty_label
       FROM nutrition.saved_meal_items
       WHERE saved_meal_id = $1`,
      [row.id],
    );
    return {
      ...row,
      serving_kcal: Number(row.serving_kcal),
      serving_carbs_g: Number(row.serving_carbs_g),
      serving_fiber_g: Number(row.serving_fiber_g),
      serving_net_carbs_g: Number(row.serving_net_carbs_g),
      serving_protein_g: Number(row.serving_protein_g),
      serving_fat_g: Number(row.serving_fat_g),
      items: itemsRes.rows.map((i) => ({
        food_id: i.food_id,
        grams: Number(i.grams),
        household_qty_label: i.household_qty_label,
      })),
    };
  }

  async createSavedMeal(
    actor: AuthenticatedActor,
    input: {
      name: string;
      description?: string | null;
      scope?: 'personal' | 'family' | 'admin_template';
      household_id?: string | null;
      is_favorite?: boolean;
      items?: SavedMealItemInput[];
    },
  ) {
    const scope = input.scope ?? 'personal';
    const items = input.items ?? [];
    if (scope === 'admin_template') {
      assertRoles(actor.role, ['admin', 'clinician'], actor.traceId);
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        let householdId = input.household_id ?? null;
        if (scope === 'family' && !householdId) {
          const hmRes = await exec.query<{ household_id: string }>(
            'SELECT household_id FROM nutrition.household_members WHERE user_id = $1 LIMIT 1',
            [actor.actorId],
          );
          householdId = hmRes.rows[0]?.household_id ?? null;
          if (!householdId) {
            throw validationFailed('household_id is required for family saved meals', actor.traceId);
          }
        }

        const { totals } = await this.computeDeterministicTotalsForItems(
          exec,
          actor.tenantId,
          items,
          1,
          actor.traceId,
        );

        const inserted = await exec.query<Record<string, unknown>>(
          `INSERT INTO nutrition.saved_meals (
            tenant_id, owner_user_id, household_id, scope, name, description, is_favorite,
            serving_kcal, serving_carbs_g, serving_fiber_g, serving_net_carbs_g, serving_protein_g, serving_fat_g
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, $13
          )
          RETURNING *`,
          [
            actor.tenantId,
            actor.actorId,
            householdId,
            scope,
            input.name,
            input.description ?? null,
            Boolean(input.is_favorite),
            totals.kcal,
            totals.carbsG,
            totals.fiberG,
            totals.netCarbsG,
            totals.proteinG,
            totals.fatG,
          ],
        );
        const meal = inserted.rows[0]!;

        for (const item of items) {
          if (!item.food_id) continue;
          await exec.query(
            `INSERT INTO nutrition.saved_meal_items (saved_meal_id, food_id, grams, household_qty_label)
             VALUES ($1, $2, $3, $4)`,
            [meal.id, item.food_id, item.grams, item.household_qty_label ?? null],
          );
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'saved_meal.create',
          targetType: 'saved_meal',
          targetId: String(meal.id),
          decision: 'allow',
          requestId: actor.traceId,
        });

        return this.hydrateSavedMeal(exec, meal);
      },
    );
  }

  async updateSavedMeal(
    actor: AuthenticatedActor,
    savedMealId: string,
    input: {
      name: string;
      description?: string | null;
      scope: 'personal' | 'family' | 'admin_template';
      household_id?: string | null;
      is_favorite?: boolean;
      items: SavedMealItemInput[];
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const existingRes = await exec.query<{ owner_user_id: string }>(
          'SELECT owner_user_id FROM nutrition.saved_meals WHERE id = $1 AND tenant_id = $2',
          [savedMealId, actor.tenantId],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Saved meal not found', actor.traceId);
        }
        if (existing.owner_user_id !== actor.actorId && actor.role === 'member') {
          throw policyDenied('Only owner or staff can update this saved meal', actor.traceId);
        }

        const { totals } = await this.computeDeterministicTotalsForItems(
          exec,
          actor.tenantId,
          input.items,
          1,
          actor.traceId,
        );

        const updatedRes = await exec.query<Record<string, unknown>>(
          `UPDATE nutrition.saved_meals
           SET name = $3, description = $4, scope = $5, household_id = $6, is_favorite = $7,
               serving_kcal = $8, serving_carbs_g = $9, serving_fiber_g = $10,
               serving_net_carbs_g = $11, serving_protein_g = $12, serving_fat_g = $13,
               updated_at = now()
           WHERE id = $1 AND tenant_id = $2
           RETURNING *`,
          [
            savedMealId,
            actor.tenantId,
            input.name,
            input.description ?? null,
            input.scope,
            input.household_id ?? null,
            Boolean(input.is_favorite),
            totals.kcal,
            totals.carbsG,
            totals.fiberG,
            totals.netCarbsG,
            totals.proteinG,
            totals.fatG,
          ],
        );

        await exec.query('DELETE FROM nutrition.saved_meal_items WHERE saved_meal_id = $1', [
          savedMealId,
        ]);
        for (const item of input.items) {
          await exec.query(
            `INSERT INTO nutrition.saved_meal_items (saved_meal_id, food_id, grams, household_qty_label)
             VALUES ($1, $2, $3, $4)`,
            [savedMealId, item.food_id, item.grams, item.household_qty_label ?? null],
          );
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'saved_meal.update',
          targetType: 'saved_meal',
          targetId: savedMealId,
          decision: 'allow',
          requestId: actor.traceId,
        });

        return this.hydrateSavedMeal(exec, updatedRes.rows[0]!);
      },
    );
  }

  async listSavedMeals(actor: AuthenticatedActor, scope = 'all') {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM nutrition.saved_meals
           WHERE tenant_id = $1 AND ($2 = 'all' OR scope = $2)
           ORDER BY is_favorite DESC, updated_at DESC`,
          [actor.tenantId, scope],
        );
        const items = [];
        for (const row of res.rows) {
          items.push(await this.hydrateSavedMeal(exec, row));
        }
        return { items };
      },
    );
  }
}
