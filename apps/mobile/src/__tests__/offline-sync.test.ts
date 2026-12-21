import { AfyattudeApiError, type RequestOptions } from '@afyattude/api-client';
import type { ActionId } from '@afyattude/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemorySqliteAdapter, OfflineStore } from '../offline/sqlite-store';
import { SyncWorker, type ActionExecutor } from '../offline/sync-worker';

const error = (status: number) =>
  new AfyattudeApiError(status, {
    error: {
      code: 'validation_failed',
      message: `HTTP ${status}`,
      trace_id: 'test-trace',
    },
  });

function createWorker(
  executeAction: ActionExecutor['executeAction'],
  store = new OfflineStore(createInMemorySqliteAdapter()),
) {
  return { store, worker: new SyncWorker(store, { executeAction }) };
}

describe('offline mutation sync', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('removes a mutation after a successful 2xx action response', async () => {
    let calls = 0;
    const executeAction: ActionExecutor['executeAction'] = async <TReq, TRes>(
      _objectType: string,
      _action: string,
      _payload: TReq,
      _options?: RequestOptions,
    ): Promise<TRes> => {
      calls += 1;
      return JSON.parse('{"ok":true}') as TRes;
    };
    const { store, worker } = createWorker(executeAction);
    await worker.executeOrQueue({
      isOnline: false,
      actionId: 'journal.log_daily',
      payload: { log_date: '2026-12-21' },
    });

    const result = await worker.drainQueue();
    expect(result.succeeded).toBe(1);
    expect(result.remainingPending).toBe(0);
    expect(calls).toBe(1);
  });

  it('drops a non-retryable 4xx response but keeps 408 and 429 for retry', async () => {
    const cases = [
      { status: 422, remains: 0, dropped: 1 },
      { status: 408, remains: 1, dropped: 0 },
      { status: 429, remains: 1, dropped: 0 },
    ];

    for (const testCase of cases) {
      const { store, worker } = createWorker(async () => {
        throw error(testCase.status);
      });
      await worker.executeOrQueue({
        isOnline: false,
        actionId: 'meal_log.create_manual',
        payload: { title: 'Meal' },
      });

      const result = await worker.drainQueue();
      expect(result.remainingPending).toBe(testCase.remains);
      expect(result.droppedPermanent).toHaveLength(testCase.dropped);
      expect(await store.getPendingCount()).toBe(testCase.remains);
    }
  });

  it('keeps 5xx and network failures queued for retry', async () => {
    for (const failure of [error(500), new Error('network unavailable')]) {
      const { store, worker } = createWorker(async () => {
        throw failure;
      });
      await worker.executeOrQueue({
        isOnline: false,
        actionId: 'checkin.submit_weekly',
        payload: { week_number: 1 },
      });

      const result = await worker.drainQueue();
      expect(result.retryableFailed).toBe(1);
      expect(result.remainingPending).toBe(1);
      expect(await store.getPendingCount()).toBe(1);
    }
  });

  it('reuses the exact idempotency key after a retryable failure', async () => {
    const keys: string[] = [];
    let attempts = 0;
    const executeAction: ActionExecutor['executeAction'] = async <TReq, TRes>(
      _object: string,
      _action: string,
      _payload: TReq,
      options?: RequestOptions,
    ): Promise<TRes> => {
      keys.push(options?.idempotencyKey ?? '');
      attempts += 1;
      if (attempts === 1) throw error(503);
      return JSON.parse('{}') as TRes;
    };
    const { store, worker } = createWorker(executeAction);

    const queued = await worker.executeOrQueue({
      isOnline: false,
      actionId: 'meal_log.confirm_planned',
      payload: { weekly_slot_id: 'slot-1', log_date: '2026-12-21' },
    });
    const key = queued.row?.idempotency_key;
    expect(key).toBeTruthy();

    await worker.drainQueue();
    expect((await store.listPendingMutations())[0]?.idempotency_key).toBe(key);
    await worker.drainQueue();

    expect(keys).toEqual([key, key]);
    expect(await store.getPendingCount()).toBe(0);
  });

  it('preserves strict FIFO when the first item fails temporarily', async () => {
    const sent: ActionId[] = [];
    const { worker } = createWorker(async (_object, action) => {
      sent.push(`meal_log.${action}` as ActionId);
      throw error(503);
    });
    await worker.executeOrQueue({ isOnline: false, actionId: 'meal_log.confirm_planned', payload: { id: 1 } });
    await worker.executeOrQueue({ isOnline: false, actionId: 'meal_log.create_manual', payload: { id: 2 } });

    const result = await worker.drainQueue();
    expect(sent).toEqual(['meal_log.confirm_planned']);
    expect(result.remainingPending).toBe(2);
  });

  it('retries rows left in syncing state after an interrupted process', async () => {
    const store = new OfflineStore(createInMemorySqliteAdapter());
    const row = await store.enqueueMutation({
      actionId: 'fasting.start',
      payload: { protocol: '16:8' },
    });
    await store.markMutationSyncing(row.id);

    expect(await store.getPendingCount()).toBe(1);
    expect(await store.listPendingMutations()).toHaveLength(1);
  });

  it('persists the active fasting timer locally until the member ends it', async () => {
    const adapter = createInMemorySqliteAdapter();
    const store = new OfflineStore(adapter);
    const session = {
      id: 'local-fast',
      member_id: 'member-1',
      protocol: '16:8',
      target_hours: 16,
      started_at: '2026-12-21T07:00:00.000Z',
      status: 'active' as const,
    };

    await store.saveActiveFasting(session);
    const restoredStore = new OfflineStore(adapter);
    expect(await restoredStore.getActiveFasting()).toEqual(session);

    await restoredStore.saveActiveFasting(null);
    expect(await store.getActiveFasting()).toBeNull();
  });
});
