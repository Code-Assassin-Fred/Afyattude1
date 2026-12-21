import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { scryptAsync } from '@noble/hashes/scrypt';
import { bytesToHex, hexToBytes, randomBytes } from '@noble/hashes/utils';
import { exportPKCS8, exportSPKI, generateKeyPair, importPKCS8, importSPKI, KeyLike, SignJWT, jwtVerify } from 'jose';
import { Role } from '@afyattude/shared-types';

export interface AccessTokenClaims {
  sub: string;
  tenant_id: string;
  role: Role;
  email: string;
}

/**
 * Cryptographic helper for password hashing (scrypt via @noble/hashes, pure JS & Windows-safe)
 * and EdDSA (Ed25519) JWT signing & verification via `jose`.
 */
@Injectable()
export class CryptoAuthService {
  private privateKeyPromise: Promise<KeyLike> | null = null;
  private publicKeyPromise: Promise<KeyLike> | null = null;
  private generatedPairPromise: Promise<{ privateKey: KeyLike; publicKey: KeyLike }> | null = null;

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    const derived = await scryptAsync(password, salt, { N: 16384, r: 8, p: 1, dkLen: 32 });
    return `scrypt$16384$8$1$${bytesToHex(salt)}$${bytesToHex(derived)}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return false;
    }
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = hexToBytes(parts[4]!);
    const expected = hexToBytes(parts[5]!);
    const derived = await scryptAsync(password, salt, { N, r, p, dkLen: expected.length });
    return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(expected));
  }

  private async ensureKeys(): Promise<{ privateKey: KeyLike; publicKey: KeyLike }> {
    const privPem = process.env.JWT_PRIVATE_KEY_PEM?.replace(/\\n/g, '\n');
    const pubPem = process.env.JWT_PUBLIC_KEY_PEM?.replace(/\\n/g, '\n');

    if (privPem && pubPem) {
      if (!this.privateKeyPromise) {
        this.privateKeyPromise = importPKCS8(privPem, 'EdDSA');
      }
      if (!this.publicKeyPromise) {
        this.publicKeyPromise = importSPKI(pubPem, 'EdDSA');
      }
      return {
        privateKey: await this.privateKeyPromise,
        publicKey: await this.publicKeyPromise,
      };
    }

    if (!this.generatedPairPromise) {
      this.generatedPairPromise = generateKeyPair('EdDSA', { extractable: true }).then(
        async (pair) => {
          // Ensure deterministic PEM export works if needed
          await exportPKCS8(pair.privateKey);
          await exportSPKI(pair.publicKey);
          return pair;
        },
      );
    }
    return this.generatedPairPromise;
  }

  async signAccessToken(claims: AccessTokenClaims, ttlSeconds = 3600): Promise<string> {
    const { privateKey } = await this.ensureKeys();
    return new SignJWT({
      tenant_id: claims.tenant_id,
      role: claims.role,
      email: claims.email,
    })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer('afyattude-core')
      .setIssuedAt()
      .setExpirationTime(`${ttlSeconds}s`)
      .sign(privateKey);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    const { publicKey } = await this.ensureKeys();
    const { payload } = await jwtVerify(token, publicKey, {
      issuer: 'afyattude-core',
    });
    if (!payload.sub || !payload.tenant_id || !payload.role || !payload.email) {
      throw new Error('Malformed JWT claims');
    }
    return {
      sub: String(payload.sub),
      tenant_id: String(payload.tenant_id),
      role: payload.role as Role,
      email: String(payload.email),
    };
  }

  hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  generateOpaqueToken(): string {
    return crypto.randomBytes(32).toString('base64url');
  }

  encryptSecret(plaintext: string): string {
    const keySource = process.env.INTERNAL_SERVICE_SECRET ?? 'dev-afyattude-secret-key-32-bytes!';
    const key = crypto.createHash('sha256').update(keySource).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }

  decryptSecret(ciphertext: string): string {
    const [ivHex, tagHex, dataHex] = ciphertext.split(':');
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Invalid encrypted secret format');
    }
    const keySource = process.env.INTERNAL_SERVICE_SECRET ?? 'dev-afyattude-secret-key-32-bytes!';
    const key = crypto.createHash('sha256').update(keySource).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  }
}
