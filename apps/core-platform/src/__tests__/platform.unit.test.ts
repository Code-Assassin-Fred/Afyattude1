import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CacheService } from '../common/cache.service.js';
import { unauthorized } from '../common/errors.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { DatabaseService } from '../db/database.service.js';
import { CryptoAuthService } from '../modules/identity/crypto-auth.service.js';

describe('core platform service units', () => {
  it('preserves the caller-facing message in domain error envelopes', () => {
    expect(unauthorized('Invalid or expired access token').message).toBe(
      'Invalid or expired access token',
    );
  });

  it('fails fast in production when DATABASE_URL is missing', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousDatabaseUrl = process.env.DATABASE_URL;
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;

    try {
      await expect(new DatabaseService().init()).rejects.toThrow(
        'DATABASE_URL must be configured in production',
      );
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
    }
  });

  it('verifies sessions across Core API instances using the same configured signing keys', async () => {
    const keyPair = crypto.generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const previousPrivateKey = process.env.JWT_PRIVATE_KEY_PEM;
    const previousPublicKey = process.env.JWT_PUBLIC_KEY_PEM;
    process.env.JWT_PRIVATE_KEY_PEM = keyPair.privateKey;
    process.env.JWT_PUBLIC_KEY_PEM = keyPair.publicKey;

    try {
      const token = await new CryptoAuthService().signAccessToken({
        sub: 'member-id',
        tenant_id: 'tenant-id',
        role: 'member',
        email: 'member@example.com',
      });
      await expect(new CryptoAuthService().verifyAccessToken(token)).resolves.toMatchObject({
        sub: 'member-id',
        tenant_id: 'tenant-id',
        role: 'member',
        email: 'member@example.com',
      });
    } finally {
      if (previousPrivateKey === undefined) delete process.env.JWT_PRIVATE_KEY_PEM;
      else process.env.JWT_PRIVATE_KEY_PEM = previousPrivateKey;
      if (previousPublicKey === undefined) delete process.env.JWT_PUBLIC_KEY_PEM;
      else process.env.JWT_PUBLIC_KEY_PEM = previousPublicKey;
    }
  });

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
