import crypto from 'node:crypto';
import { FastifyRequest } from 'fastify';
import { Role } from '@afyattude/shared-types';

export interface AuthenticatedActor {
  tenantId: string;
  actorId: string;
  role: Role;
  email: string;
  traceId: string;
  requestIp: string;
  userAgent: string;
}

export interface RequestWithActor extends FastifyRequest {
  actor?: AuthenticatedActor;
  traceId?: string;
}

export function extractTraceId(req?: { headers?: Record<string, unknown> }): string {
  const headerVal = req?.headers?.['x-request-id'] ?? req?.headers?.['x-trace-id'];
  if (typeof headerVal === 'string' && headerVal.trim().length > 0) {
    return headerVal.trim();
  }
  return `req_${crypto.randomUUID()}`;
}
