import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ErrorCode, ErrorEnvelope } from '@afyattude/shared-types';
import { FastifyReply } from 'fastify';
import { DomainError } from './errors.js';
import { extractTraceId, RequestWithActor } from './request-context.js';

@Catch()
export class ErrorEnvelopeFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequestWithActor>();
    const reply = ctx.getResponse<FastifyReply>();
    const traceId = req?.traceId ?? req?.actor?.traceId ?? extractTraceId(req);

    if (exception instanceof DomainError) {
      const status = exception.getStatus();
      const body: ErrorEnvelope = {
        error: {
          code: exception.code,
          message: exception.message,
          trace_id: exception.traceId === 'trace-unknown' ? traceId : exception.traceId,
          ...(exception.details ? { details: exception.details } : {}),
        },
      };
      void reply.status(status).send(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResp = exception.getResponse();
      if (
        rawResp &&
        typeof rawResp === 'object' &&
        'error' in rawResp &&
        typeof (rawResp as { error?: unknown }).error === 'object'
      ) {
        void reply.status(status).send(rawResp);
        return;
      }

      const message =
        typeof rawResp === 'string'
          ? rawResp
          : typeof rawResp === 'object' && rawResp !== null && 'message' in rawResp
            ? Array.isArray((rawResp as { message: unknown }).message)
              ? (rawResp as { message: string[] }).message.join('; ')
              : String((rawResp as { message: unknown }).message)
            : exception.message;

      const code: ErrorCode =
        status === HttpStatus.UNAUTHORIZED || status === HttpStatus.FORBIDDEN
          ? 'policy_denied'
          : status === HttpStatus.NOT_FOUND
            ? 'not_found'
            : status === HttpStatus.CONFLICT
              ? 'conflict'
              : 'validation_failed';

      const body: ErrorEnvelope = {
        error: {
          code,
          message,
          trace_id: traceId,
        },
      };
      void reply.status(status).send(body);
      return;
    }

    const errMessage =
      exception instanceof Error ? exception.message : 'Internal server error';
    const status = HttpStatus.INTERNAL_SERVER_ERROR;
    void reply.status(status).send({
      error: {
        code: 'validation_failed',
        message: errMessage,
        trace_id: traceId,
      },
    });
  }
}
