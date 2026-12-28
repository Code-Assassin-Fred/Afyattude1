-- 001_extensions_and_schemas.sql
-- Sets up required schemas, roles, extensions, and RLS session context helpers.

-- pgcrypto is optional: gen_random_uuid() is built into PostgreSQL 13+ (and PGlite).
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
EXCEPTION
  WHEN OTHERS THEN NULL;
END
$$;
CREATE EXTENSION IF NOT EXISTS ltree;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    -- Vector extension is optional in embedded PGlite unless loaded explicitly
    NULL;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  EXECUTE format('GRANT app_user TO %I', current_user);
EXCEPTION
  WHEN OTHERS THEN NULL;
END
$$;

CREATE SCHEMA IF NOT EXISTS tenant;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS clinical;
CREATE SCHEMA IF NOT EXISTS nutrition;
CREATE SCHEMA IF NOT EXISTS meal_plan;
CREATE SCHEMA IF NOT EXISTS journal;
CREATE SCHEMA IF NOT EXISTS triage;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS outbox;

GRANT USAGE ON SCHEMA tenant, identity, clinical, nutrition, meal_plan, journal, triage, audit, outbox TO app_user;

CREATE OR REPLACE FUNCTION tenant.current_tenant_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION identity.current_actor_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.actor_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION identity.current_actor_role() RETURNS TEXT AS $$
  SELECT NULLIF(current_setting('app.actor_role', true), '');
$$ LANGUAGE SQL STABLE;
