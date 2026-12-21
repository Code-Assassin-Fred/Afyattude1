-- 010_ai_provider_configs.sql
-- Tenant AI provider configurations with independent routing across global, client_triage, admin_copilot, and reports.

CREATE TABLE IF NOT EXISTS tenant.ai_provider_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL CHECK (provider_id IN ('openai', 'deepseek', 'anthropic', 'google')),
  workload_scope TEXT NOT NULL CHECK (workload_scope IN ('global', 'client_triage', 'admin_copilot', 'reports')),
  model_name TEXT NOT NULL,
  base_url TEXT,
  encrypted_api_key TEXT,
  use_global_default BOOLEAN NOT NULL DEFAULT false,
  zero_retention_verified BOOLEAN NOT NULL DEFAULT true,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, workload_scope)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant.ai_provider_configs TO app_user;

ALTER TABLE tenant.ai_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.ai_provider_configs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_provider_configs_isolation ON tenant.ai_provider_configs;
CREATE POLICY ai_provider_configs_isolation ON tenant.ai_provider_configs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND identity.current_actor_role() IN ('admin', 'clinician', 'system')
  )
  WITH CHECK (
    tenant_id = tenant.current_tenant_id()
    AND identity.current_actor_role() IN ('admin', 'system')
  );
