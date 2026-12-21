import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DbExecutor } from '../../db/database.service.js';

export interface AuditLogInput {
  tenantId: string;
  actorId?: string | null;
  actorRole?: string | null;
  actionId: string;
  targetType: string;
  targetId?: string | null;
  decision: 'allow' | 'deny';
  requestId: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  async record(db: DbExecutor, entry: AuditLogInput): Promise<void> {
    await db.query(
      `INSERT INTO audit.audit_log
        (tenant_id, actor_id, actor_role, action_id, target_type, target_id, decision, request_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        entry.tenantId,
        entry.actorId ?? null,
        entry.actorRole ?? null,
        entry.actionId,
        entry.targetType,
        entry.targetId ?? null,
        entry.decision,
        entry.requestId,
        JSON.stringify(entry.metadata ?? {}),
      ],
    );
  }
}

export interface OutboxEnqueueInput {
  tenantId: string;
  actorId: string;
  eventType: string;
  traceId: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class OutboxService {
  async enqueue(db: DbExecutor, input: OutboxEnqueueInput): Promise<string> {
    const eventId = crypto.randomUUID();
    const envelope = {
      event_id: eventId,
      event_type: input.eventType,
      occurred_at: new Date().toISOString(),
      tenant_id: input.tenantId,
      actor_id: input.actorId,
      trace_id: input.traceId,
      payload: input.payload,
    };
    const topic = `afyattude.${input.tenantId}.${input.eventType}`;
    await db.query(
      `INSERT INTO outbox.events (id, tenant_id, topic, payload)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [eventId, input.tenantId, topic, JSON.stringify(envelope)],
    );
    return eventId;
  }
}
