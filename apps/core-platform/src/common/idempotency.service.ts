import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CacheService } from '../common/cache.service.js';
import { DatabaseService } from '../db/database.service.js';
import { conflict } from '../common/errors.js';

export interface IdempotencyRecord {
  requestHash: string;
  statusCode: number;
  responseBody: unknown;
}

/**
 * Provides 24-hour idempotency replay backed by Redis/CacheService + Postgres `outbox.idempotency_keys`.
 */
@Injectable()
export class IdempotencyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  private hashBody(body: unknown): string {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(body ?? {}))
      .digest('hex');
  }

  private cacheKey(tenantId: string, actorId: string, routeKey: string, key: string): string {
    return `idem:${tenantId}:${actorId}:${routeKey}:${key}`;
  }

  async executeIdempotent<T>(params: {
    idempotencyKey?: string;
    tenantId: string;
    actorId: string;
    routeKey: string;
    requestBody: unknown;
    traceId: string;
    statusCode?: number;
    handler: () => Promise<T>;
  }): Promise<{ statusCode: number; body: T; replayed: boolean }> {
    const key = params.idempotencyKey?.trim();
    const defaultStatus = params.statusCode ?? 200;
    if (!key) {
      const result = await params.handler();
      return { statusCode: defaultStatus, body: result, replayed: false };
    }

    const reqHash = this.hashBody(params.requestBody);
    const cKey = this.cacheKey(params.tenantId, params.actorId, params.routeKey, key);

    const cached = await this.cache.get<IdempotencyRecord>(cKey);
    if (cached) {
      if (cached.requestHash !== reqHash) {
        throw conflict('Idempotency-Key reused with different request payload', params.traceId);
      }
      return { statusCode: cached.statusCode, body: cached.responseBody as T, replayed: true };
    }

    const existing = await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<{
        request_hash: string;
        status_code: number;
        response_body: unknown;
      }>(
        `SELECT request_hash, status_code, response_body
         FROM outbox.idempotency_keys
         WHERE tenant_id = $1 AND actor_id = $2 AND route_key = $3 AND idempotency_key = $4
           AND expires_at > now()`,
        [params.tenantId, params.actorId, params.routeKey, key],
      );
      return res.rows[0] ?? null;
    });

    if (existing) {
      if (existing.request_hash !== reqHash) {
        throw conflict('Idempotency-Key reused with different request payload', params.traceId);
      }
      const record: IdempotencyRecord = {
        requestHash: existing.request_hash,
        statusCode: existing.status_code,
        responseBody: existing.response_body,
      };
      await this.cache.set(cKey, record, 86400);
      return { statusCode: existing.status_code, body: existing.response_body as T, replayed: true };
    }

    const result = await params.handler();

    await this.db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO outbox.idempotency_keys
          (idempotency_key, tenant_id, actor_id, route_key, request_hash, status_code, response_body)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         ON CONFLICT (tenant_id, actor_id, route_key, idempotency_key) DO NOTHING`,
        [
          key,
          params.tenantId,
          params.actorId,
          params.routeKey,
          reqHash,
          defaultStatus,
          JSON.stringify(result ?? {}),
        ],
      );
    });

    await this.cache.set(
      cKey,
      {
        requestHash: reqHash,
        statusCode: defaultStatus,
        responseBody: result,
      },
      86400,
    );

    return { statusCode: defaultStatus, body: result, replayed: false };
  }
}
