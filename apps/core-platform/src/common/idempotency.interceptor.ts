import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { from, lastValueFrom, Observable } from 'rxjs';
import { IdempotencyService } from './idempotency.service.js';
import { extractTraceId, RequestWithActor } from './request-context.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SYSTEM_ZERO_UUID = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithActor>();
    const reply = http.getResponse<FastifyReply>();
    const method = req.method.toUpperCase();

    if (!MUTATING_METHODS.has(method)) {
      return next.handle();
    }

    const rawKey = req.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey) {
      return next.handle();
    }

    const traceId = req.traceId ?? req.actor?.traceId ?? extractTraceId(req);
    const tenantId = req.actor?.tenantId ?? SYSTEM_ZERO_UUID;
    const actorId = req.actor?.actorId ?? SYSTEM_ZERO_UUID;
    const routePath = req.url.split('?')[0] ?? req.url;
    const routeKey = `${method}:${routePath}`;

    const declaredStatus = Reflect.getMetadata('__httpCode__', context.getHandler()) as
      | number
      | undefined;
    const defaultStatus = declaredStatus ?? (method === 'POST' ? 201 : 200);

    return from(
      this.idempotency
        .executeIdempotent({
          idempotencyKey,
          tenantId,
          actorId,
          routeKey,
          requestBody: req.body ?? {},
          traceId,
          statusCode: defaultStatus,
          handler: () => lastValueFrom(next.handle()),
        })
        .then((res) => {
          void reply.code(res.statusCode);
          if (res.replayed) {
            void reply.header('x-idempotent-replayed', 'true');
          }
          return res.body;
        }),
    );
  }
}
