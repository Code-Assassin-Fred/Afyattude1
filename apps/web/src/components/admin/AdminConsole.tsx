'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Field, Select, StatTile, TextArea, TextInput } from '@/components/ui';
import { PortalState, RecordList } from '@/components/PortalStates';
import { errorMessage, PortalRecord, readPortalData, rowsFrom, runPortalAction, textValue } from '@/lib/portal';
import { useResource } from '@/components/clinician/shared';

const PANELS = [
  { id: 'overview', label: 'KPIs' },
  { id: 'users', label: 'Users' },
  { id: 'foods', label: 'Food database' },
  { id: 'templates', label: 'Templates' },
  { id: 'ai', label: 'AI providers' },
  { id: 'audit', label: 'Audit & consent' },
] as const;
type PanelId = (typeof PANELS)[number]['id'];
const SCOPES = ['global', 'client_triage', 'admin_copilot', 'reports'] as const;
const PROVIDERS = [
  { id: 'openai', label: 'OpenAI', env: 'OPENAI_API_KEY', model: 'gpt-4o-mini' },
  { id: 'deepseek', label: 'DeepSeek', env: 'DEEPSEEK_API_KEY', model: 'deepseek-chat' },
  { id: 'anthropic', label: 'Anthropic', env: 'ANTHROPIC_API_KEY', model: 'claude-haiku-4-5' },
  { id: 'google', label: 'Google', env: 'GOOGLE_AI_API_KEY', model: 'gemini-2.5-flash' },
] as const;
type ConfigKey = `${(typeof SCOPES)[number]}.${(typeof PROVIDERS)[number]['id']}`;
type ProviderSetting = { model: string; enabled: boolean; useGlobal: boolean; configId?: string };

function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(actionId: string, payload: PortalRecord, success: string, refresh?: () => void) {
    setBusy(actionId); setMessage(null); setError(null);
    try { await runPortalAction(actionId, payload); setMessage(success); refresh?.(); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(null); }
  }
  return { busy, message, error, submit };
}
function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return <>{action.error ? <Alert tone="danger" title="Action could not be completed">{action.error}</Alert> : null}{action.message ? <Alert tone="success">{action.message}</Alert> : null}</>;
}

export default function AdminConsole() {
  const [panel, setPanel] = useState<PanelId>('overview');
  useEffect(() => {
    const syncPanelToHash = () => {
      const hash = window.location.hash.slice(1);
      setPanel(PANELS.some((item) => item.id === hash) ? (hash as PanelId) : 'overview');
    };
    syncPanelToHash();
    window.addEventListener('hashchange', syncPanelToHash);
    return () => window.removeEventListener('hashchange', syncPanelToHash);
  }, []);
  return <div className="space-y-5">
    {panel === 'overview' ? <OverviewPanel /> : null}
    {panel === 'users' ? <UsersPanel /> : null}
    {panel === 'foods' ? <FoodPanel /> : null}
    {panel === 'templates' ? <TemplatesPanel /> : null}
    {panel === 'ai' ? <AiSettingsPanel /> : null}
    {panel === 'audit' ? <AuditConsentPanel /> : null}
  </div>;
}

function OverviewPanel() {
  const overview = useResource<unknown>(() => readPortalData('/v1/admin/platform-overview'));
  return <Card title="Platform overview" description="Operational KPIs for the tenant.">
    <PortalState loading={overview.loading} error={overview.error} data={overview.data} label="platform KPIs" retry={overview.reload}>{(data) => {
      const values = (typeof data === 'object' && data !== null ? data : {}) as PortalRecord;
      return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><StatTile label="Total members" value={textValue(values.total_members)} /><StatTile label="Pending approvals" value={textValue(values.pending_approvals)} tone="warning" /><StatTile label="Active members" value={textValue(values.active_members)} tone="success" /><StatTile label="Urgent triage open" value={textValue(values.urgent_triage_open)} tone="danger" /><StatTile label="Reports pending review" value={textValue(values.reports_pending_review)} tone="accent" /></div>;
    }}</PortalState>
  </Card>;
}

function UsersPanel() {
  const action = useAction();
  const [id, setId] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('member');
  const [password, setPassword] = useState('');
  const [toggleId, setToggleId] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Create or update account" description="User lifecycle changes are audited. Password reset is triggered separately by the account owner.">
      <div className="space-y-3">
        <Field label="User ID (leave blank to create)" htmlFor="admin-user-id"><TextInput id="admin-user-id" value={id} onChange={(e) => setId(e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Full name" htmlFor="admin-user-name"><TextInput id="admin-user-name" value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Email" htmlFor="admin-user-email"><TextInput id="admin-user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Field label="Phone" htmlFor="admin-user-phone"><TextInput id="admin-user-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field><Field label="Role" htmlFor="admin-user-role"><Select id="admin-user-role" value={role} onChange={(e) => setRole(e.target.value)}><option value="member">Member</option><option value="clinician">Clinician</option><option value="coach">Coach</option><option value="admin">Admin</option></Select></Field></div>
        <Field label="Temporary password (optional)" htmlFor="admin-user-password"><TextInput id="admin-user-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button actionId="admin.user_upsert" disabled={!email || !name} loading={action.busy === 'admin.user_upsert'} onClick={() => action.submit('admin.user_upsert', { id: id || null, email, full_name: name, phone: phone || null, role, password: password || null }, 'Account saved.')}>Save account</Button>
      </div>
    </Card>
    <Card title="Account status" description="Deactivate a user or restore an account by ID.">
      <div className="space-y-3"><Field label="User ID" htmlFor="admin-toggle-id"><TextInput id="admin-toggle-id" value={toggleId} onChange={(e) => setToggleId(e.target.value)} /></Field><div className="flex flex-wrap gap-2"><Button actionId="admin.user_toggle_active" disabled={!toggleId} onClick={() => action.submit('admin.user_toggle_active', { user_id: toggleId, active: false }, 'Account deactivated.')}>Deactivate</Button><Button actionId="admin.user_toggle_active" variant="secondary" disabled={!toggleId} onClick={() => action.submit('admin.user_toggle_active', { user_id: toggleId, active: true }, 'Account reactivated.')}>Reactivate</Button></div></div>
      <div className="mt-4 border-t border-border pt-4"><Field label="Password reset email" htmlFor="admin-reset-email"><TextInput id="admin-reset-email" type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} /></Field><Button className="mt-2" size="sm" actionId="auth.request_password_reset" disabled={!resetEmail} onClick={() => action.submit('auth.request_password_reset', { email: resetEmail }, 'Password reset instructions requested.')}>Trigger password reset</Button></div>
      <div className="mt-4"><EmptyState title="Account list is not available from this API" description="Create/update and activate/deactivate controls use the governed admin actions. User listing can be enabled when the Core API exposes its tenant-scoped listing endpoint." /></div>
    </Card>
    <Feedback action={action} />
  </div>;
}

function FoodPanel() {
  const action = useAction();
  const [foodId, setFoodId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [localNames, setLocalNames] = useState('');
  const [category, setCategory] = useState('vegetable');
  const [group, setGroup] = useState('approved');
  const [kcal, setKcal] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fiber, setFiber] = useState('');
  const [protein, setProtein] = useState('');
  const [fat, setFat] = useState('');
  const [query, setQuery] = useState('');
  const [foods, setFoods] = useState<PortalRecord[]>([]);
  const [searchState, setSearchState] = useState<{ loading: boolean; error: string | null; searched: boolean }>({ loading: false, error: null, searched: false });
  async function search(event: React.FormEvent) {
    event.preventDefault();
    setSearchState({ loading: true, error: null, searched: true });
    try { setFoods(rowsFrom(await readPortalData(`/v1/nutrition/foods/search?q=${encodeURIComponent(query)}&limit=50`))); }
    catch (cause) { setSearchState({ loading: false, error: errorMessage(cause), searched: true }); return; }
    setSearchState({ loading: false, error: null, searched: true });
  }
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Food database" description="Search existing food rows and maintain Kenyan names, macros and Afyattude group.">
      <form className="flex gap-2" onSubmit={search}><Field label="Search foods" htmlFor="food-admin-search"><TextInput id="food-admin-search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field><Button className="mt-6" actionId="food.search" type="submit">Search</Button></form>
      {searchState.loading ? <p role="status" className="py-3 text-sm text-ink-secondary">Loading food records…</p> : null}
      {searchState.error ? <Alert tone="danger" title="Could not load foods">{searchState.error}</Alert> : null}
      {!searchState.loading && !searchState.error && searchState.searched ? <RecordList rows={foods} emptyTitle="No matching foods" emptyDescription="Try a different search term." renderRow={(food) => <div className="rounded-md border border-border bg-surface p-3"><p className="font-semibold">{textValue(food.name)}</p><p className="text-xs text-ink-secondary">{textValue(food.source)} · {textValue(food.carbs_g_per_100g)}g carbs · {textValue(food.afyattude_group)}</p></div>} /> : null}
      {!searchState.searched ? <EmptyState title="Search the catalog" description="Current KFCT, USDA, Open Food Facts and custom rows will appear here." /> : null}
    </Card>
    <Card title="Add or update Kenyan food" description="Nutrition values are per 100 g and remain database-grounded.">
      <div className="space-y-3"><Field label="Food ID (for update)" htmlFor="food-id"><TextInput id="food-id" value={foodId} onChange={(e) => setFoodId(e.target.value)} /></Field><Field label="Barcode" htmlFor="food-barcode-admin"><TextInput id="food-barcode-admin" value={barcode} onChange={(e) => setBarcode(e.target.value)} /></Field><Field label="Food name" htmlFor="food-name"><TextInput id="food-name" value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Local names (comma separated)" htmlFor="food-local-names"><TextInput id="food-local-names" value={localNames} onChange={(e) => setLocalNames(e.target.value)} /></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="Category" htmlFor="food-category"><TextInput id="food-category" value={category} onChange={(e) => setCategory(e.target.value)} /></Field><Field label="Afyattude group" htmlFor="food-group"><Select id="food-group" value={group} onChange={(e) => setGroup(e.target.value)}><option value="approved">Approved</option><option value="moderate_limit">Moderate limit</option><option value="avoid">Avoid</option></Select></Field>{[['Energy kcal', kcal, setKcal], ['Carbs g', carbs, setCarbs], ['Fiber g', fiber, setFiber], ['Protein g', protein, setProtein], ['Fat g', fat, setFat]].map(([label, value, setter]) => <Field key={label as string} label={label as string} htmlFor={`food-${(label as string).toLowerCase().replaceAll(' ', '-')}`}><TextInput id={`food-${(label as string).toLowerCase().replaceAll(' ', '-')}`} type="number" step="0.01" value={value as string} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)} /></Field>)}</div><Button actionId="admin.food_upsert" disabled={!name || !kcal || !carbs} loading={action.busy === 'admin.food_upsert'} onClick={() => action.submit('admin.food_upsert', { id: foodId || null, barcode: barcode || null, name, local_names: localNames.split(',').map((part) => part.trim()).filter(Boolean), category, afyattude_group: group, serving_unit: 'g', serving_grams: 100, kcal_per_100g: Number(kcal), carbs_g_per_100g: Number(carbs), fiber_g_per_100g: Number(fiber || 0), protein_g_per_100g: Number(protein || 0), fat_g_per_100g: Number(fat || 0) }, 'Food record saved.')}>Save food record</Button></div>
      <Feedback action={action} />
    </Card>
  </div>;
}

function TemplatesPanel() {
  const action = useAction();
  const [name, setName] = useState('');
  const [track, setTrack] = useState('moderate');
  const [slotsJson, setSlotsJson] = useState('[]');
  const [parseError, setParseError] = useState<string | null>(null);
  function save() {
    try {
      const slots = JSON.parse(slotsJson) as unknown;
      if (!Array.isArray(slots)) throw new Error('Slots must be a JSON array.');
      setParseError(null);
      void action.submit('admin.template_upsert', { name, track_code: track, slots, is_active: true, is_admin_template: true }, 'Weekly meal-plan template saved.');
    } catch (cause) { setParseError(errorMessage(cause)); }
  }
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Meal plan templates" description="Publish a reusable weekly template for members and households.">
      <div className="space-y-3"><Field label="Template name" htmlFor="template-name"><TextInput id="template-name" value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Track" htmlFor="template-track"><Select id="template-track" value={track} onChange={(e) => setTrack(e.target.value)}><option value="liberal">Liberal</option><option value="moderate">Moderate</option><option value="strict">Strict</option></Select></Field><Field label="Weekly slots (JSON)" htmlFor="template-slots" hint='Array of day_of_week, meal_slot and saved_meal_id/custom_food_id records.'><TextArea id="template-slots" rows={6} value={slotsJson} onChange={(e) => setSlotsJson(e.target.value)} /></Field>{parseError ? <Alert tone="danger" title="Invalid template slots">{parseError}</Alert> : null}<Button actionId="admin.template_upsert" disabled={!name.trim()} loading={action.busy === 'admin.template_upsert'} onClick={save}>Publish template</Button></div>
      <Feedback action={action} />
    </Card>
    <Card title="Template readiness" description="Templates are cloned through the weekly_plan.apply_template member action.">
      <EmptyState title="Template listing is not available from this API" description="This console publishes audited templates. Listing saved schedules requires a tenant-scoped template GET endpoint." />
    </Card>
  </div>;
}

function AiSettingsPanel() {
  const configs = useResource<unknown>(() => readPortalData('/v1/admin/ai-provider-configs'));
  const action = useAction();
  const [settings, setSettings] = useState<Record<string, ProviderSetting>>(() => {
    const initial: Record<string, ProviderSetting> = {};
    for (const scope of SCOPES) for (const provider of PROVIDERS) initial[`${scope}.${provider.id}`] = { model: provider.model, enabled: true, useGlobal: scope !== 'global' };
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
        return { ...current, [key]: { ...existing, model: textValue(config.model_name, existing.model), enabled: Boolean(config.is_enabled), useGlobal: Boolean(config.use_global_default), configId: textValue(config.id, '') } };
      });
    }
    // Apply the server snapshot once when first loaded; local edits are not overwritten on refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configs.data]);
  function update(key: string, next: Partial<ProviderSetting>) {
    setSettings((current) => {
      const existing = current[key];
      return existing ? { ...current, [key]: { ...existing, ...next } } : current;
    });
  }
  return <div className="space-y-5">
    <Alert tone="info" title="Secret values are never displayed or requested">Only environment-variable references are shown here. Provider credentials remain in the AI service environment and are never sent to or returned by this UI.</Alert>
    <Alert tone="warning" title="Provider persistence limitation">This web form exposes all 16 scope/provider combinations. The current Core API stores one active provider record per scope, so a save selects that scope’s active provider; persisting four independent providers inside each scope requires a backend contract/schema change outside this web-only scope.</Alert>
    <Card title="Independent AI workload settings" description="Configure each provider per workload scope. Scope overrides can fall back to the global default.">
      <PortalState loading={configs.loading} error={configs.error} data={configs.data} label="AI provider settings" retry={configs.reload}>{() => <div className="space-y-6">
        {SCOPES.map((scope) => <section key={scope} aria-labelledby={`scope-${scope}`}><h3 id={`scope-${scope}`} className="mb-3 text-base font-semibold capitalize text-ink-primary">{scope.replaceAll('_', ' ')}</h3><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{PROVIDERS.map((provider) => {
          const key = `${scope}.${provider.id}`;
          const value = settings[key] ?? { model: provider.model, enabled: true, useGlobal: scope !== 'global' };
          return <article key={key} className="rounded-lg border border-border bg-surface p-4" data-config-key={key}><div className="flex items-center justify-between gap-2"><h4 className="font-semibold">{provider.label}</h4><Badge>{scope}</Badge></div><div className="mt-3"><Field label="Model" htmlFor={`model-${key}`}><TextInput id={`model-${key}`} value={value.model} onChange={(e) => update(key, { model: e.target.value })} /></Field></div><div className="mt-3"><Field label="API key environment variable" htmlFor={`env-${key}`}><TextInput id={`env-${key}`} value={provider.env} readOnly aria-readonly="true" /></Field></div><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={value.enabled} onChange={(e) => update(key, { enabled: e.target.checked })} />Enabled</label>{scope !== 'global' ? <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={value.useGlobal} onChange={(e) => update(key, { useGlobal: e.target.checked })} />Use global default</label> : null}<label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={zeroRetention} onChange={(e) => setZeroRetention(e.target.checked)} />Zero-retention verified</label><Button className="mt-3 w-full" size="sm" actionId="admin.ai_provider_config_upsert" loading={action.busy === 'admin.ai_provider_config_upsert'} onClick={() => action.submit('admin.ai_provider_config_upsert', { provider_id: provider.id, workload_scope: scope, model_name: value.model, is_enabled: value.enabled, use_global_default: scope === 'global' ? false : value.useGlobal, zero_retention_verified: zeroRetention }, `${provider.label} settings saved for ${scope}.`, configs.reload)}>Save settings</Button><Button className="mt-2 w-full" size="sm" variant="secondary" actionId="admin.ai_provider_config_test" disabled={!value.configId} onClick={() => action.submit('admin.ai_provider_config_test', { config_id: value.configId }, `Connection test completed for ${provider.label}.`)}>Test connection</Button><p className="mt-2 text-xs text-ink-muted">No key value is stored or exposed in this screen.</p></article>;
        })}</div></section>)}
      </div>}</PortalState>
      <Feedback action={action} />
    </Card>
    <EmptyState title="Safety ceilings remain active" description="Red-flag screening runs before model calls. Triage, coaching and reports stay clinician-held regardless of provider or scope." />
  </div>;
}

function AuditConsentPanel() {
  const audit = useResource<unknown>(() => readPortalData('/v1/admin/audit-logs?limit=100'));
  const consents = useResource<unknown>(() => readPortalData('/v1/admin/consent-records'));
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Append-only audit log" description="Read-only audit history of governed platform actions.">
      <PortalState loading={audit.loading} error={audit.error} data={audit.data} label="audit log" retry={audit.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No audit records" emptyDescription="Governed actions will be recorded here." renderRow={(row) => <div className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{textValue(row.action_id)}</span><Badge tone={row.decision === 'allow' ? 'success' : 'warning'}>{textValue(row.decision)}</Badge></div><p className="mt-1 text-xs text-ink-secondary">{textValue(row.actor_role)} · {textValue(row.target_type)} · {textValue(row.created_at)}</p><p className="text-xs text-ink-muted">Request {textValue(row.request_id)}</p></div>} />}</PortalState>
    </Card>
    <Card title="Member consents" description="Review recorded consent type, policy version and grant state.">
      <PortalState loading={consents.loading} error={consents.error} data={consents.data} label="consent records" retry={consents.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No consent records" emptyDescription="New consent records will be available here." renderRow={(row) => <div className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{textValue(row.consent_type)}</span><Badge tone={row.granted === true ? 'success' : 'warning'}>{row.granted === true ? 'Granted' : 'Not granted'}</Badge></div><p className="mt-1 text-xs text-ink-secondary">Policy {textValue(row.policy_version)} · user {textValue(row.user_id)} · {textValue(row.recorded_at)}</p></div>} />}</PortalState>
    </Card>
  </div>;
}
