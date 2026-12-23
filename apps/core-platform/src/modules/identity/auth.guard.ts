import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Role } from '@afyattude/shared-types';
import { extractTraceId, RequestWithActor } from '../../common/request-context.js';
import { policyDenied, unauthorized } from '../../common/errors.js';
import { CryptoAuthService } from './crypto-auth.service.js';

/**
 * Authenticates requests either via `Authorization: Bearer <EdDSA JWT>` or
 * trusted internal BFF headers (`X-Tenant-Id`, `X-Actor-Id`, `X-Actor-Role`)
 * signed/accompanied by `X-Internal-Service-Secret`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(CryptoAuthService) private readonly cryptoAuth: CryptoAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithActor>();
    const traceId = extractTraceId(req);
    req.traceId = traceId;

    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      try {
        const claims = await this.cryptoAuth.verifyAccessToken(token);
        req.actor = {
          tenantId: claims.tenant_id,
          actorId: claims.sub,
          role: claims.role,
          email: claims.email,
          traceId,
          requestIp: String(req.ip ?? '127.0.0.1'),
          userAgent: String(req.headers['user-agent'] ?? 'unknown'),
        };
        return true;
      } catch (error) {
        console.warn(
          'Access token verification failed:',
          error instanceof Error ? error.message : 'Unknown verification error',
        );
        throw unauthorized('Invalid or expired access token', traceId);
      }
    }

    const internalSecret = req.headers['x-internal-service-secret'];
    const expectedSecret = process.env.INTERNAL_SERVICE_SECRET ?? 'dev-internal-secret';
    const tenantId = req.headers['x-tenant-id'];
    const actorId = req.headers['x-actor-id'];
    const actorRole = req.headers['x-actor-role'];

    if (
      typeof internalSecret === 'string' &&
      internalSecret === expectedSecret &&
      typeof tenantId === 'string' &&
      typeof actorId === 'string' &&
      typeof actorRole === 'string'
    ) {
      req.actor = {
        tenantId,
        actorId,
        role: actorRole as Role,
        email: String(req.headers['x-actor-email'] ?? ''),
        traceId,
        requestIp: String(req.ip ?? '127.0.0.1'),
        userAgent: String(req.headers['user-agent'] ?? 'bff-proxy'),
      };
      return true;
    }

    throw unauthorized('Authentication required', traceId);
  }
}

export function assertRoles(actorRole: Role, allowedRoles: ReadonlyArray<Role>, traceId: string): void {
  if (!allowedRoles.includes(actorRole)) {
    throw policyDenied(`Role '${actorRole}' is not permitted for this action`, traceId);
  }
}
