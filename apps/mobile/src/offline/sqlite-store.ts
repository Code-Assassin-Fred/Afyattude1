import { generateUuidV4, type CoreSchemas, type NutritionSchemas } from '@afyattude/api-client';
import type { ActionId } from '@afyattude/shared-types';
import type { SQLiteBindValue } from 'expo-sqlite';
import { splitActionId } from '../utils/parity';

export type SyncStatus = 'pending' | 'syncing' | 'failed_retryable';

export interface PendingMutationRow {
  id: number;
  idempotency_key: string;
  action_id: ActionId;
  object_type: string;
  action: string;
  payload_json: string;
  created_at: string;
  retry_count: number;
  sync_status: SyncStatus;
  last_error: string | null;
}

export interface SQLiteRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface SQLiteAdapter {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: unknown[]): Promise<SQLiteRunResult>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
}

const SCHEMA_STATEMENTS = `
CREATE TABLE IF NOT EXISTS foods_cache (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  barcode TEXT,
  name TEXT NOT NULL,
  local_names_json TEXT NOT NULL,
  category TEXT NOT NULL,
  afyattude_group TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_meals_cache (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  household_id TEXT,
  name TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_schedule_cache (
  schedule_date TEXT PRIMARY KEY,
  day_of_week INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS active_fasting_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pending_mutations_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  action_id TEXT NOT NULL,
  object_type TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  last_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_pending_mutations_fifo
  ON pending_mutations_queue (sync_status, created_at, id);
`;

/** Narrows an arbitrary parameter to a value expo-sqlite can bind (string | number | null | boolean | Uint8Array). */
export function toBindValue(value: unknown): SQLiteBindValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Uint8Array) return value;
  return JSON.stringify(value);
}

export async function createExpoSqliteAdapter(
  databaseName = 'afyattude_offline.db',
): Promise<SQLiteAdapter> {
  const sqlite = await import('expo-sqlite');
  const db = await sqlite.openDatabaseAsync(databaseName);
  const bind = (params: unknown[]): SQLiteBindValue[] => params.map(toBindValue);
  return {
    execAsync: (sql: string) => db.execAsync(sql),
    runAsync: (sql: string, params: unknown[] = []) => db.runAsync(sql, bind(params)),
    getAllAsync: <T>(sql: string, params: unknown[] = []) => db.getAllAsync<T>(sql, bind(params)),
    getFirstAsync: <T>(sql: string, params: unknown[] = []) =>
      db.getFirstAsync<T>(sql, bind(params)),
  };
}

interface StoredFoodRow {
  id: string;
  source: string;
  barcode: string | null;
  name: string;
  local_names_json: string;
  category: string;
  afyattude_group: string;
  payload_json: string;
  updated_at: string;
}

interface StoredSavedMealRow {
  id: string;
  scope: string;
  household_id: string | null;
  name: string;
  payload_json: string;
  updated_at: string;
}

interface StoredWeeklyScheduleRow {
  schedule_date: string;
  day_of_week: number;
  payload_json: string;
  updated_at: string;
}

/**
 * Deterministic in-memory SQLite-compatible adapter for Vitest and non-native environments.
 */
export function createInMemorySqliteAdapter(): SQLiteAdapter {
  const foodsCache = new Map<string, StoredFoodRow>();
  const savedMealsCache = new Map<string, StoredSavedMealRow>();
  const weeklyScheduleCache = new Map<string, StoredWeeklyScheduleRow>();
  let activeFastingCache: CoreSchemas['FastingSession'] | null = null;
  const pendingMutations: PendingMutationRow[] = [];
  let autoIncrementId = 1;

  return {
    async execAsync(_sql: string): Promise<void> {
      // Schema creation is represented by initialized in-memory tables.
    },

    async runAsync(sql: string, params: unknown[] = []): Promise<SQLiteRunResult> {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT OR REPLACE INTO foods_cache')) {
        const [
          id,
          source,
          barcode,
          name,
          localNamesJson,
          category,
          afyattudeGroup,
          payloadJson,
          updatedAt,
        ] = params as [string, string, string | null, string, string, string, string, string, string];
        foodsCache.set(id, {
          id,
          source,
          barcode,
          name,
          local_names_json: localNamesJson,
          category,
          afyattude_group: afyattudeGroup,
          payload_json: payloadJson,
          updated_at: updatedAt,
        });
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith('INSERT OR REPLACE INTO saved_meals_cache')) {
        const [id, scope, householdId, name, payloadJson, updatedAt] = params as [
          string,
          string,
          string | null,
          string,
          string,
          string,
        ];
        savedMealsCache.set(id, {
          id,
          scope,
          household_id: householdId,
          name,
          payload_json: payloadJson,
          updated_at: updatedAt,
        });
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith('INSERT OR REPLACE INTO weekly_schedule_cache')) {
        const [scheduleDate, dayOfWeek, payloadJson, updatedAt] = params as [
          string,
          number,
          string,
          string,
        ];
        weeklyScheduleCache.set(scheduleDate, {
          schedule_date: scheduleDate,
          day_of_week: dayOfWeek,
          payload_json: payloadJson,
          updated_at: updatedAt,
        });
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith('INSERT OR REPLACE INTO active_fasting_cache')) {
        activeFastingCache = JSON.parse(String(params[0])) as CoreSchemas['FastingSession'];
        return { lastInsertRowId: 1, changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM active_fasting_cache')) {
        const changes = activeFastingCache ? 1 : 0;
        activeFastingCache = null;
        return { lastInsertRowId: 0, changes };
      }

      if (normalized.startsWith('INSERT INTO pending_mutations_queue')) {
        const [idempotencyKey, actionId, objectType, action, payloadJson, createdAt] = params as [
          string,
          ActionId,
          string,
          string,
          string,
          string,
        ];
        const existing = pendingMutations.find((m) => m.idempotency_key === idempotencyKey);
        if (existing) {
          throw new Error(`UNIQUE constraint failed: pending_mutations_queue.idempotency_key`);
        }
        const row: PendingMutationRow = {
          id: autoIncrementId++,
          idempotency_key: idempotencyKey,
          action_id: actionId,
          object_type: objectType,
          action,
          payload_json: payloadJson,
          created_at: createdAt,
          retry_count: 0,
          sync_status: 'pending',
          last_error: null,
        };
        pendingMutations.push(row);
        return { lastInsertRowId: row.id, changes: 1 };
      }

      if (normalized.startsWith("UPDATE pending_mutations_queue SET sync_status = 'syncing'")) {
        const [id] = params as [number];
        const row = pendingMutations.find((m) => m.id === id);
        if (!row) return { lastInsertRowId: 0, changes: 0 };
        row.sync_status = 'syncing';
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith("UPDATE pending_mutations_queue SET sync_status = 'failed_retryable'")) {
        const [lastError, id] = params as [string, number];
        const row = pendingMutations.find((m) => m.id === id);
        if (!row) return { lastInsertRowId: 0, changes: 0 };
        row.sync_status = 'failed_retryable';
        row.retry_count += 1;
        row.last_error = lastError;
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM pending_mutations_queue WHERE id = ?')) {
        const [id] = params as [number];
        const idx = pendingMutations.findIndex((m) => m.id === id);
        if (idx === -1) return { lastInsertRowId: 0, changes: 0 };
        pendingMutations.splice(idx, 1);
        return { lastInsertRowId: 0, changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM pending_mutations_queue')) {
        const count = pendingMutations.length;
        pendingMutations.length = 0;
        return { lastInsertRowId: 0, changes: count };
      }

      throw new Error(`Unsupported SQL in in-memory adapter: ${normalized}`);
    },

    async getAllAsync<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM pending_mutations_queue')) {
        let rows = [...pendingMutations];
        if (normalized.includes("sync_status IN ('pending', 'syncing', 'failed_retryable')")) {
          rows = rows.filter(
            r => r.sync_status === 'pending' || r.sync_status === 'syncing' || r.sync_status === 'failed_retryable',
          );
        }
        rows.sort((a, b) => {
          const cmp = a.created_at.localeCompare(b.created_at);
          return cmp !== 0 ? cmp : a.id - b.id;
        });
        return rows.map((r) => ({ ...r })) as unknown as T[];
      }

      if (normalized.includes('FROM foods_cache')) {
        const query = String(params[0] ?? '')
          .replace(/^%|%$/g, '')
          .toLowerCase();
        const sourceFilter = params.length > 2 ? String(params[2]) : undefined;
        let rows = Array.from(foodsCache.values());
        if (query) {
          rows = rows.filter(
            (r) =>
              r.name.toLowerCase().includes(query) ||
              r.local_names_json.toLowerCase().includes(query),
          );
        }
        if (sourceFilter) {
          rows = rows.filter((r) => r.source === sourceFilter);
        }
        return rows.map((r) => ({ payload_json: r.payload_json })) as unknown as T[];
      }

      if (normalized.includes('FROM saved_meals_cache')) {
        const scopeFilter = params.length > 0 ? String(params[0]) : undefined;
        let rows = Array.from(savedMealsCache.values());
        if (scopeFilter) {
          rows = rows.filter((r) => r.scope === scopeFilter);
        }
        return rows.map((r) => ({ payload_json: r.payload_json })) as unknown as T[];
      }

      return [];
    },

    async getFirstAsync<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM foods_cache WHERE barcode = ?')) {
        const barcode = String(params[0] ?? '');
        const match = Array.from(foodsCache.values()).find((r) => r.barcode === barcode);
        return match ? ({ payload_json: match.payload_json } as unknown as T) : null;
      }

      if (normalized.includes('FROM weekly_schedule_cache WHERE schedule_date = ?')) {
        const date = String(params[0] ?? '');
        const match = weeklyScheduleCache.get(date);
        return match ? ({ payload_json: match.payload_json } as unknown as T) : null;
      }

      if (normalized.includes('FROM active_fasting_cache')) {
        return activeFastingCache
          ? ({ payload_json: JSON.stringify(activeFastingCache) } as unknown as T)
          : null;
      }

      if (normalized.includes('FROM pending_mutations_queue WHERE id = ?')) {
        const id = Number(params[0]);
        const match = pendingMutations.find((r) => r.id === id);
        return match ? ({ ...match } as unknown as T) : null;
      }

      if (normalized.includes('COUNT(*) AS count FROM pending_mutations_queue')) {
        const count = pendingMutations.filter(
          (r) =>
            r.sync_status === 'pending' ||
            r.sync_status === 'syncing' ||
            r.sync_status === 'failed_retryable',
        ).length;
        return { count } as unknown as T;
      }

      return null;
    },
  };
}

export class OfflineStore {
  private initialized = false;

  constructor(private readonly db: SQLiteAdapter) {}

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }
    await this.db.execAsync(SCHEMA_STATEMENTS);
    this.initialized = true;
  }

  private async ensureInit(): Promise<void> {
    if (!this.initialized) {
      await this.init();
    }
  }

  async upsertFoods(foods: NutritionSchemas['FoodItem'][]): Promise<void> {
    await this.ensureInit();
    const now = new Date().toISOString();
    for (const food of foods) {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO foods_cache
         (id, source, barcode, name, local_names_json, category, afyattude_group, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          food.id,
          food.source,
          food.barcode ?? null,
          food.name,
          JSON.stringify(food.local_names ?? []),
          food.category,
          food.afyattude_group,
          JSON.stringify(food),
          now,
        ],
      );
    }
  }

  async searchFoods(
    query: string,
    source?: 'all' | NutritionSchemas['FoodSource'],
  ): Promise<NutritionSchemas['FoodItem'][]> {
    await this.ensureInit();
    const like = `%${query.trim()}%`;
    const filterBySource = source && source !== 'all';
    const sql = filterBySource
      ? `SELECT payload_json FROM foods_cache WHERE (LOWER(name) LIKE LOWER(?) OR LOWER(local_names_json) LIKE LOWER(?)) AND source = ? ORDER BY name ASC LIMIT 50`
      : `SELECT payload_json FROM foods_cache WHERE (LOWER(name) LIKE LOWER(?) OR LOWER(local_names_json) LIKE LOWER(?)) ORDER BY name ASC LIMIT 50`;
    const params = filterBySource ? [like, like, source] : [like, like];
    const rows = await this.db.getAllAsync<{ payload_json: string }>(sql, params);
    return rows.map((r) => JSON.parse(r.payload_json) as NutritionSchemas['FoodItem']);
  }

  async lookupBarcode(barcode: string): Promise<NutritionSchemas['FoodItem'] | null> {
    await this.ensureInit();
    const row = await this.db.getFirstAsync<{ payload_json: string }>(
      `SELECT payload_json FROM foods_cache WHERE barcode = ? LIMIT 1`,
      [barcode.trim()],
    );
    return row ? (JSON.parse(row.payload_json) as NutritionSchemas['FoodItem']) : null;
  }

  async upsertSavedMeals(meals: NutritionSchemas['SavedMeal'][]): Promise<void> {
    await this.ensureInit();
    const now = new Date().toISOString();
    for (const meal of meals) {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO saved_meals_cache
         (id, scope, household_id, name, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [meal.id, meal.scope, meal.household_id ?? null, meal.name, JSON.stringify(meal), now],
      );
    }
  }

  async listSavedMeals(
    scope?: 'all' | 'personal' | 'family' | 'admin_template',
  ): Promise<NutritionSchemas['SavedMeal'][]> {
    await this.ensureInit();
    const filterScope = scope && scope !== 'all';
    const sql = filterScope
      ? `SELECT payload_json FROM saved_meals_cache WHERE scope = ? ORDER BY name ASC`
      : `SELECT payload_json FROM saved_meals_cache ORDER BY name ASC`;
    const rows = await this.db.getAllAsync<{ payload_json: string }>(
      sql,
      filterScope ? [scope] : [],
    );
    return rows.map((r) => JSON.parse(r.payload_json) as NutritionSchemas['SavedMeal']);
  }

  async saveWeeklyScheduleToday(
    response: NutritionSchemas['TodayPlannedMealsResponse'],
  ): Promise<void> {
    await this.ensureInit();
    await this.db.runAsync(
      `INSERT OR REPLACE INTO weekly_schedule_cache
       (schedule_date, day_of_week, payload_json, updated_at)
       VALUES (?, ?, ?, ?)`,
      [
        response.date,
        response.day_of_week,
        JSON.stringify(response),
        new Date().toISOString(),
      ],
    );
  }

  async getWeeklyScheduleToday(
    date: string,
  ): Promise<NutritionSchemas['TodayPlannedMealsResponse'] | null> {
    await this.ensureInit();
    const row = await this.db.getFirstAsync<{ payload_json: string }>(
      `SELECT payload_json FROM weekly_schedule_cache WHERE schedule_date = ? LIMIT 1`,
      [date],
    );
    return row
      ? (JSON.parse(row.payload_json) as NutritionSchemas['TodayPlannedMealsResponse'])
      : null;
  }

  async saveActiveFasting(session: CoreSchemas['FastingSession'] | null): Promise<void> {
    await this.ensureInit();
    if (!session) {
      await this.db.runAsync('DELETE FROM active_fasting_cache');
      return;
    }
    await this.db.runAsync(
      'INSERT OR REPLACE INTO active_fasting_cache (id, payload_json) VALUES (1, ?)',
      [JSON.stringify(session)],
    );
  }

  async getActiveFasting(): Promise<CoreSchemas['FastingSession'] | null> {
    await this.ensureInit();
    const row = await this.db.getFirstAsync<{ payload_json: string }>(
      'SELECT payload_json FROM active_fasting_cache WHERE id = 1',
    );
    return row ? (JSON.parse(row.payload_json) as CoreSchemas['FastingSession']) : null;
  }

  async markLocalPlannedSlotStatus(
    date: string,
    weeklySlotId: string,
    status: 'confirmed' | 'swapped',
  ): Promise<void> {
    const cached = await this.getWeeklyScheduleToday(date);
    if (!cached) {
      return;
    }
    const updated: NutritionSchemas['TodayPlannedMealsResponse'] = {
      ...cached,
      slots: cached.slots.map((slot) =>
        slot.weekly_slot_id === weeklySlotId ? { ...slot, status } : slot,
      ),
    };
    await this.saveWeeklyScheduleToday(updated);
  }

  async enqueueMutation(input: {
    actionId: ActionId;
    payload: Record<string, unknown>;
    idempotencyKey?: string;
    createdAt?: string;
  }): Promise<PendingMutationRow> {
    await this.ensureInit();
    const { objectType, action } = splitActionId(input.actionId);
    const idempotencyKey = input.idempotencyKey ?? generateUuidV4();
    const createdAt = input.createdAt ?? new Date().toISOString();
    const payloadJson = JSON.stringify(input.payload);

    const res = await this.db.runAsync(
      `INSERT INTO pending_mutations_queue
       (idempotency_key, action_id, object_type, action, payload_json, created_at, retry_count, sync_status, last_error)
       VALUES (?, ?, ?, ?, ?, ?, 0, 'pending', NULL)`,
      [idempotencyKey, input.actionId, objectType, action, payloadJson, createdAt],
    );

    const inserted = await this.db.getFirstAsync<PendingMutationRow>(
      `SELECT * FROM pending_mutations_queue WHERE id = ?`,
      [res.lastInsertRowId],
    );

    return (
      inserted ?? {
        id: res.lastInsertRowId,
        idempotency_key: idempotencyKey,
        action_id: input.actionId,
        object_type: objectType,
        action,
        payload_json: payloadJson,
        created_at: createdAt,
        retry_count: 0,
        sync_status: 'pending',
        last_error: null,
      }
    );
  }

  async listPendingMutations(): Promise<PendingMutationRow[]> {
    await this.ensureInit();
    return this.db.getAllAsync<PendingMutationRow>(
      `SELECT * FROM pending_mutations_queue
       WHERE sync_status IN ('pending', 'syncing', 'failed_retryable')
       ORDER BY created_at ASC, id ASC`,
    );
  }

  async listAllMutations(): Promise<PendingMutationRow[]> {
    await this.ensureInit();
    return this.db.getAllAsync<PendingMutationRow>(
      `SELECT * FROM pending_mutations_queue ORDER BY created_at ASC, id ASC`,
    );
  }

  async markMutationSyncing(id: number): Promise<void> {
    await this.ensureInit();
    await this.db.runAsync(
      `UPDATE pending_mutations_queue SET sync_status = 'syncing' WHERE id = ?`,
      [id],
    );
  }

  async markMutationRetryableFailure(id: number, errorMessage: string): Promise<void> {
    await this.ensureInit();
    await this.db.runAsync(
      `UPDATE pending_mutations_queue
       SET sync_status = 'failed_retryable', retry_count = retry_count + 1, last_error = ?
       WHERE id = ?`,
      [errorMessage, id],
    );
  }

  async removeMutation(id: number): Promise<void> {
    await this.ensureInit();
    await this.db.runAsync(`DELETE FROM pending_mutations_queue WHERE id = ?`, [id]);
  }

  async getPendingCount(): Promise<number> {
    await this.ensureInit();
    const row = await this.db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM pending_mutations_queue WHERE sync_status IN ('pending', 'syncing', 'failed_retryable')`,
    );
    return Number(row?.count ?? 0);
  }
}
