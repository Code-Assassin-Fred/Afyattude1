import { ErrorCode, ErrorEnvelope } from '@afyattude/shared-types';
import { HttpException, HttpStatus } from '@nestjs/common';

export class DomainError extends HttpException {
  public readonly code: ErrorCode;
  public readonly traceId: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    status: HttpStatus,
    code: ErrorCode,
    message: string,
    traceId = 'trace-unknown',
    details?: Record<string, unknown>,
  ) {
    const body: ErrorEnvelope = {
      error: {
        code,
        message,
        trace_id: traceId,
        ...(details ? { details } : {}),
      },
    };
    super(body, status);
    this.message = message;
    this.code = code;
    this.traceId = traceId;
    this.details = details;
  }
}

export function policyDenied(message: string, traceId = 'trace-unknown'): DomainError {
  return new DomainError(HttpStatus.FORBIDDEN, 'policy_denied', message, traceId);
}

export function unauthorized(message: string, traceId = 'trace-unknown'): DomainError {
  return new DomainError(HttpStatus.UNAUTHORIZED, 'policy_denied', message, traceId);
}

export function memberPendingApproval(
  message = 'Member enrollment is pending clinician approval',
  traceId = 'trace-unknown',
): DomainError {
  return new DomainError(HttpStatus.FORBIDDEN, 'member_pending_approval', message, traceId);
}

export function validationFailed(
  message: string,
  traceId = 'trace-unknown',
  details?: Record<string, unknown>,
): DomainError {
  return new DomainError(HttpStatus.BAD_REQUEST, 'validation_failed', message, traceId, details);
}

export function notFound(message: string, traceId = 'trace-unknown'): DomainError {
  return new DomainError(HttpStatus.NOT_FOUND, 'not_found', message, traceId);
}

export function conflict(message: string, traceId = 'trace-unknown'): DomainError {
  return new DomainError(HttpStatus.CONFLICT, 'conflict', message, traceId);
}
