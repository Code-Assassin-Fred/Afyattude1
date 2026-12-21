-- 005_audit_outbox_and_idempotency.sql
-- Immutable append-only audit log, transactional outbox, and 24-hour idempotency replay store.

CREATE TABLE IF NOT EXISTS audit.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  actor_id UUID,
  actor_role TEXT,
  action_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'deny')),
  request_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_tenant_created ON audit.audit_log (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit.audit_log (tenant_id, action_id, created_at DESC);

CREATE TABLE IF NOT EXISTS outbox.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  topic TEXT NOT NULL,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_outbox_unpublished ON outbox.events (created_at) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS outbox.idempotency_keys (
  idempotency_key TEXT NOT NULL,
  tenant_id UUID NOT NULL,
  actor_id UUID NOT NULL,
  route_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
  PRIMARY KEY (tenant_id, actor_id, route_key, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON outbox.idempotency_keys (expires_at);

GRANT SELECT, INSERT ON audit.audit_log TO app_user;
REVOKE UPDATE, DELETE ON audit.audit_log FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON outbox.events, outbox.idempotency_keys TO app_user;
