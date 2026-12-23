import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CacheService } from '../common/cache.service.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { DatabaseService } from '../db/database.service.js';
import { seedDatabase } from '../db/seed.js';
import { CryptoAuthService } from '../modules/identity/crypto-auth.service.js';
import { ConsentService, IdentityService } from '../modules/identity/identity.service.js';
import {
  assertMemberApprovedIfMember,
  OnboardingService,
} from '../modules/clinical/onboarding-approval.service.js';
import { MailerService } from '../common/mailer.service.js';
import { TriageService } from '../modules/triage/triage.service.js';
import { AuditService, OutboxService } from '../modules/audit/audit-outbox.service.js';

describe('PGlite core integration', () => {
  let db: DatabaseService;
  let tenantId: string;
  let memberId: string;
  let clinicianId: string;

  beforeAll(async () => {
    db = new DatabaseService({
      pgliteDataDir: ':memory:',
      autoMigrate: false,
    });
    await db.init();
    await db.runMigrations(path.resolve(process.cwd(), 'src/db/migrations'));
    await seedDatabase(db, new CryptoAuthService());

    await db.withSystemContext(async (exec) => {
      const tenant = await exec.query<{ id: string }>(
        "SELECT id FROM tenant.tenants WHERE slug = 'afya-watch-institute'",
      );
      tenantId = tenant.rows[0]!.id;
      const users = await exec.query<{ email: string; id: string }>(
        'SELECT email, id FROM identity.users WHERE tenant_id = $1',
        [tenantId],
      );
      memberId = users.rows.find((u) => u.email === 'amina.member@afyattude.org')!.id;
      clinicianId = users.rows.find((u) => u.email === 'dr.wanjiku@afyattude.org')!.id;
    });
  });

  afterAll(async () => {
    await db.close();
  });

  it('seeds the three demo accounts and applies all migrations', async () => {
    await db.withSystemContext(async (exec) => {
      const users = await exec.query<{ email: string }>(
        'SELECT email FROM identity.users WHERE tenant_id = $1 ORDER BY email',
        [tenantId],
      );
      expect(users.rows.map((r) => r.email)).toEqual([
        'admin@afyattude.org',
        'amina.member@afyattude.org',
        'dr.wanjiku@afyattude.org',
      ]);
      const migrationCount = await exec.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM public._schema_migrations',
      );
      expect(Number(migrationCount.rows[0]!.count)).toBe(11);
    });
  });

  it('creates and links Firebase identities without replacing existing account roles', async () => {
    const identity = new IdentityService(
      db,
      new CryptoAuthService(),
      new AuditService(),
      new MailerService(),
    );

    const created = await identity.exchangeFirebaseIdentity({
      uid: 'firebase-new-member',
      email: 'firebase.new@afyattude.org',
      emailVerified: false,
      full_name: 'Firebase Member',
      create_account: true,
      traceId: 'firebase-create-test',
    });

    const repeat = await identity.exchangeFirebaseIdentity({
      uid: 'firebase-new-member',
      email: 'firebase.new@afyattude.org',
      emailVerified: false,
      create_account: false,
      traceId: 'firebase-login-test',
    });

    expect(repeat.user.id).toBe(created.user.id);
    const updatedProfile = await identity.updateMyProfile(
      {
        tenantId: created.user.tenant_id,
        actorId: created.user.id,
        role: created.user.role,
        traceId: 'firebase-profile-update-test',
      },
      {
        full_name: 'Updated Firebase Member',
        phone: '+254700000000',
        preferred_glucose_unit: 'mg_dl',
      },
    );
    expect(updatedProfile).toMatchObject({
      full_name: 'Updated Firebase Member',
      phone: '+254700000000',
      preferred_glucose_unit: 'mg_dl',
    });
    await expect(
      identity.updateMyProfile(
        {
          tenantId: created.user.tenant_id,
          actorId: created.user.id,
          role: created.user.role,
          traceId: 'firebase-invalid-profile-update-test',
        },
        { full_name: ' ', preferred_glucose_unit: 'mmol_l' },
      ),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    await expect(
      identity.exchangeFirebaseIdentity({
        uid: 'firebase-unverified-link',
        email: 'amina.member@afyattude.org',
        emailVerified: false,
        create_account: true,
        traceId: 'firebase-unverified-link-test',
      }),
    ).rejects.toMatchObject({ code: 'policy_denied' });

    const linked = await identity.exchangeFirebaseIdentity({
      uid: 'firebase-verified-link',
      email: 'amina.member@afyattude.org',
      emailVerified: true,
      create_account: true,
      traceId: 'firebase-verified-link-test',
    });
    expect(linked.user.id).toBe(memberId);
    expect(linked.user.role).toBe('member');
    await db.withSystemContext(async (exec) => {
      const profile = await exec.query<{ enrollment_status: string }>(
        'SELECT enrollment_status FROM clinical.member_profiles WHERE user_id = $1',
        [created.user.id],
      );
      expect(profile.rows[0]!.enrollment_status).toBe('onboarding_incomplete');
    });
  });

  it('derives onboarding step completion from persisted records and gates final submission', async () => {
    const audit = new AuditService();
    const outbox = new OutboxService();
    const identity = new IdentityService(db, new CryptoAuthService(), audit, new MailerService());
    const created = await identity.exchangeFirebaseIdentity({
      uid: 'firebase-onboarding-progress-test',
      email: 'firebase.onboarding.progress@afyattude.org',
      emailVerified: false,
      full_name: 'Onboarding Progress Member',
      create_account: true,
      traceId: 'onboarding-progress-create',
    });
    const actor = {
      tenantId: created.user.tenant_id,
      actorId: created.user.id,
      role: created.user.role,
      email: created.user.email,
      traceId: 'onboarding-progress-test',
      requestIp: '127.0.0.1',
      userAgent: 'vitest',
    };
    const onboarding = new OnboardingService(db, audit, outbox);
    const baseline = {
      age: 36,
      biological_sex: 'female' as const,
      height_cm: 165,
      baseline_weight_kg: 78,
      baseline_waist_cm: 92,
      medical_conditions: [],
    };
    const consent = new ConsentService(db, audit);
    await expect(onboarding.getProgress(actor)).resolves.toMatchObject({
      account_completed: false,
      profile_completed: false,
    });
    await expect(onboarding.completeOnboarding(actor)).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(onboarding.submitBaseline(actor, baseline)).rejects.toMatchObject({
      code: 'validation_failed',
    });

    for (const consentType of [
      'dpa_health_data',
      'ai_draft_processing',
      'terms_of_service',
    ] as const) {
      await consent.recordConsent(actor, {
        consent_type: consentType,
        policy_version: '2026-ke-dpa-v1',
        granted: true,
      });
    }

    await expect(onboarding.getProgress(actor)).resolves.toMatchObject({
      account_completed: true,
      profile_completed: false,
      scorecard_completed: false,
      plan_completed: false,
      letter_completed: false,
      enrollment_status: 'onboarding_incomplete',
    });
    await expect(
      onboarding.lockFutureSelfLetter(actor, { letter_text: 'A note for my future self.' }),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    await onboarding.submitBaseline(actor, baseline);
    await expect(onboarding.getProgress(actor)).resolves.toMatchObject({
      profile_completed: true,
      plan_completed: false,
    });
    await onboarding.recordScorecard(actor, {
      assessment_type: 'baseline',
      input_unit: 'mmol_l',
      weight_kg: 78,
      waist_cm: 92,
    });
    await onboarding.submitBaseline(actor, {
      ...baseline,
      selected_track_code: 'moderate',
      weekly_smart_goals: ['Walk after dinner three times this week.'],
    });
    await expect(onboarding.getProgress(actor)).resolves.toMatchObject({
      account_completed: true,
      profile_completed: true,
      scorecard_completed: true,
      plan_completed: true,
      letter_completed: false,
      enrollment_status: 'onboarding_incomplete',
    });

    await onboarding.lockFutureSelfLetter(actor, {
      letter_text: 'A note for my future self.',
    });
    await expect(onboarding.getProgress(actor)).resolves.toMatchObject({
      letter_completed: true,
      enrollment_status: 'approved_active',
    });
    await db.withSystemContext(async (exec) => {
      const profile = await exec.query<{
        program_start_date: string | null;
        day_90_unlock_date: string | null;
      }>(
        `SELECT program_start_date::text, day_90_unlock_date::text
         FROM clinical.member_profiles WHERE user_id = $1 AND tenant_id = $2`,
        [created.user.id, created.user.tenant_id],
      );
      expect(profile.rows[0]?.program_start_date).toBeTruthy();
      expect(profile.rows[0]?.day_90_unlock_date).toBeTruthy();
    });
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `UPDATE clinical.member_profiles SET enrollment_status = 'pending_clinician_approval'
         WHERE user_id = $1 AND tenant_id = $2`,
        [created.user.id, created.user.tenant_id],
      );
    });
    await expect(onboarding.completeOnboarding(actor)).resolves.toMatchObject({
      account_completed: true,
      profile_completed: true,
      scorecard_completed: true,
      plan_completed: true,
      letter_completed: true,
      enrollment_status: 'approved_active',
    });
  });

  it('isolates member rows and tenant-owned rows with RLS', async () => {
    const secondUserId = '11111111-1111-4111-8111-111111111111';
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO identity.users
          (id, tenant_id, email, full_name, password_hash, role, account_status)
         VALUES ($1, $2, 'second.member@afyattude.org', 'Second Member', 'test', 'member', 'active')
         ON CONFLICT (tenant_id, email) DO NOTHING`,
        [secondUserId, tenantId],
      );
      await exec.query(
        `INSERT INTO journal.daily_logs (tenant_id, member_id, log_date, reflection_note)
         VALUES ($1, $2, '2026-12-20', 'amina'),
                ($1, $3, '2026-12-20', 'second')`,
        [tenantId, memberId, secondUserId],
      );
    });

    await db.withActorContext(
      { tenantId, actorId: memberId, actorRole: 'member' },
      async (exec) => {
        const visible = await exec.query<{ member_id: string; reflection_note: string }>(
          'SELECT member_id, reflection_note FROM journal.daily_logs',
        );
        expect(visible.rows).toHaveLength(1);
        expect(visible.rows[0]!.member_id).toBe(memberId);
        expect(visible.rows[0]!.reflection_note).toBe('amina');
      },
    );
  });

  it('denies UPDATE and DELETE on the append-only audit table', async () => {
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO audit.audit_log
          (tenant_id, actor_id, actor_role, action_id, target_type, decision, request_id)
         VALUES ($1, $2, 'member', 'journal.log_daily', 'daily_log', 'allow', 'test-audit')`,
        [tenantId, memberId],
      );
    });

    await db.withActorContext(
      { tenantId, actorId: memberId, actorRole: 'member' },
      async (exec) => {
        await expect(
          exec.query(
            `UPDATE audit.audit_log SET decision = 'deny' WHERE tenant_id = $1`,
            [tenantId],
          ),
        ).rejects.toBeTruthy();
      },
    );

    await db.withActorContext(
      { tenantId, actorId: memberId, actorRole: 'member' },
      async (exec) => {
        await expect(
          exec.query('DELETE FROM audit.audit_log WHERE tenant_id = $1', [tenantId]),
        ).rejects.toBeTruthy();
      },
    );
  });

  it('returns the identical idempotency replay without running the handler twice', async () => {
    const cache = new CacheService();
    const service = new IdempotencyService(db, cache);
    let handlerRuns = 0;

    const first = await service.executeIdempotent({
      idempotencyKey: 'stable-core-test-key',
      tenantId,
      actorId: memberId,
      routeKey: 'journal.log_daily',
      requestBody: { log_date: '2026-12-21' },
      traceId: 'idem-test',
      handler: async () => {
        handlerRuns += 1;
        return { ok: true, run: handlerRuns };
      },
    });
    const replay = await service.executeIdempotent({
      idempotencyKey: 'stable-core-test-key',
      tenantId,
      actorId: memberId,
      routeKey: 'journal.log_daily',
      requestBody: { log_date: '2026-12-21' },
      traceId: 'idem-test',
      handler: async () => {
        handlerRuns += 1;
        return { ok: false, run: handlerRuns };
      },
    });

    expect(handlerRuns).toBe(1);
    expect(first.replayed).toBe(false);
    expect(replay.replayed).toBe(true);
    expect(replay.body).toEqual(first.body);
  });

  it('blocks member mutations in pending_clinician_approval', async () => {
    const pendingId = '22222222-2222-4222-8222-222222222222';
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO identity.users
          (id, tenant_id, email, full_name, password_hash, role, account_status)
         VALUES ($1, $2, 'pending.member@afyattude.org', 'Pending Member', 'test', 'member', 'active')
         ON CONFLICT (tenant_id, email) DO NOTHING`,
        [pendingId, tenantId],
      );
      await exec.query(
        `INSERT INTO clinical.member_profiles
          (user_id, tenant_id, enrollment_status, height_cm, baseline_weight_kg, baseline_waist_cm)
         VALUES ($1, $2, 'pending_clinician_approval', 165, 70, 82)
         ON CONFLICT (user_id) DO NOTHING`,
        [pendingId, tenantId],
      );
    });

    await db.withActorContext(
      { tenantId, actorId: pendingId, actorRole: 'member', asSuperuser: false },
      async (exec) => {
        await expect(
          assertMemberApprovedIfMember(exec, {
            tenantId,
            actorId: pendingId,
            role: 'member',
            traceId: 'pending-test',
          } as never),
        ).rejects.toBeTruthy();
      },
    );
  });

  it('keeps triage AI drafts hidden from a member until clinician confirmation', async () => {
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO triage.triage_requests
          (tenant_id, member_id, symptoms_text, ai_draft_assessment,
           ai_draft_recommendations, ai_draft_proposed_prescription, clinician_status)
         VALUES ($1, $2, 'Dizziness', 'Draft assessment', 'Draft recommendation',
                 'Draft prescription', 'pending_clinician_review')`,
        [tenantId, memberId],
      );
    });

    const triage = new TriageService(
      db,
      new AuditService(),
      new OutboxService(),
      { draftTriage: async () => ({}) } as never,
      { resolveEffectiveConfig: async () => undefined } as never,
    );
    const memberView = await triage.listMyRequests({
      tenantId,
      actorId: memberId,
      role: 'member',
      traceId: 'triage-view-test',
      email: 'amina.member@afyattude.org',
      requestIp: '127.0.0.1',
      userAgent: 'vitest',
    });

    expect(memberView.items[0]).not.toHaveProperty('ai_draft_assessment');
    expect(memberView.items[0]).not.toHaveProperty('ai_draft_recommendations');
    expect(memberView.items[0]).not.toHaveProperty('ai_draft_proposed_prescription');
    expect(memberView.items[0]!.final_member_response).toBeNull();
  });

  it('hides unreleased progress reports from member RLS', async () => {
    await db.withSystemContext(async (exec) => {
      await exec.query(
        `INSERT INTO clinical.progress_reports
          (tenant_id, member_id, report_period, period_start, period_end,
           computed_metrics, ai_narrative_draft, review_status)
         VALUES ($1, $2, 'weekly', '2026-12-14', '2026-12-21',
                 '{}'::jsonb, 'Hidden draft', 'pending_clinician_review')`,
        [tenantId, memberId],
      );
    });

    await db.withActorContext(
      { tenantId, actorId: memberId, actorRole: 'member' },
      async (exec) => {
        const pending = await exec.query(
          'SELECT id FROM clinical.progress_reports WHERE member_id = $1',
          [memberId],
        );
        expect(pending.rows).toHaveLength(0);
      },
    );
  });
});
