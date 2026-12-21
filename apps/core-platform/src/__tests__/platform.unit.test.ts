import { describe, expect, it } from 'vitest';
import { CacheService } from '../common/cache.service.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { CryptoAuthService } from '../modules/identity/crypto-auth.service.js';

describe('core platform service units', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const crypto = new CryptoAuthService();
    const hash = await crypto.hashPassword('AfyattudeDemo123!');
    await expect(crypto.verifyPassword('AfyattudeDemo123!', hash)).resolves.toBe(true);
    await expect(crypto.verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });

  it('rejects an idempotency key reused with a different payload', async () => {
    const cache = new CacheService();
    const db = {
      withSystemContext: async () => null,
    } as never;
    const service = new IdempotencyService(db, cache);

    await service.executeIdempotent({
      idempotencyKey: 'unit-key',
      tenantId: 'tenant-a',
      actorId: 'member-a',
      routeKey: 'meal_log.create_manual',
      requestBody: { title: 'Sukuma wiki' },
      traceId: 'unit',
      handler: async () => ({ meal_id: 'meal-a' }),
    });

    await expect(
      service.executeIdempotent({
        idempotencyKey: 'unit-key',
        tenantId: 'tenant-a',
        actorId: 'member-a',
        routeKey: 'meal_log.create_manual',
        requestBody: { title: 'Nduma' },
        traceId: 'unit',
        handler: async () => ({ meal_id: 'meal-b' }),
      }),
    ).rejects.toMatchObject({ code: 'conflict' });
  });
});
