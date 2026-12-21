import { AfyattudeApiError, type AfyattudeApiClient } from '@afyattude/api-client';
import type { ActionId } from '@afyattude/shared-types';
import type { OfflineStore, PendingMutationRow } from './sqlite-store';

export interface DroppedMutationInfo {
  id: number;
  idempotencyKey: string;
  actionId: ActionId;
  code: string;
  message: string;
}

export interface SyncedMutationInfo {
  idempotencyKey: string;
  actionId: ActionId;
  response: unknown;
}

export interface SyncDrainResult {
  attempted: number;
  succeeded: number;
  droppedPermanent: DroppedMutationInfo[];
  retryableFailed: number;
  remainingPending: number;
  syncedMutations: SyncedMutationInfo[];
}

export function isPermanentMutationError(err: unknown): boolean {
  if (!(err instanceof AfyattudeApiError)) {
    return false;
  }
  // Only a completed client error can be discarded. Server failures stay retryable
  // even when their error envelope reuses a validation or policy error code.
  return err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429;
}

export type ActionExecutor = Pick<AfyattudeApiClient, 'executeAction'>;

export class SyncWorker {
  private activeDrain: Promise<SyncDrainResult> | null = null;

  constructor(
    private readonly store: OfflineStore,
    private readonly apiClient: ActionExecutor,
  ) {}

  async drainQueue(): Promise<SyncDrainResult> {
    if (this.activeDrain) {
      return this.activeDrain;
    }
    this.activeDrain = this.performDrain().finally(() => {
      this.activeDrain = null;
    });
    return this.activeDrain;
  }

  private async performDrain(): Promise<SyncDrainResult> {
    const queue = await this.store.listPendingMutations();
    let attempted = 0;
    let succeeded = 0;
    let retryableFailed = 0;
    const droppedPermanent: DroppedMutationInfo[] = [];
    const syncedMutations: SyncedMutationInfo[] = [];

    for (const row of queue) {
      attempted += 1;
      await this.store.markMutationSyncing(row.id);

      let parsedPayload: Record<string, unknown>;
      try {
        parsedPayload = JSON.parse(row.payload_json) as Record<string, unknown>;
      } catch {
        // Never discard a mutation without a successful response or a permanent 4xx.
        await this.store.markMutationRetryableFailure(row.id, 'Corrupted offline payload JSON');
        retryableFailed += 1;
        break;
      }

      try {
        const response = await this.apiClient.executeAction(row.object_type, row.action, parsedPayload, {
          idempotencyKey: row.idempotency_key,
        });
        await this.store.removeMutation(row.id);
        succeeded += 1;
        syncedMutations.push({
          idempotencyKey: row.idempotency_key,
          actionId: row.action_id,
          response,
        });
      } catch (err) {
        if (isPermanentMutationError(err)) {
          const apiErr = err as AfyattudeApiError;
          await this.store.removeMutation(row.id);
          droppedPermanent.push({
            id: row.id,
            idempotencyKey: row.idempotency_key,
            actionId: row.action_id,
            code: apiErr.code,
            message: apiErr.message,
          });
          continue;
        }

        const errMessage = err instanceof Error ? err.message : 'Network or server failure';
        await this.store.markMutationRetryableFailure(row.id, errMessage);
        retryableFailed += 1;
        // Stop draining on transient failure to preserve strict FIFO ordering across dependent mutations.
        break;
      }
    }

    const remainingPending = await this.store.getPendingCount();
    return {
      attempted,
      succeeded,
      droppedPermanent,
      retryableFailed,
      remainingPending,
      syncedMutations,
    };
  }

  /**
   * Executes a governed mutation immediately when online, or queues it offline with a stable UUID idempotency key.
   * If a live request fails due to network/5xx error, it falls back into the durable offline queue with the exact same UUID key.
   */
  async executeOrQueue(input: {
    isOnline: boolean;
    actionId: ActionId;
    payload: Record<string, unknown>;
    idempotencyKey?: string;
  }): Promise<{
    mode: 'synced' | 'queued';
    row?: PendingMutationRow;
    response?: unknown;
    idempotencyKey: string;
  }> {
    const queuedRow = await this.store.enqueueMutation({
      actionId: input.actionId,
      payload: input.payload,
      idempotencyKey: input.idempotencyKey,
    });

    if (!input.isOnline) {
      return {
        mode: 'queued',
        row: queuedRow,
        idempotencyKey: queuedRow.idempotency_key,
      };
    }

    const drainResult = await this.drainQueue();
    if (drainResult.droppedPermanent.length > 0) {
      const dropped = drainResult.droppedPermanent.find(
        (d) => d.idempotencyKey === queuedRow.idempotency_key,
      );
      if (dropped) {
        throw new Error(`${dropped.code}: ${dropped.message}`);
      }
    }

    if (drainResult.retryableFailed > 0 || drainResult.remainingPending > 0) {
      return {
        mode: 'queued',
        row: queuedRow,
        idempotencyKey: queuedRow.idempotency_key,
      };
    }

    return {
      mode: 'synced',
      idempotencyKey: queuedRow.idempotency_key,
      response: drainResult.syncedMutations.find(
        (item) => item.idempotencyKey === queuedRow.idempotency_key,
      )?.response,
    };
  }
}
