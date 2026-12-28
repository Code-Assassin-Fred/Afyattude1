import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { ltree } from '@electric-sql/pglite/contrib/ltree';
import { vector } from '@electric-sql/pglite/vector';
import pg, { type Pool as PgPool, type PoolClient } from 'pg';

const { Pool, types: pgTypes } = pg;
type Pool = PgPool;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** PostgreSQL DATE type OID. Returned as plain `YYYY-MM-DD` strings (never JS Date) in both modes. */
const DATE_OID = 1082;
pgTypes.setTypeParser(DATE_OID, (value: string) => value);

export interface ActorContext {
  tenantId: string;
  actorId?: string | null;
  actorRole: string;
  asSuperuser?: boolean;
}

export interface DbQueryResult<T extends Record<string, unknown> = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface DbExecutor {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<DbQueryResult<T>>;
}

export interface DatabaseServiceOptions {
  databaseUrl?: string;
  migrationDatabaseUrl?: string;
  pgliteDataDir?: string;
  autoMigrate?: boolean;
}

/**
 * Dual-mode PostgreSQL service:
 * 1) Uses `pg.Pool` when `DATABASE_URL` is configured.
 * 2) Falls back seamlessly to embedded PostgreSQL (`@electric-sql/pglite`) on disk
 *    (`.pglite-data/` or `:memory:` for isolated tests) when `DATABASE_URL` is unset.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;
  private migrationPool: Pool | null = null;
  private pglite: PGlite | null = null;
  private pgliteQueue: Promise<unknown> = Promise.resolve();
  private initialized = false;
  private readonly mode: 'pg' | 'pglite';
  private readonly pgliteDataDir: string;
  private readonly databaseUrl?: string;
  private readonly migrationDatabaseUrl?: string;
  private readonly autoMigrate: boolean;

  constructor(options?: DatabaseServiceOptions) {
    this.databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;
    this.migrationDatabaseUrl =
      options?.migrationDatabaseUrl ?? process.env.MIGRATION_DATABASE_URL ?? this.databaseUrl;
    this.pgliteDataDir =
      options?.pgliteDataDir ??
      process.env.PGLITE_DATA_DIR ??
      path.resolve(process.cwd(), '.pglite-data');
    this.autoMigrate = options?.autoMigrate ?? true;
    this.mode = this.databaseUrl ? 'pg' : 'pglite';
  }

  getMode(): 'pg' | 'pglite' {
    return this.mode;
  }

  async onModuleInit(): Promise<void> {
    await this.init();
  }

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (process.env.NODE_ENV === 'production' && !this.databaseUrl) {
      throw new Error(
        'DATABASE_URL must be configured in production; embedded PGlite is for local development and tests.',
      );
    }

    if (this.mode === 'pg') {
      this.pool = new Pool({
        connectionString: this.databaseUrl,
        connectionTimeoutMillis: 10_000,
      });
      this.migrationPool =
        this.migrationDatabaseUrl && this.migrationDatabaseUrl !== this.databaseUrl
          ? new Pool({
              connectionString: this.migrationDatabaseUrl,
              connectionTimeoutMillis: 10_000,
            })
          : this.pool;
    } else {
      const inMemory =
        this.pgliteDataDir === ':memory:' || this.pgliteDataDir.startsWith('memory://');
      if (!inMemory) {
        fs.mkdirSync(this.pgliteDataDir, { recursive: true });
      }
      // Load the contrib extensions the migrations rely on (ltree for org paths, pgvector
      // for future embeddings). gen_random_uuid() is core since PG13 so pgcrypto is optional.
      this.pglite = await PGlite.create({
        dataDir: inMemory ? undefined : this.pgliteDataDir,
        extensions: { ltree, vector },
        parsers: { [DATE_OID]: (value: string) => value },
      });
      await this.pglite.waitReady;
    }

    this.initialized = true;

    if (this.autoMigrate) {
      await this.runMigrations();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }

  async close(): Promise<void> {
    if (!this.initialized) {
      return;
    }
    if (this.pool) {
      if (this.migrationPool && this.migrationPool !== this.pool) {
        await this.migrationPool.end();
      }
      await this.pool.end();
      this.pool = null;
      this.migrationPool = null;
    }
    if (this.pglite) {
      await this.pglite.close();
      this.pglite = null;
    }
    this.initialized = false;
  }

  private enqueuePglite<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.pgliteQueue.then(fn, fn);
    this.pgliteQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Executes SQL migrations in `src/db/migrations/` inside a tracked `public._schema_migrations` table.
   */
  async runMigrations(migrationsDir = path.join(__dirname, 'migrations')): Promise<string[]> {
    if (!this.initialized) {
      await this.init();
    }

    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    const applied: string[] = [];

    const executeMigrations = async (exec: {
      query: <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<DbQueryResult<T>>;
      execRaw: (sql: string) => Promise<void>;
    }) => {
      await exec.query(`
        CREATE TABLE IF NOT EXISTS public._schema_migrations (
          filename TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);

      const existing = await exec.query<{ filename: string }>(
        'SELECT filename FROM public._schema_migrations',
      );
      const appliedSet = new Set(existing.rows.map((r) => r.filename));

      for (const file of files) {
        if (appliedSet.has(file)) {
          continue;
        }
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await exec.query('BEGIN');
        try {
          await exec.execRaw(sql);
          await exec.query('INSERT INTO public._schema_migrations (filename) VALUES ($1)', [file]);
          await exec.query('COMMIT');
          applied.push(file);
        } catch (err) {
          await exec.query('ROLLBACK');
          throw new Error(
            `Migration ${file} failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    };

    if (this.mode === 'pg') {
      const client = await (this.migrationPool ?? this.pool)!.connect();
      try {
        await executeMigrations({
          query: async <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => {
            const res = await client.query<T>(sql, params);
            return { rows: res.rows, rowCount: res.rowCount };
          },
          execRaw: async (sql: string) => {
            await client.query(sql);
          },
        });
      } finally {
        client.release();
      }
    } else {
      await this.enqueuePglite(async () => {
        const pg = this.pglite!;
        await executeMigrations({
          query: async <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => {
            const res = await pg.query<T>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          execRaw: async (sql: string) => {
            await pg.exec(sql);
          },
        });
      });
    }

    return applied;
  }

  /**
   * Executes a callback inside a PostgreSQL transaction with `SET LOCAL app.tenant_id`,
   * `SET LOCAL app.actor_id`, `SET LOCAL app.actor_role`, and `SET LOCAL ROLE app_user`
   * (unless `asSuperuser: true`) so PostgreSQL FORCE ROW LEVEL SECURITY and privilege checks enforce.
   */
  async withActorContext<T>(
    actor: ActorContext,
    fn: (db: DbExecutor) => Promise<T>,
  ): Promise<T> {
    if (!this.initialized) {
      await this.init();
    }

    const applySessionSettings = async (exec: DbExecutor) => {
      await exec.query("SELECT set_config('app.tenant_id', $1, true)", [actor.tenantId]);
      await exec.query("SELECT set_config('app.actor_id', $1, true)", [actor.actorId ?? '']);
      await exec.query("SELECT set_config('app.actor_role', $1, true)", [actor.actorRole]);
      if (!actor.asSuperuser) {
        await exec.query('SET LOCAL ROLE app_user');
      }
    };

    if (this.mode === 'pg') {
      const client: PoolClient = await this.pool!.connect();
      const exec: DbExecutor = {
        query: async <R extends Record<string, unknown>>(sql: string, params?: unknown[]) => {
          const res = await client.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.rowCount };
        },
      };
      try {
        await exec.query('BEGIN');
        await applySessionSettings(exec);
        const result = await fn(exec);
        await exec.query('COMMIT');
        return result;
      } catch (err) {
        await exec.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    return this.enqueuePglite(async () => {
      const pg = this.pglite!;
      const exec: DbExecutor = {
        query: async <R extends Record<string, unknown>>(sql: string, params?: unknown[]) => {
          const res = await pg.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
      };
      await exec.query('BEGIN');
      try {
        await applySessionSettings(exec);
        const result = await fn(exec);
        await exec.query('COMMIT');
        return result;
      } catch (err) {
        await exec.query('ROLLBACK').catch(() => undefined);
        throw err;
      }
    });
  }

  /**
   * Executes a callback inside a system-level transaction (used for auth lookup,
   * worker outbox relay, and seed/admin setup before a tenant/actor JWT exists).
   */
  async withSystemContext<T>(fn: (db: DbExecutor) => Promise<T>): Promise<T> {
    return this.withActorContext(
      {
        tenantId: '00000000-0000-0000-0000-000000000000',
        actorId: '',
        actorRole: 'system',
        asSuperuser: true,
      },
      fn,
    );
  }
}
