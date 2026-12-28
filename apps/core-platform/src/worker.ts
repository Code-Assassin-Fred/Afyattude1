import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AiServiceClient } from './common/ai-service.client.js';
import { EventBusService } from './common/event-bus.service.js';
import { StorageService } from './common/storage.service.js';
import { DatabaseService } from './db/database.service.js';
import { PrivacyDpaService } from './modules/admin/admin.service.js';
import { AuditService, OutboxService } from './modules/audit/audit-outbox.service.js';
import { ReportService } from './modules/clinical/report.service.js';

export async function relayOutboxBatch(
  db: DatabaseService,
  eventBus: EventBusService,
  batchSize = 50,
): Promise<number> {
  const rows = await db.withSystemContext(async (exec) => {
    const res = await exec.query<{
      id: string;
      topic: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT id, topic, payload
       FROM outbox.events
       WHERE published_at IS NULL
       ORDER BY created_at ASC
       LIMIT $1`,
      [batchSize],
    );
    return res.rows;
  });

  if (rows.length === 0) {
    return 0;
  }

  const publishedIds: string[] = [];
  for (const row of rows) {
    await eventBus.publish(row.topic, row.payload);
    publishedIds.push(row.id);
  }

  await db.withSystemContext(async (exec) => {
    await exec.query(
      'UPDATE outbox.events SET published_at = now() WHERE id = ANY($1::uuid[])',
      [publishedIds],
    );
  });

  return publishedIds.length;
}

export async function unlockDueFutureSelfLetters(
  db: DatabaseService,
  asOfDate?: string,
): Promise<Array<{ id: string; tenant_id: string; member_id: string }>> {
  return db.withSystemContext(async (exec) => {
    const res = await exec.query<{ id: string; tenant_id: string; member_id: string }>(
      `UPDATE clinical.future_self_letters
       SET is_unlocked = true
       WHERE is_unlocked = false
         AND unlock_date <= COALESCE($1::date, CURRENT_DATE)
       RETURNING id, tenant_id, member_id`,
      [asOfDate ?? null],
    );
    return res.rows;
  });
}

export async function flagInactiveMembers(
  db: DatabaseService,
  eventBus: EventBusService,
  daysThreshold = 4,
): Promise<Array<{ tenant_id: string; member_id: string; last_log_date: string | null }>> {
  const flagged = await db.withSystemContext(async (exec) => {
    const res = await exec.query<{
      tenant_id: string;
      member_id: string;
      last_log_date: string | null;
    }>(
      `SELECT mp.tenant_id, mp.user_id AS member_id, MAX(dl.log_date)::text AS last_log_date
       FROM clinical.member_profiles mp
       LEFT JOIN journal.daily_logs dl
         ON dl.member_id = mp.user_id AND dl.tenant_id = mp.tenant_id
       WHERE mp.enrollment_status = 'approved_active'
         AND mp.approved_at IS NOT NULL
         AND mp.approved_at::date <= CURRENT_DATE - ($1::int * INTERVAL '1 day')
       GROUP BY mp.tenant_id, mp.user_id
       HAVING MAX(dl.log_date) IS NULL
           OR MAX(dl.log_date) < CURRENT_DATE - ($1::int * INTERVAL '1 day')`,
      [daysThreshold],
    );
    return res.rows;
  });

  for (const row of flagged) {
    await eventBus.publish(`afyattude.${row.tenant_id}.member.inactivity_flagged`, {
      tenant_id: row.tenant_id,
      member_id: row.member_id,
      last_log_date: row.last_log_date,
      days_threshold: daysThreshold,
      flagged_at: new Date().toISOString(),
    });
  }

  return flagged;
}

export async function triggerPeriodicReports(
  db: DatabaseService,
  reportService: ReportService,
  period: 'weekly' | 'monthly',
  asOfDate = new Date().toISOString().slice(0, 10),
): Promise<number> {
  const lookbackDays = period === 'weekly' ? 7 : 30;
  const periodStart = new Date(Date.parse(asOfDate) - (lookbackDays - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const candidates = await db.withSystemContext(async (exec) => {
    const res = await exec.query<{
      tenant_id: string;
      member_id: string;
      clinician_id: string | null;
    }>(
      `SELECT mp.tenant_id, mp.user_id AS member_id,
              COALESCE(mp.assigned_clinician_id, (
                SELECT u.id FROM identity.users u
                WHERE u.tenant_id = mp.tenant_id AND u.role IN ('clinician', 'admin')
                LIMIT 1
              )) AS clinician_id
       FROM clinical.member_profiles mp
       WHERE mp.enrollment_status = 'approved_active'
         AND NOT EXISTS (
           SELECT 1 FROM clinical.progress_reports pr
           WHERE pr.tenant_id = mp.tenant_id
             AND pr.member_id = mp.user_id
             AND pr.report_period = $1
             AND pr.period_end >= $2::date
         )`,
      [period, periodStart],
    );
    return res.rows;
  });

  let generated = 0;
  for (const row of candidates) {
    if (!row.clinician_id) continue;
    await reportService.generateReport(
      {
        tenantId: row.tenant_id,
        actorId: row.clinician_id,
        role: 'clinician',
        email: 'worker@afyattude.local',
        traceId: `worker-${period}-${Date.now()}`,
        requestIp: '127.0.0.1',
        userAgent: 'afyattude-worker',
      },
      {
        member_id: row.member_id,
        report_period: period,
        period_start: periodStart,
        period_end: asOfDate,
      },
    );
    generated += 1;
  }

  return generated;
}

export async function runWorkerTick(deps: {
  db: DatabaseService;
  eventBus: EventBusService;
  reportService: ReportService;
  privacyService?: PrivacyDpaService;
  runPeriodicReports?: boolean;
}) {
  const relayed = await relayOutboxBatch(deps.db, deps.eventBus);
  const unlockedLetters = await unlockDueFutureSelfLetters(deps.db);
  const inactiveMembers = await flagInactiveMembers(deps.db, deps.eventBus, 4);
  const reconciledFirebaseUsers = deps.privacyService
    ? await deps.privacyService.reconcileDeletedFirebaseUsers()
    : 0;
  let weeklyReports = 0;
  if (deps.runPeriodicReports) {
    weeklyReports = await triggerPeriodicReports(deps.db, deps.reportService, 'weekly');
  }
  return {
    relayed,
    unlockedCount: unlockedLetters.length,
    inactiveFlaggedCount: inactiveMembers.length,
    reconciledFirebaseUsers,
    weeklyReports,
  };
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]!);

if (isDirectEntry) {
  (async () => {
    const db = new DatabaseService({ autoMigrate: true });
    await db.init();
    const eventBus = new EventBusService();
    const audit = new AuditService();
    const outbox = new OutboxService();
    const aiClient = new AiServiceClient();
    const storage = new StorageService();
    const reportService = new ReportService(db, audit, outbox, aiClient, storage);
    const privacyService = new PrivacyDpaService(db, audit, storage);

    const intervalMs = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 5000);
    let stopped = false;

    const shutdown = async () => {
      stopped = true;
      await eventBus.onModuleDestroy();
      await db.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    console.log(`Afyattude worker started (poll=${intervalMs}ms, db=${db.getMode()})`);
    while (!stopped) {
      try {
        const res = await runWorkerTick({ db, eventBus, reportService, privacyService });
        if (
          res.relayed > 0 ||
          res.unlockedCount > 0 ||
          res.inactiveFlaggedCount > 0 ||
          res.reconciledFirebaseUsers > 0
        ) {
          console.log('Worker tick:', JSON.stringify(res));
        }
      } catch (err) {
        console.error('Worker tick error:', err);
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
