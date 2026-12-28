'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Field, Select, StatTile, Tabs, TextArea, TextInput } from '@/components/ui';
import { PortalState, RecordList } from '@/components/PortalStates';
import { errorMessage, isRecord, PortalRecord, readPortalData, rowsFrom, runPortalAction, textValue } from '@/lib/portal';
import { useResource } from '@/components/clinician/shared';
import { bffAuth } from '@/lib/api';

const PANELS = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'consent', label: 'Consent Records' },
  { id: 'audit', label: 'Audit Log' },
  { id: 'settings', label: 'Settings' },
] as const;

type PanelId = (typeof PANELS)[number]['id'];

const SCOPES = ['global', 'client_triage', 'admin_copilot', 'reports'] as const;
const PROVIDERS = [
  { id: 'openai', label: 'OpenAI', env: 'OPENAI_API_KEY', model: 'gpt-4o-mini' },
  { id: 'deepseek', label: 'DeepSeek', env: 'DEEPSEEK_API_KEY', model: 'deepseek-chat' },
  { id: 'anthropic', label: 'Anthropic', env: 'ANTHROPIC_API_KEY', model: 'claude-haiku-4-5' },
  { id: 'google', label: 'Google', env: 'GOOGLE_AI_API_KEY', model: 'gemini-2.5-flash' },
] as const;
type ProviderSetting = { model: string; enabled: boolean; useGlobal: boolean; configId?: string };

function resolvePanel(hash: string): PanelId {
  if (hash === 'ai') return 'settings';
  return PANELS.some((item) => item.id === hash) ? (hash as PanelId) : 'overview';
}

function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(actionId: string, payload: PortalRecord, success: string, refresh?: () => void) {
    setBusy(actionId);
    setMessage(null);
    setError(null);
    try {
      await runPortalAction(actionId, payload);
      setMessage(success);
      refresh?.();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }
  return { busy, message, error, submit };
}

function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return (
    <>
      {action.error ? (
        <Alert tone="danger" title="Action could not be completed">
          {action.error}
        </Alert>
      ) : null}
      {action.message ? <Alert tone="success">{action.message}</Alert> : null}
    </>
  );
}

export default function AdminConsole() {
  const [panel, setPanel] = useState<PanelId>('overview');
  useEffect(() => {
    const syncPanelToHash = () => {
      const hash = window.location.hash.slice(1);
      setPanel(resolvePanel(hash));
    };
    syncPanelToHash();
    window.addEventListener('hashchange', syncPanelToHash);
    return () => window.removeEventListener('hashchange', syncPanelToHash);
  }, []);

  return (
    <div className="space-y-5">
      {panel === 'overview' ? <OverviewPanel /> : null}
      {panel === 'users' ? <UsersPanel /> : null}
      {panel === 'consent' ? <ConsentRecordsPanel /> : null}
      {panel === 'audit' ? <AuditLogPanel /> : null}
      {panel === 'settings' ? <SettingsPanel /> : null}
    </div>
  );
}

/* -------------------------------------------------------------- 1. Overview */
function OverviewPanel() {
  const overview = useResource<unknown>(() => readPortalData('/v1/admin/platform-overview'));
  return (
    <Card title="Platform overview" description="Member numbers, active users and check-in completion for the tenant.">
      <PortalState loading={overview.loading} error={overview.error} data={overview.data} label="platform KPIs" retry={overview.reload}>
        {(data) => {
          const values = (typeof data === 'object' && data !== null ? data : {}) as PortalRecord;
          const total = Number(values.total_members ?? 0);
          const active = Number(values.active_members ?? 0);
          const completionRate = values.checkin_completion_rate
            ? `${textValue(values.checkin_completion_rate)}%`
            : total > 0
              ? `${Math.round((active / total) * 100)}%`
              : '—';
          return (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <StatTile label="Total members" value={textValue(values.total_members)} />
              <StatTile label="Active users" value={textValue(values.active_members)} tone="success" />
              <StatTile label="Check-in completion" value={completionRate} tone="primary" />
              <StatTile label="Pending approvals" value={textValue(values.pending_approvals)} tone="warning" />
              <StatTile label="Urgent triage open" value={textValue(values.urgent_triage_open)} tone="danger" />
            </div>
          );
        }}
      </PortalState>
    </Card>
  );
}

/* ----------------------------------------------------------------- 2. Users */
const USER_SUBVIEWS = [
  { id: 'list', label: 'All users' },
  { id: 'upsert', label: 'Create or update account' },
  { id: 'access', label: 'Account access & status' },
] as const;

type UserSubview = (typeof USER_SUBVIEWS)[number]['id'];

function UsersPanel() {
  const users = useResource<unknown>(() => readPortalData('/v1/admin/users'));
  const action = useAction();
  const [subview, setSubview] = useState<UserSubview>('list');
  const [id, setId] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('member');
  const [password, setPassword] = useState('');
  const [toggleId, setToggleId] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  function openCreate() {
    setId('');
    setName('');
    setEmail('');
    setPhone('');
    setRole('member');
    setPassword('');
    setSubview('upsert');
  }

  function openEdit(user: PortalRecord) {
    setId(textValue(user.id, ''));
    setName(textValue(user.full_name, ''));
    setEmail(textValue(user.email, ''));
    setPhone(textValue(user.phone, ''));
    setRole(textValue(user.role, 'member'));
    setPassword('');
    setSubview('upsert');
  }

  return (
    <div className="space-y-4">
      <Tabs
        tabs={USER_SUBVIEWS}
        value={subview}
        label="User management sections"
        onChange={(next) => setSubview(next as UserSubview)}
      />

      <Feedback action={action} />

      {subview === 'list' ? (
        <Card
          title="Users"
          description="All tenant accounts with status controls and password reset."
          actions={
            <Button size="sm" onClick={openCreate}>
              Create account
            </Button>
          }
        >
          <PortalState loading={users.loading} error={users.error} data={users.data} label="users" retry={users.reload}>
            {(data) => {
              const userRows = rowsFrom(data);
              if (!userRows.length) {
                return <EmptyState title="No users found" description="Create an account to get started." />;
              }
              return (
                <DataTable
                  caption="Tenant users"
                  columns={[
                    { key: 'name', label: 'Name' },
                    { key: 'email', label: 'Email' },
                    { key: 'phone', label: 'Phone' },
                    { key: 'role', label: 'Role' },
                    { key: 'status', label: 'Status' },
                    { key: 'actions', label: 'Actions' },
                  ]}
                >
                  {userRows.map((u) => {
                    const userId = textValue(u.id, '');
                    const userEmail = textValue(u.email, '');
                    const isActive = textValue(u.account_status, 'active') === 'active';
                    return (
                      <tr key={userId}>
                        <td className="px-3 py-2 font-medium">{textValue(u.full_name)}</td>
                        <td className="px-3 py-2 text-xs text-ink-secondary">{userEmail}</td>
                        <td className="px-3 py-2 text-xs text-ink-secondary">{textValue(u.phone)}</td>
                        <td className="px-3 py-2">
                          <Badge tone="neutral">{textValue(u.role)}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={isActive ? 'success' : 'warning'}>{textValue(u.account_status, 'active')}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1.5">
                            {isActive ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                actionId="admin.user_toggle_active"
                                disabled={!userId || action.busy === 'admin.user_toggle_active'}
                                onClick={() =>
                                  action.submit(
                                    'admin.user_toggle_active',
                                    { user_id: userId, active: false },
                                    'Account deactivated.',
                                    users.reload,
                                  )
                                }
                              >
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                actionId="admin.user_toggle_active"
                                disabled={!userId || action.busy === 'admin.user_toggle_active'}
                                onClick={() =>
                                  action.submit(
                                    'admin.user_toggle_active',
                                    { user_id: userId, active: true },
                                    'Account reactivated.',
                                    users.reload,
                                  )
                                }
                              >
                                Reactivate
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              actionId="auth.request_password_reset"
                              disabled={!userEmail || userEmail === '—'}
                              onClick={() =>
                                action.submit(
                                  'auth.request_password_reset',
                                  { email: userEmail },
                                  `Password reset instructions requested for ${userEmail}.`,
                                )
                              }
                            >
                              Reset password
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(u)}>
                              Edit
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </DataTable>
              );
            }}
          </PortalState>
        </Card>
      ) : null}

      {subview === 'upsert' ? (
        <Card title="Create or update account" description="User lifecycle changes are audited. Password reset is triggered separately by the account owner.">
          <div className="space-y-3">
            <Field label="User ID (leave blank to create)" htmlFor="admin-user-id">
              <TextInput id="admin-user-id" value={id} onChange={(e) => setId(e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" htmlFor="admin-user-name">
                <TextInput id="admin-user-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Email" htmlFor="admin-user-email">
                <TextInput id="admin-user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Phone" htmlFor="admin-user-phone">
                <TextInput id="admin-user-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Role" htmlFor="admin-user-role">
                <Select id="admin-user-role" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="member">Member</option>
                  <option value="clinician">Clinician</option>
                  <option value="coach">Coach</option>
                  <option value="admin">Admin</option>
                </Select>
              </Field>
            </div>
            <Field label="Temporary password (optional)" htmlFor="admin-user-password">
              <TextInput id="admin-user-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button
              actionId="admin.user_upsert"
              disabled={!email || !name}
              loading={action.busy === 'admin.user_upsert'}
              onClick={() =>
                action.submit(
                  'admin.user_upsert',
                  { id: id || null, email, full_name: name, phone: phone || null, role, password: password || null },
                  'Account saved.',
                  users.reload,
                )
              }
            >
              Save account
            </Button>
          </div>
        </Card>
      ) : null}

      {subview === 'access' ? (
        <Card title="Account access & status" description="Deactivate a user or restore an account by ID.">
          <div className="space-y-3">
            <Field label="User ID" htmlFor="admin-toggle-id">
              <TextInput id="admin-toggle-id" value={toggleId} onChange={(e) => setToggleId(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                actionId="admin.user_toggle_active"
                disabled={!toggleId}
                onClick={() =>
                  action.submit('admin.user_toggle_active', { user_id: toggleId, active: false }, 'Account deactivated.', users.reload)
                }
              >
                Deactivate
              </Button>
              <Button
                actionId="admin.user_toggle_active"
                variant="secondary"
                disabled={!toggleId}
                onClick={() =>
                  action.submit('admin.user_toggle_active', { user_id: toggleId, active: true }, 'Account reactivated.', users.reload)
                }
              >
                Reactivate
              </Button>
            </div>
          </div>
          <div className="mt-4 border-t border-border pt-4">
            <Field label="Password reset email" htmlFor="admin-reset-email">
              <TextInput id="admin-reset-email" type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />
            </Field>
            <Button
              className="mt-2"
              size="sm"
              actionId="auth.request_password_reset"
              disabled={!resetEmail}
              onClick={() => action.submit('auth.request_password_reset', { email: resetEmail }, 'Password reset instructions requested.')}
            >
              Trigger password reset
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------- 4. Consent Records */
function ConsentRecordsPanel() {
  const consents = useResource<unknown>(() => readPortalData('/v1/admin/consent-records'));
  return (
    <Card title="Consent Records" description="View member consents, policy versions and grant states (Kenya DPA 2019).">
      <PortalState loading={consents.loading} error={consents.error} data={consents.data} label="consent records" retry={consents.reload}>
        {(data) => (
          <RecordList
            rows={rowsFrom(data)}
            emptyTitle="No consent records"
            emptyDescription="New consent records will be available here."
            renderRow={(row) => (
              <div className="rounded-[4px] border border-border bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{textValue(row.consent_type)}</span>
                  <Badge tone={row.granted === true ? 'success' : 'warning'}>{row.granted === true ? 'Granted' : 'Not granted'}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Policy {textValue(row.policy_version)} · user {textValue(row.user_id)} · {textValue(row.recorded_at)}
                </p>
              </div>
            )}
          />
        )}
      </PortalState>
    </Card>
  );
}

/* ------------------------------------------------------------- 5. Audit Log */
function AuditLogPanel() {
  const audit = useResource<unknown>(() => readPortalData('/v1/admin/audit-logs?limit=100'));
  return (
    <Card title="Audit Log" description="Track record access, changes and approvals in the append-only audit log.">
      <PortalState loading={audit.loading} error={audit.error} data={audit.data} label="audit log" retry={audit.reload}>
        {(data) => (
          <RecordList
            rows={rowsFrom(data)}
            emptyTitle="No audit records"
            emptyDescription="Governed actions will be recorded here."
            renderRow={(row) => (
              <div className="rounded-[4px] border border-border bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{textValue(row.action_id)}</span>
                  <Badge tone={row.decision === 'allow' ? 'success' : 'warning'}>{textValue(row.decision)}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  {textValue(row.actor_role)} · {textValue(row.target_type)} · {textValue(row.created_at)}
                </p>
                <p className="text-xs text-ink-muted">Request {textValue(row.request_id)}</p>
              </div>
            )}
          />
        )}
      </PortalState>
    </Card>
  );
}

/* -------------------------------------------------------------- 6. Settings */
function SettingsPanel() {
  const me = useResource<unknown>(() => bffAuth.me());
  const configs = useResource<unknown>(() => readPortalData('/v1/admin/ai-provider-configs'));
  const action = useAction();
  const [platformName, setPlatformName] = useState('Afyattude Metabolic Wellness');
  const [supportEmail, setSupportEmail] = useState('support@afyattude.org');
  const [notifyAlerts, setNotifyAlerts] = useState(true);
  const [enforceMfa, setEnforceMfa] = useState(false);

  const [selectedScope, setSelectedScope] = useState<(typeof SCOPES)[number]>('global');
  const [selectedProviderByScope, setSelectedProviderByScope] = useState<Record<string, string>>({
    global: 'deepseek',
    client_triage: 'deepseek',
    admin_copilot: 'deepseek',
    reports: 'deepseek',
  });
  const [settings, setSettings] = useState<Record<string, ProviderSetting>>(() => {
    const initial: Record<string, ProviderSetting> = {};
    for (const scope of SCOPES) {
      for (const provider of PROVIDERS) {
        initial[`${scope}.${provider.id}`] = { model: provider.model, enabled: true, useGlobal: scope !== 'global' };
      }
    }
    return initial;
  });
  const [zeroRetention, setZeroRetention] = useState(true);

  useEffect(() => {
    for (const config of rowsFrom(configs.data)) {
      const key = `${textValue(config.workload_scope)}.${textValue(config.provider_id)}`;
      if (!settings[key]) continue;
      setSettings((current) => {
        const existing = current[key];
        if (!existing) return current;
        return {
          ...current,
          [key]: {
            ...existing,
            model: textValue(config.model_name, existing.model),
            enabled: Boolean(config.is_enabled),
            useGlobal: Boolean(config.use_global_default),
            configId: textValue(config.id, ''),
          },
        };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configs.data]);

  function update(key: string, next: Partial<ProviderSetting>) {
    setSettings((current) => {
      const existing = current[key];
      return existing ? { ...current, [key]: { ...existing, ...next } } : current;
    });
  }

  const user = isRecord(me.data) && isRecord(me.data.user) ? me.data.user : {};

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Admin profile & password" description="Your administrator identity and password reset.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Name</p>
              <p className="mt-0.5 text-sm font-semibold text-ink-primary">{textValue(user.full_name, 'Platform Admin')}</p>
            </div>
            <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Email</p>
              <p className="mt-0.5 text-sm font-semibold text-ink-primary break-all">{textValue(user.email, '—')}</p>
            </div>
          </div>
          {user.email ? (
            <Button
              className="mt-4"
              actionId="auth.request_password_reset"
              variant="secondary"
              onClick={() => action.submit('auth.request_password_reset', { email: user.email }, 'Password reset instructions sent.')}
            >
              Send password reset email
            </Button>
          ) : null}
        </Card>

        <Card title="Platform details, notifications & security" description="Tenant metadata, admin alerts and security controls.">
          <div className="space-y-3">
            <Field label="Platform name" htmlFor="platform-name">
              <TextInput id="platform-name" value={platformName} onChange={(e) => setPlatformName(e.target.value)} />
            </Field>
            <Field label="Support contact email" htmlFor="support-email">
              <TextInput id="support-email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink-primary">
              <input type="checkbox" checked={notifyAlerts} onChange={(e) => setNotifyAlerts(e.target.checked)} />
              Notify on security & audit anomalies
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-primary">
              <input type="checkbox" checked={enforceMfa} onChange={(e) => setEnforceMfa(e.target.checked)} />
              Require MFA for clinician and admin logins
            </label>
          </div>
        </Card>
      </div>

      <Alert tone="info" title="Secret values are never displayed or requested">
        Only environment-variable references are shown here. Provider credentials remain in the AI service environment and are never sent to or returned by this UI.
      </Alert>

      <Card title="AI provider & model routing" description="Select a workload scope and choose which Frontier AI provider and model handles it.">
        <PortalState loading={configs.loading} error={configs.error} data={configs.data} label="AI provider settings" retry={configs.reload}>
          {() => {
            const activeProviderId = selectedProviderByScope[selectedScope] ?? 'deepseek';
            const provider = PROVIDERS.find((p) => p.id === activeProviderId) ?? PROVIDERS[0]!;
            const key = `${selectedScope}.${provider.id}`;
            const value = settings[key] ?? { model: provider.model, enabled: true, useGlobal: selectedScope !== 'global' };

            return (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Workload scope" htmlFor="ai-scope-select">
                    <Select
                      id="ai-scope-select"
                      value={selectedScope}
                      onChange={(e) => setSelectedScope(e.target.value as (typeof SCOPES)[number])}
                    >
                      {SCOPES.map((scope) => (
                        <option key={scope} value={scope}>
                          {scope.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Frontier AI provider" htmlFor="ai-provider-select">
                    <Select
                      id="ai-provider-select"
                      value={activeProviderId}
                      onChange={(e) =>
                        setSelectedProviderByScope((prev) => ({
                          ...prev,
                          [selectedScope]: e.target.value,
                        }))
                      }
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} ({p.model})
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Model" htmlFor={`model-${key}`}>
                    <TextInput
                      id={`model-${key}`}
                      value={value.model}
                      onChange={(e) => update(key, { model: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 items-end">
                  <Field label="API key environment variable" htmlFor={`env-${key}`}>
                    <TextInput id={`env-${key}`} value={provider.env} readOnly aria-readonly="true" />
                  </Field>
                  <div className="flex flex-wrap items-center gap-4 pb-2">
                    <label className="flex items-center gap-2 text-sm text-ink-primary">
                      <input type="checkbox" checked={value.enabled} onChange={(e) => update(key, { enabled: e.target.checked })} />
                      Enabled
                    </label>
                    {selectedScope !== 'global' ? (
                      <label className="flex items-center gap-2 text-sm text-ink-primary">
                        <input type="checkbox" checked={value.useGlobal} onChange={(e) => update(key, { useGlobal: e.target.checked })} />
                        Use global default
                      </label>
                    ) : null}
                    <label className="flex items-center gap-2 text-sm text-ink-primary">
                      <input type="checkbox" checked={zeroRetention} onChange={(e) => setZeroRetention(e.target.checked)} />
                      Zero-retention verified
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    actionId="admin.ai_provider_config_upsert"
                    loading={action.busy === 'admin.ai_provider_config_upsert'}
                    onClick={() =>
                      action.submit(
                        'admin.ai_provider_config_upsert',
                        {
                          provider_id: provider.id,
                          workload_scope: selectedScope,
                          model_name: value.model,
                          is_enabled: value.enabled,
                          use_global_default: selectedScope === 'global' ? false : value.useGlobal,
                          zero_retention_verified: zeroRetention,
                        },
                        `${provider.label} settings saved for ${selectedScope}.`,
                        configs.reload,
                      )
                    }
                  >
                    Save settings
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    actionId="admin.ai_provider_config_test"
                    disabled={!value.configId}
                    onClick={() =>
                      action.submit('admin.ai_provider_config_test', { config_id: value.configId }, `Connection test completed for ${provider.label}.`)
                    }
                  >
                    Test connection
                  </Button>
                </div>
                <p className="text-xs text-ink-muted">No key value is stored or exposed in this screen.</p>
              </div>
            );
          }}
        </PortalState>
        <Feedback action={action} />
      </Card>
    </div>
  );
}
