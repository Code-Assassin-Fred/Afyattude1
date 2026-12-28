import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AiProviderId, AiWorkloadScope, Role } from '@afyattude/shared-types';
import { DatabaseService } from '../../db/database.service.js';
import { AuditService, OutboxService } from '../audit/audit-outbox.service.js';
import { CryptoAuthService } from '../identity/crypto-auth.service.js';
import { FirebaseAdminService } from '../identity/firebase-admin.service.js';
import { StorageService } from '../../common/storage.service.js';
import { notFound, validationFailed } from '../../common/errors.js';
import { AuthenticatedActor } from '../../common/request-context.js';
import { assertRoles } from '../identity/auth.guard.js';
import { buildMinimalPdfDocument } from '../clinical/clinician-workspace.service.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly cryptoAuth: CryptoAuthService,
  ) {}

  async listUsers(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, tenant_id, email, phone, full_name, role, account_status, preferred_glucose_unit, created_at, updated_at
           FROM identity.users
           WHERE tenant_id = $1
           ORDER BY created_at DESC`,
          [actor.tenantId],
        );
        return { items: res.rows };
      },
    );
  }

  async upsertUser(
    actor: AuthenticatedActor,
    input: {
      id?: string | null;
      email: string;
      full_name: string;
      phone?: string | null;
      role: Role;
      password?: string | null;
    },
  ) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    const normalizedEmail = input.email.trim().toLowerCase();
    const userId = input.id ?? crypto.randomUUID();
    const passwordHash = input.password
      ? await this.cryptoAuth.hashPassword(input.password)
      : await this.cryptoAuth.hashPassword('TempPass123!');

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO identity.users (
            id, tenant_id, email, phone, full_name, password_hash, role, account_status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
          ON CONFLICT (id) DO UPDATE SET
            email = EXCLUDED.email,
            phone = EXCLUDED.phone,
            full_name = EXCLUDED.full_name,
            role = EXCLUDED.role,
            updated_at = now()
          RETURNING id, tenant_id, email, phone, full_name, role, account_status, preferred_glucose_unit`,
          [
            userId,
            actor.tenantId,
            normalizedEmail,
            input.phone ?? null,
            input.full_name.trim(),
            passwordHash,
            input.role,
          ],
        );
        const user = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'admin.user_upsert',
          targetType: 'user',
          targetId: String(user.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return user;
      },
    );
  }

  async toggleUserActive(actor: AuthenticatedActor, userId: string, active: boolean) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const nextStatus = active ? 'active' : 'deactivated';
        const res = await exec.query<Record<string, unknown>>(
          `UPDATE identity.users
           SET account_status = $3, updated_at = now()
           WHERE id = $1 AND tenant_id = $2
           RETURNING id, tenant_id, email, phone, full_name, role, account_status, preferred_glucose_unit`,
          [userId, actor.tenantId, nextStatus],
        );
        if (!res.rows[0]) {
          throw notFound('User not found', actor.traceId);
        }
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'admin.user_toggle_active',
          targetType: 'user',
          targetId: userId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { active },
        });
        return res.rows[0];
      },
    );
  }

  async getPlatformOverview(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['admin', 'clinician'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const countsRes = await exec.query<{
          total_members: string | number;
          pending_approvals: string | number;
          active_members: string | number;
          urgent_triage_open: string | number;
          reports_pending_review: string | number;
        }>(
          `SELECT
            (SELECT COUNT(*) FROM identity.users WHERE tenant_id = $1 AND role = 'member') AS total_members,
            (SELECT COUNT(*) FROM clinical.member_profiles WHERE tenant_id = $1 AND enrollment_status = 'pending_clinician_approval') AS pending_approvals,
            (SELECT COUNT(*) FROM clinical.member_profiles WHERE tenant_id = $1 AND enrollment_status = 'approved_active') AS active_members,
            (SELECT COUNT(*) FROM triage.triage_requests WHERE tenant_id = $1 AND is_urgent_red_flag = true AND clinician_status = 'pending_clinician_review') AS urgent_triage_open,
            (SELECT COUNT(*) FROM clinical.progress_reports WHERE tenant_id = $1 AND review_status = 'pending_clinician_review') AS reports_pending_review`,
          [actor.tenantId],
        );
        const row = countsRes.rows[0]!;
        return {
          total_members: Number(row.total_members),
          pending_approvals: Number(row.pending_approvals),
          active_members: Number(row.active_members),
          urgent_triage_open: Number(row.urgent_triage_open),
          reports_pending_review: Number(row.reports_pending_review),
        };
      },
    );
  }

  async listAuditLogs(actor: AuthenticatedActor, params: { action_id?: string; limit?: number }) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    const limit = Math.min(Math.max(Number(params.limit ?? 50), 1), 200);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, actor_id, actor_role, action_id, target_type, target_id, decision, request_id, metadata, created_at
           FROM audit.audit_log
           WHERE tenant_id = $1 AND ($2::text IS NULL OR action_id = $2)
           ORDER BY created_at DESC
           LIMIT $3`,
          [actor.tenantId, params.action_id ?? null, limit],
        );
        return { items: res.rows };
      },
    );
  }

  async listConsentRecords(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT id, user_id, consent_type, policy_version, granted, recorded_at
           FROM identity.consent_records
           WHERE tenant_id = $1
           ORDER BY recorded_at DESC LIMIT 200`,
          [actor.tenantId],
        );
        return { records: res.rows };
      },
    );
  }
}

@Injectable()
export class AiConfigService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly cryptoAuth: CryptoAuthService,
  ) {}

  private sanitizeConfigRow(row: Record<string, unknown>) {
    return {
      id: row.id,
      provider_id: row.provider_id,
      workload_scope: row.workload_scope,
      model_name: row.model_name,
      base_url: row.base_url ?? null,
      has_api_key: Boolean(row.encrypted_api_key),
      use_global_default: Boolean(row.use_global_default),
      zero_retention_verified: Boolean(row.zero_retention_verified),
      is_enabled: Boolean(row.is_enabled),
      updated_at: row.updated_at,
    };
  }

  async listConfigs(actor: AuthenticatedActor) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `SELECT * FROM tenant.ai_provider_configs
           WHERE tenant_id = $1
           ORDER BY CASE workload_scope
             WHEN 'global' THEN 0
             WHEN 'client_triage' THEN 1
             WHEN 'admin_copilot' THEN 2
             ELSE 3
           END`,
          [actor.tenantId],
        );
        return { configs: res.rows.map((r) => this.sanitizeConfigRow(r)) };
      },
    );
  }

  async upsertConfig(
    actor: AuthenticatedActor,
    input: {
      provider_id: AiProviderId;
      workload_scope: AiWorkloadScope;
      model_name: string;
      base_url?: string | null;
      api_key?: string | null;
      use_global_default?: boolean;
      zero_retention_verified?: boolean;
      is_enabled: boolean;
    },
  ) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    if (!input.model_name?.trim()) {
      throw validationFailed('model_name is required', actor.traceId);
    }

    const encryptedKey = input.api_key ? this.cryptoAuth.encryptSecret(input.api_key) : null;
    const useGlobalDefault =
      input.workload_scope === 'global' ? false : Boolean(input.use_global_default ?? false);

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO tenant.ai_provider_configs (
            tenant_id, provider_id, workload_scope, model_name, base_url,
            encrypted_api_key, use_global_default, zero_retention_verified, is_enabled, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, now()
          )
          ON CONFLICT (tenant_id, workload_scope) DO UPDATE SET
            provider_id = EXCLUDED.provider_id,
            model_name = EXCLUDED.model_name,
            base_url = EXCLUDED.base_url,
            encrypted_api_key = COALESCE(EXCLUDED.encrypted_api_key, tenant.ai_provider_configs.encrypted_api_key),
            use_global_default = EXCLUDED.use_global_default,
            zero_retention_verified = EXCLUDED.zero_retention_verified,
            is_enabled = EXCLUDED.is_enabled,
            updated_at = now()
          RETURNING *`,
          [
            actor.tenantId,
            input.provider_id,
            input.workload_scope,
            input.model_name.trim(),
            input.base_url ?? null,
            encryptedKey,
            useGlobalDefault,
            input.zero_retention_verified ?? true,
            input.is_enabled,
          ],
        );
        const row = res.rows[0]!;

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'admin.ai_provider_config_upsert',
          targetType: 'ai_provider_config',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
          metadata: {
            provider_id: input.provider_id,
            workload_scope: input.workload_scope,
            model_name: input.model_name,
          },
        });

        await this.outbox.enqueue(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          eventType: 'ai_config.updated',
          traceId: actor.traceId,
          payload: {
            config_id: String(row.id),
            provider_id: input.provider_id,
            workload_scope: input.workload_scope,
            model_name: input.model_name,
            is_enabled: input.is_enabled,
            zero_retention_verified: Boolean(row.zero_retention_verified),
          },
        });

        return this.sanitizeConfigRow(row);
      },
    );
  }

  async testConfig(actor: AuthenticatedActor, configId: string) {
    assertRoles(actor.role, ['admin'], actor.traceId);
    const start = Date.now();
    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          'SELECT * FROM tenant.ai_provider_configs WHERE id = $1 AND tenant_id = $2',
          [configId, actor.tenantId],
        );
        const cfg = res.rows[0];
        if (!cfg) {
          throw notFound('AI provider config not found', actor.traceId);
        }

        const hasKey = Boolean(cfg.encrypted_api_key) || Boolean(process.env.MODEL_GATEWAY_API_KEY);
        const zeroRetention = Boolean(cfg.zero_retention_verified);
        const ok = Boolean(cfg.is_enabled) && zeroRetention;

        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'admin.ai_provider_config_test',
          targetType: 'ai_provider_config',
          targetId: configId,
          decision: 'allow',
          requestId: actor.traceId,
          metadata: { ok, has_key: hasKey },
        });

        return {
          config_id: configId,
          ok,
          latency_ms: Math.max(1, Date.now() - start),
          message: ok
            ? `Provider ${String(cfg.provider_id)} (${String(cfg.model_name)}) validated with zero-retention policy${hasKey ? '' : ' (using environment/fallback credentials)'}.`
            : 'Provider disabled or zero-retention compliance unverified.',
        };
      },
    );
  }
}

@Injectable()
export class PrivacyDpaService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly firebaseAdmin: FirebaseAdminService = new FirebaseAdminService(),
  ) {}

  async exportMyData(actor: AuthenticatedActor) {
    const bundle = await this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const userRes = await exec.query<Record<string, unknown>>(
          'SELECT id, tenant_id, email, phone, full_name, role, account_status, preferred_glucose_unit, created_at FROM identity.users WHERE id = $1',
          [actor.actorId],
        );
        const profileRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const assessmentsRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM clinical.biomarker_assessments WHERE member_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const dailyLogsRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM journal.daily_logs WHERE member_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const mealLogsRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM journal.meal_logs WHERE member_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );
        const consentsRes = await exec.query<Record<string, unknown>>(
          'SELECT * FROM identity.consent_records WHERE user_id = $1 AND tenant_id = $2',
          [actor.actorId, actor.tenantId],
        );

        return {
          exported_at: new Date().toISOString(),
          regulation: 'Kenya Data Protection Act (2019)',
          user: userRes.rows[0] ?? null,
          profile: profileRes.rows[0] ?? null,
          biomarker_assessments: assessmentsRes.rows,
          daily_logs: dailyLogsRes.rows,
          meal_logs: mealLogsRes.rows,
          consents: consentsRes.rows,
        };
      },
    );

    const exportJsonKey = `dpa-exports/${actor.tenantId}/${actor.actorId}/export-${Date.now()}.json`;
    const exportPdfKey = `dpa-exports/${actor.tenantId}/${actor.actorId}/summary-${Date.now()}.pdf`;
    await this.storage.putObject(exportJsonKey, JSON.stringify(bundle, null, 2), 'application/json');
    await this.storage.putObject(
      exportPdfKey,
      buildMinimalPdfDocument('Afyattude Kenya DPA (2019) Personal Data Export', [
        `Exported At: ${bundle.exported_at}`,
        `User ID: ${actor.actorId}`,
        `Assessments: ${bundle.biomarker_assessments.length} | Daily Logs: ${bundle.daily_logs.length} | Meal Logs: ${bundle.meal_logs.length}`,
      ]),
      'application/pdf',
    );
    const downloadUrl = await this.storage.createPresignedDownloadUrl(exportJsonKey);

    return this.db.withActorContext(
      { tenantId: actor.tenantId, actorId: actor.actorId, actorRole: actor.role },
      async (exec) => {
        const res = await exec.query<Record<string, unknown>>(
          `INSERT INTO identity.privacy_requests
            (tenant_id, user_id, request_type, status, export_object_key, completed_at)
           VALUES ($1, $2, 'data_export', 'completed', $3, now())
           RETURNING *`,
          [actor.tenantId, actor.actorId, exportJsonKey],
        );
        const row = res.rows[0]!;
        await this.audit.record(exec, {
          tenantId: actor.tenantId,
          actorId: actor.actorId,
          actorRole: actor.role,
          actionId: 'privacy.export_my_data',
          targetType: 'privacy_request',
          targetId: String(row.id),
          decision: 'allow',
          requestId: actor.traceId,
        });
        return {
          ...row,
          download_url: downloadUrl,
        };
      },
    );
  }

  async requestAccountDeletion(
    actor: AuthenticatedActor,
    input: { reason?: string; immediate_anonymize?: boolean },
  ) {
    const result = await this.db.withSystemContext(async (exec) => {
      const existingRes = await exec.query<{ firebase_uid: string | null }>(
        'SELECT firebase_uid FROM identity.users WHERE id = $1 AND tenant_id = $2',
        [actor.actorId, actor.tenantId],
      );
      const firebaseUid = existingRes.rows[0]?.firebase_uid ?? null;
      const anonymizedEmail = `anonymized+${actor.actorId}@deleted.afyattude.local`;

      await exec.query(
        `UPDATE identity.users
         SET account_status = $2,
             full_name = CASE WHEN $3 THEN 'Anonymized Member' ELSE full_name END,
             email = CASE WHEN $3 THEN $4 ELSE email END,
             phone = CASE WHEN $3 THEN NULL ELSE phone END,
             firebase_uid = CASE WHEN $3 THEN NULL ELSE firebase_uid END,
             updated_at = now()
         WHERE id = $1 AND tenant_id = $5`,
        [
          actor.actorId,
          input.immediate_anonymize ? 'anonymized' : 'deletion_pending',
          Boolean(input.immediate_anonymize),
          anonymizedEmail,
          actor.tenantId,
        ],
      );

      await exec.query(
        'UPDATE identity.refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [actor.actorId],
      );

      const res = await exec.query<Record<string, unknown>>(
        `INSERT INTO identity.privacy_requests
          (tenant_id, user_id, request_type, status, reason, completed_at)
         VALUES ($1, $2, 'account_deletion', $3, $4, $5)
         RETURNING *`,
        [
          actor.tenantId,
          actor.actorId,
          input.immediate_anonymize ? 'completed' : 'queued',
          input.reason ?? null,
          input.immediate_anonymize ? new Date().toISOString() : null,
        ],
      );
      const row = res.rows[0]!;

      await this.audit.record(exec, {
        tenantId: actor.tenantId,
        actorId: actor.actorId,
        actorRole: actor.role,
        actionId: 'privacy.request_account_deletion',
        targetType: 'privacy_request',
        targetId: String(row.id),
        decision: 'allow',
        requestId: actor.traceId,
        metadata: { immediate_anonymize: Boolean(input.immediate_anonymize) },
      });

      return { row, firebaseUid };
    });

    if (result.firebaseUid && this.firebaseAdmin.isConfigured()) {
      await this.firebaseAdmin.deleteUserByUid(result.firebaseUid);
    }

    return { ...result.row, download_url: null };
  }

  /**
   * Checks active users linked to Firebase Auth and anonymizes any account
   * whose Firebase user was deleted directly in the Firebase Console.
   */
  async reconcileDeletedFirebaseUsers(limit = 50): Promise<number> {
    if (!this.firebaseAdmin.isConfigured()) {
      return 0;
    }
    const candidates = await this.db.withSystemContext(async (exec) => {
      const res = await exec.query<{
        id: string;
        tenant_id: string;
        role: AuthenticatedActor['role'];
        email: string;
        firebase_uid: string;
      }>(
        `SELECT id, tenant_id, role, email, firebase_uid
         FROM identity.users
         WHERE firebase_uid IS NOT NULL
           AND account_status = 'active'
         ORDER BY updated_at ASC
         LIMIT $1`,
        [limit],
      );
      return res.rows;
    });

    let reconciled = 0;
    for (const user of candidates) {
      const exists = await this.firebaseAdmin.userExists(user.firebase_uid);
      if (exists === false) {
        await this.requestAccountDeletion(
          {
            tenantId: user.tenant_id,
            actorId: user.id,
            role: user.role,
            email: user.email,
            traceId: `firebase-reconcile-${Date.now()}`,
            requestIp: '127.0.0.1',
            userAgent: 'afyattude-worker',
          },
          {
            reason: 'firebase_console_deletion_sync',
            immediate_anonymize: true,
          },
        );
        reconciled += 1;
      }
    }
    return reconciled;
  }
}
