import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { GlucoseUnit, Role } from '@afyattude/shared-types';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService } from '../audit/audit-outbox.service.js';
import { MailerService } from '../../common/mailer.service.js';
import { conflict, notFound, policyDenied, unauthorized, validationFailed } from '../../common/errors.js';
import { CryptoAuthService } from './crypto-auth.service.js';

export const DEFAULT_TENANT_SLUG = 'afya-watch-institute';

export interface UserRow extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  email: string;
  phone: string | null;
  full_name: string;
  password_hash: string;
  role: Role;
  account_status: 'active' | 'deactivated' | 'deletion_pending' | 'anonymized';
  preferred_glucose_unit: GlucoseUnit;
}

export interface AuthSessionDto {
  access_token: string;
  refresh_token: string;
  expires_in_seconds: number;
  user: {
    id: string;
    tenant_id: string;
    email: string;
    phone: string | null;
    full_name: string;
    role: Role;
    account_status: 'active' | 'deactivated' | 'deletion_pending' | 'anonymized';
    preferred_glucose_unit: GlucoseUnit;
  };
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly db: DatabaseService,
    private readonly cryptoAuth: CryptoAuthService,
    private readonly audit: AuditService,
    private readonly mailer: MailerService,
  ) {}

  private toUserSummary(row: UserRow): AuthSessionDto['user'] {
    return {
      id: row.id,
      tenant_id: row.tenant_id,
      email: row.email,
      phone: row.phone,
      full_name: row.full_name,
      role: row.role,
      account_status: row.account_status,
      preferred_glucose_unit: row.preferred_glucose_unit,
    };
  }

  async resolveDefaultTenantId(tenantSlug = DEFAULT_TENANT_SLUG): Promise<string> {
    return this.db.withSystemContext(async (exec) => {
      const existing = await exec.query<{ id: string }>(
        'SELECT id FROM tenant.tenants WHERE slug = $1',
        [tenantSlug],
      );
      if (existing.rows[0]) {
        return existing.rows[0].id;
      }
      const created = await exec.query<{ id: string }>(
        `INSERT INTO tenant.tenants (slug, name, default_glucose_unit)
         VALUES ($1, $2, 'mmol_l')
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [tenantSlug, 'Afya Watch Institute'],
      );
      return created.rows[0]!.id;
    });
  }

  private async issueSession(
    user: UserRow,
    traceId: string,
    actionId: string,
  ): Promise<AuthSessionDto> {
    const expiresInSeconds = 3600;
    const accessToken = await this.cryptoAuth.signAccessToken(
      {
        sub: user.id,
        tenant_id: user.tenant_id,
        role: user.role,
        email: user.email,
      },
      expiresInSeconds,
    );
    const refreshToken = this.cryptoAuth.generateOpaqueToken();
    const refreshHash = this.cryptoAuth.hashToken(refreshToken);

    await this.db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO identity.refresh_sessions (tenant_id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + INTERVAL '30 days')`,
        [user.tenant_id, user.id, refreshHash],
      );
      await this.audit.record(exec, {
        tenantId: user.tenant_id,
        actorId: user.id,
        actorRole: user.role,
        actionId,
        targetType: 'user',
        targetId: user.id,
        decision: 'allow',
        requestId: traceId,
        metadata: { email: user.email },
      });
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in_seconds: expiresInSeconds,
      user: this.toUserSummary(user),
    };
  }

  async register(input: {
    email: string;
    phone?: string | null;
    full_name: string;
    password: string;
    preferred_glucose_unit?: GlucoseUnit;
    tenant_slug?: string;
    traceId: string;
  }): Promise<AuthSessionDto> {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (!normalizedEmail || input.password.length < 8 || input.full_name.trim().length < 2) {
      throw validationFailed('Valid email, full_name (min 2 chars), and password (min 8 chars) required', input.traceId);
    }

    const tenantId = await this.resolveDefaultTenantId(input.tenant_slug);
    const passwordHash = await this.cryptoAuth.hashPassword(input.password);

    const user = await this.db.withSystemContext(async (exec) => {
      const existing = await exec.query<{ id: string }>(
        'SELECT id FROM identity.users WHERE tenant_id = $1 AND email = $2',
        [tenantId, normalizedEmail],
      );
      if (existing.rows[0]) {
        throw conflict('An account with this email already exists', input.traceId);
      }

      const inserted = await exec.query<UserRow>(
        `INSERT INTO identity.users
          (tenant_id, email, phone, full_name, password_hash, role, preferred_glucose_unit)
         VALUES ($1, $2, $3, $4, $5, 'member', $6)
         RETURNING id, tenant_id, email, phone, full_name, password_hash, role, account_status, preferred_glucose_unit`,
        [
          tenantId,
          normalizedEmail,
          input.phone ?? null,
          input.full_name.trim(),
          passwordHash,
          input.preferred_glucose_unit ?? 'mmol_l',
        ],
      );
      const createdUser = inserted.rows[0]!;

      // Create initial onboarding_incomplete profile stub so enrollment_status is always well-defined
      await exec.query(
        `INSERT INTO clinical.member_profiles
          (user_id, tenant_id, enrollment_status, height_cm, baseline_weight_kg, baseline_waist_cm)
         VALUES ($1, $2, 'onboarding_incomplete', 170, 75, 90)
         ON CONFLICT (user_id) DO NOTHING`,
        [createdUser.id, tenantId],
      );

      return createdUser;
    });

    return this.issueSession(user, input.traceId, 'auth.register');
  }

  async exchangeFirebaseIdentity(input: {
    uid: string;
    email: string;
    emailVerified: boolean;
    full_name?: string;
    phone?: string | null;
    preferred_glucose_unit?: GlucoseUnit;
    create_account: boolean;
    traceId: string;
  }): Promise<AuthSessionDto> {
    const email = input.email.trim().toLowerCase();
    if (!input.uid || !email) {
      throw unauthorized('Firebase identity is missing a user ID or email', input.traceId);
    }
    if (!input.emailVerified) {
      throw unauthorized(
        'Verify your email address before signing in. Check your inbox for the verification link.',
        input.traceId,
      );
    }

    const tenantId = await this.resolveDefaultTenantId();
    const generatedPasswordHash = input.create_account
      ? await this.cryptoAuth.hashPassword(crypto.randomBytes(32).toString('hex'))
      : null;

    const user = await this.db.withSystemContext(async (exec) => {
      const linked = await exec.query<UserRow>(
        `SELECT id, tenant_id, email, phone, full_name, password_hash, role, account_status,
                preferred_glucose_unit
         FROM identity.users
         WHERE tenant_id = $1 AND firebase_uid = $2`,
        [tenantId, input.uid],
      );
      if (linked.rows[0]) {
        if (linked.rows[0].email !== email) {
          if (!input.emailVerified) {
            throw unauthorized('Verify your Firebase email before changing account email', input.traceId);
          }
          const updated = await exec.query<UserRow>(
            `UPDATE identity.users SET email = $1, updated_at = now()
             WHERE id = $2 AND tenant_id = $3
             RETURNING id, tenant_id, email, phone, full_name, password_hash, role,
                       account_status, preferred_glucose_unit`,
            [email, linked.rows[0].id, tenantId],
          );
          return updated.rows[0]!;
        }
        return linked.rows[0];
      }

      const existing = await exec.query<UserRow>(
        `SELECT id, tenant_id, email, phone, full_name, password_hash, role, account_status,
                preferred_glucose_unit
         FROM identity.users
         WHERE tenant_id = $1 AND email = $2`,
        [tenantId, email],
      );
      if (existing.rows[0]) {
        if (!input.emailVerified) {
          throw unauthorized('Verify your Firebase email before linking this existing account', input.traceId);
        }
        const linkedExisting = await exec.query<UserRow>(
          `UPDATE identity.users SET firebase_uid = $1, updated_at = now()
           WHERE id = $2 AND tenant_id = $3
           RETURNING id, tenant_id, email, phone, full_name, password_hash, role,
                     account_status, preferred_glucose_unit`,
          [input.uid, existing.rows[0].id, tenantId],
        );
        return linkedExisting.rows[0]!;
      }

      if (!input.create_account || !generatedPasswordHash) {
        throw notFound('No Afyattude account exists for this Firebase identity', input.traceId);
      }

      const suppliedName = input.full_name?.trim();
      const fullName = suppliedName && suppliedName.length >= 2 ? suppliedName : email.split('@')[0]!;
      const inserted = await exec.query<UserRow>(
        `INSERT INTO identity.users
          (tenant_id, firebase_uid, email, phone, full_name, password_hash, role, preferred_glucose_unit)
         VALUES ($1, $2, $3, $4, $5, $6, 'member', $7)
         RETURNING id, tenant_id, email, phone, full_name, password_hash, role,
                   account_status, preferred_glucose_unit`,
        [
          tenantId,
          input.uid,
          email,
          input.phone ?? null,
          fullName,
          generatedPasswordHash,
          input.preferred_glucose_unit ?? 'mmol_l',
        ],
      );
      const createdUser = inserted.rows[0]!;
      await exec.query(
        `INSERT INTO clinical.member_profiles
          (user_id, tenant_id, enrollment_status, height_cm, baseline_weight_kg, baseline_waist_cm)
         VALUES ($1, $2, 'onboarding_incomplete', 170, 75, 90)
         ON CONFLICT (user_id) DO NOTHING`,
        [createdUser.id, tenantId],
      );
      return createdUser;
    });

    if (user.account_status !== 'active') {
      throw policyDenied(`Account is ${user.account_status}`, input.traceId);
    }
    return this.issueSession(user, input.traceId, 'auth.firebase_exchange');
  }

  async login(input: {
    email: string;
    password: string;
    tenant_slug?: string;
    traceId: string;
  }): Promise<AuthSessionDto> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const tenantId = await this.resolveDefaultTenantId(input.tenant_slug);

    const user = await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<UserRow>(
        `SELECT id, tenant_id, email, phone, full_name, password_hash, role, account_status, preferred_glucose_unit
         FROM identity.users
         WHERE tenant_id = $1 AND email = $2`,
        [tenantId, normalizedEmail],
      );
      return res.rows[0] ?? null;
    });

    if (!user) {
      throw unauthorized('Invalid email or password', input.traceId);
    }

    if (user.account_status !== 'active') {
      await this.db.withSystemContext(async (exec) => {
        await this.audit.record(exec, {
          tenantId: user.tenant_id,
          actorId: user.id,
          actorRole: user.role,
          actionId: 'auth.login',
          targetType: 'user',
          targetId: user.id,
          decision: 'deny',
          requestId: input.traceId,
          metadata: { reason: user.account_status },
        });
      });
      throw policyDenied(`Account is ${user.account_status}`, input.traceId);
    }

    const ok = await this.cryptoAuth.verifyPassword(input.password, user.password_hash);
    if (!ok) {
      await this.db.withSystemContext(async (exec) => {
        await this.audit.record(exec, {
          tenantId: user.tenant_id,
          actorId: user.id,
          actorRole: user.role,
          actionId: 'auth.login',
          targetType: 'user',
          targetId: user.id,
          decision: 'deny',
          requestId: input.traceId,
          metadata: { reason: 'bad_password' },
        });
      });
      throw unauthorized('Invalid email or password', input.traceId);
    }

    return this.issueSession(user, input.traceId, 'auth.login');
  }

  async refresh(refreshToken: string, traceId: string): Promise<AuthSessionDto> {
    if (!refreshToken) {
      throw unauthorized('Missing refresh token', traceId);
    }
    const tokenHash = this.cryptoAuth.hashToken(refreshToken);

    const row = await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<UserRow & { session_id: string }>(
        `SELECT rs.id AS session_id, u.id, u.tenant_id, u.email, u.phone, u.full_name, u.password_hash, u.role, u.account_status, u.preferred_glucose_unit
         FROM identity.refresh_sessions rs
         JOIN identity.users u ON u.id = rs.user_id
         WHERE rs.token_hash = $1 AND rs.revoked_at IS NULL AND rs.expires_at > now()`,
        [tokenHash],
      );
      const found = res.rows[0];
      if (!found) {
        return null;
      }
      await exec.query('UPDATE identity.refresh_sessions SET revoked_at = now() WHERE id = $1', [
        found.session_id,
      ]);
      return found;
    });

    if (!row || row.account_status !== 'active') {
      throw unauthorized('Invalid or expired refresh token', traceId);
    }

    return this.issueSession(row, traceId, 'auth.refresh');
  }

  async logout(input: {
    tenantId: string;
    actorId: string;
    role: Role;
    refreshToken?: string;
    traceId: string;
  }): Promise<{ ok: boolean }> {
    await this.db.withSystemContext(async (exec) => {
      if (input.refreshToken) {
        const hash = this.cryptoAuth.hashToken(input.refreshToken);
        await exec.query(
          'UPDATE identity.refresh_sessions SET revoked_at = now() WHERE token_hash = $1 AND user_id = $2',
          [hash, input.actorId],
        );
      } else {
        await exec.query(
          'UPDATE identity.refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [input.actorId],
        );
      }
      await this.audit.record(exec, {
        tenantId: input.tenantId,
        actorId: input.actorId,
        actorRole: input.role,
        actionId: 'auth.logout',
        targetType: 'user',
        targetId: input.actorId,
        decision: 'allow',
        requestId: input.traceId,
      });
    });

    return { ok: true };
  }

  async requestPasswordReset(input: {
    email: string;
    tenant_slug?: string;
    traceId: string;
  }): Promise<{ ok: boolean; dev_reset_token?: string }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const tenantId = await this.resolveDefaultTenantId(input.tenant_slug);

    const user = await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<{ id: string; email: string; full_name: string }>(
        'SELECT id, email, full_name FROM identity.users WHERE tenant_id = $1 AND email = $2',
        [tenantId, normalizedEmail],
      );
      return res.rows[0] ?? null;
    });

    if (!user) {
      return { ok: true };
    }

    const rawToken = this.cryptoAuth.generateOpaqueToken();
    const tokenHash = this.cryptoAuth.hashToken(rawToken);
    const appBaseUrl = process.env.APP_BASE_URL ?? 'http://localhost:3000';

    await this.db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO identity.password_reset_tokens (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + INTERVAL '1 hour')`,
        [crypto.randomUUID(), user.id, tokenHash],
      );
      await this.audit.record(exec, {
        tenantId,
        actorId: user.id,
        actorRole: 'member',
        actionId: 'auth.request_password_reset',
        targetType: 'user',
        targetId: user.id,
        decision: 'allow',
        requestId: input.traceId,
      });
    });

    await this.mailer.sendMail({
      to: user.email,
      subject: 'Afyattude Password Recovery',
      text: `Hello ${user.full_name},\n\nUse this one-time token or link to reset your password:\n${appBaseUrl}/reset-password?token=${rawToken}\n\nToken: ${rawToken}\nExpires in 1 hour.`,
    });

    return process.env.NODE_ENV === 'production'
      ? { ok: true }
      : { ok: true, dev_reset_token: rawToken };
  }

  async resetPassword(input: {
    token: string;
    new_password: string;
    traceId: string;
  }): Promise<{ ok: boolean }> {
    if (!input.token || input.new_password.length < 8) {
      throw validationFailed('Token and new_password (min 8 chars) are required', input.traceId);
    }
    const tokenHash = this.cryptoAuth.hashToken(input.token);
    const newHash = await this.cryptoAuth.hashPassword(input.new_password);

    await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM identity.password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
        [tokenHash],
      );
      const row = res.rows[0];
      if (!row) {
        throw validationFailed('Invalid or expired password reset token', input.traceId);
      }

      const userRes = await exec.query<{ tenant_id: string; role: string }>(
        'SELECT tenant_id, role FROM identity.users WHERE id = $1',
        [row.user_id],
      );
      const userMeta = userRes.rows[0]!;

      await exec.query('UPDATE identity.users SET password_hash = $1, updated_at = now() WHERE id = $2', [
        newHash,
        row.user_id,
      ]);
      await exec.query('UPDATE identity.password_reset_tokens SET used_at = now() WHERE id = $1', [
        row.id,
      ]);
      await exec.query(
        'UPDATE identity.refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [row.user_id],
      );
      await this.audit.record(exec, {
        tenantId: userMeta.tenant_id,
        actorId: row.user_id,
        actorRole: userMeta.role,
        actionId: 'auth.reset_password',
        targetType: 'user',
        targetId: row.user_id,
        decision: 'allow',
        requestId: input.traceId,
      });
    });

    return { ok: true };
  }

  async getMe(actor: { tenantId: string; actorId: string; role: Role; traceId: string }) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const userRes = await exec.query<UserRow>(
          `SELECT id, tenant_id, email, phone, full_name, password_hash, role, account_status, preferred_glucose_unit
           FROM identity.users WHERE id = $1 AND tenant_id = $2`,
          [actor.actorId, actor.tenantId],
        );
        const user = userRes.rows[0];
        if (!user) {
          throw notFound('User not found', actor.traceId);
        }

        const profileRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const profile = profileRes.rows[0] ?? null;
        const enrollmentStatus =
          (profile?.enrollment_status as string | undefined) ??
          (user.role === 'member' ? 'onboarding_incomplete' : 'approved_active');

        return {
          user: this.toUserSummary(user),
          enrollment_status: enrollmentStatus,
          profile,
        };
      },
    );
  }

  async updateMyProfile(
    actor: { tenantId: string; actorId: string; role: Role; traceId: string },
    input: { full_name: string; phone?: string | null; preferred_glucose_unit: GlucoseUnit },
  ) {
    const fullName = input.full_name.trim();
    if (fullName.length < 2) {
      throw validationFailed('full_name must contain at least 2 characters', actor.traceId);
    }
    if (!['mmol_l', 'mg_dl'].includes(input.preferred_glucose_unit)) {
      throw validationFailed('preferred_glucose_unit must be mmol_l or mg_dl', actor.traceId);
    }

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const updated = await exec.query<UserRow>(
          `UPDATE identity.users
           SET full_name = $1, phone = $2, preferred_glucose_unit = $3, updated_at = now()
           WHERE id = $4 AND tenant_id = $5
           RETURNING id, tenant_id, email, phone, full_name, password_hash, role,
                     account_status, preferred_glucose_unit`,
          [fullName, input.phone?.trim() || null, input.preferred_glucose_unit, actor.actorId, actor.tenantId],
        );
        const user = updated.rows[0];
        if (!user) {
          throw notFound('User not found', actor.traceId);
        }

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'auth.profile.update',
          targetType: 'user',
          targetId: actor.actorId,
          decision: 'allow',
          requestId: actor.traceId,
        });
        return this.toUserSummary(user);
      },
    );
  }
}

@Injectable()
export class ConsentService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async recordConsent(
    actor: { tenantId: string; actorId: string; role: Role; traceId: string; requestIp?: string; userAgent?: string },
    input: {
      consent_type: 'dpa_health_data' | 'ai_draft_processing' | 'fertility_tracking' | 'terms_of_service';
      policy_version: string;
      granted: boolean;
    },
  ) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO identity.consent_records
            (tenant_id, user_id, consent_type, policy_version, granted, ip_address, user_agent)
           VALUES ($1, $2, $3, $4, $5, $6::inet, $7)
           RETURNING id, user_id, consent_type, policy_version, granted, recorded_at`,
          [
            actor.tenantId,
            actor.actorId,
            input.consent_type,
            input.policy_version,
            input.granted,
            actor.requestIp && actor.requestIp !== '::1' ? actor.requestIp : '127.0.0.1',
            actor.userAgent ?? 'unknown',
          ],
        );
        const record = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'consent.record',
          targetType: 'consent_record',
          targetId: String(record.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: {
            consent_type: input.consent_type,
            policy_version: input.policy_version,
            granted: input.granted,
          },
        });
        return record;
      },
    );
  }

  async listConsents(actor: { tenantId: string; actorId: string; role: Role; traceId: string }) {
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, user_id, consent_type, policy_version, granted, recorded_at
           FROM identity.consent_records
           WHERE tenant_id = $1 AND user_id = $2
           ORDER BY recorded_at DESC`,
          [actor.tenantId, actor.actorId],
        );
        return { records: res.rows };
      },
    );
  }
}
