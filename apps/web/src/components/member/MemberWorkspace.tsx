'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Activity, CalendarDays, HeartPulse, Utensils } from 'lucide-react';
import { AppShell, type NavItem } from '@/components/AppShell';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Field, Select, StatTile, TextArea, TextInput } from '@/components/ui';
import { PortalState, RecordList, TrendChart } from '@/components/PortalStates';
import { bffAuth, extractErrorMessage } from '@/lib/api';
import { errorMessage, isRecord, PortalRecord, readPortalData, rowsFrom, runPortalAction, textValue, todayIso } from '@/lib/portal';

type LoadResult<T> = { data: T | undefined; error: string | null; loading: boolean; reload: () => void };
function usePortalResource<T>(path: string, enabled = true, treatNotFoundAsEmpty = false): LoadResult<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setError(null);
    readPortalData<T>(path).then((value) => { if (active) setData(value); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (treatNotFoundAsEmpty && isRecord(cause) && cause.status === 404) {
          setData(null as T);
          return;
        }
        setError(errorMessage(cause));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, enabled, nonce, treatNotFoundAsEmpty]);
  return { data, error, loading, reload: () => setNonce((value) => value + 1) };
}

type ActionFeedback = { busy: string | null; message: string | null; error: string | null };
function useActionFeedback() {
  const [state, setState] = useState<ActionFeedback>({ busy: null, message: null, error: null });
  async function submit(actionId: string, payload: PortalRecord, success: string, refresh?: () => void) {
    setState({ busy: actionId, message: null, error: null });
    try {
      await runPortalAction(actionId, payload);
      setState({ busy: null, message: success, error: null });
      refresh?.();
    } catch (cause) {
      setState({ busy: null, message: null, error: extractErrorMessage(cause) });
    }
  }
  return { ...state, submit };
}

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'meals', label: 'Meals & schedule' },
  { id: 'progress', label: 'Weekly progress' },
  { id: 'care', label: 'Care & reports' },
  { id: 'privacy', label: 'Privacy & fertility' },
] as const;
type MemberTab = (typeof TABS)[number]['id'];
const MEMBER_NAV: NavItem[] = [
  { href: '/member', label: 'Today', icon: 'member' },
  { href: '/member#meals', label: 'Meals & schedule', icon: 'home' },
  { href: '/member#progress', label: 'Weekly progress', icon: 'onboarding' },
  { href: '/member#care', label: 'Care & reports', icon: 'clinician' },
  { href: '/member#privacy', label: 'Privacy & fertility', icon: 'admin' },
];
const MEMBER_ENROLLMENT_NAV: NavItem[] = [
  { href: '/member', label: 'Enrollment status', icon: 'member' },
];

export default function MemberWorkspace() {
  const [session, setSession] = useState<Awaited<ReturnType<typeof bffAuth.me>>>();
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<MemberTab>('today');
  useEffect(() => {
    bffAuth.me().then(setSession).catch((cause: unknown) => setAuthError(extractErrorMessage(cause)));
  }, []);
  useEffect(() => {
    const syncTabToHash = () => {
      const hash = window.location.hash.slice(1);
      setTab(TABS.some((item) => item.id === hash) ? (hash as MemberTab) : 'today');
    };
    syncTabToHash();
    window.addEventListener('hashchange', syncTabToHash);
    return () => window.removeEventListener('hashchange', syncTabToHash);
  }, []);

  if (!session && !authError) {
    return <main className="min-h-screen bg-surface p-8 text-center text-ink-secondary" role="status">Loading your member workspace…</main>;
  }
  if (authError || !session) {
    return <main className="min-h-screen bg-surface p-6"><Alert tone="danger" title="Could not load member workspace">{authError ?? 'Sign in to continue.'}</Alert></main>;
  }
  const { user, enrollment_status: enrollmentStatus } = session;
  if (user.role !== 'member') {
    return <main className="min-h-screen bg-surface p-6"><Alert tone="warning" title="Member access only">This workspace is available to member accounts.</Alert></main>;
  }
  if (enrollmentStatus !== 'approved_active') {
    return (
      <AppShell title="Member enrollment" subtitle="Your care starts after clinician review." userName={user.full_name} userRole={user.role} navItems={MEMBER_ENROLLMENT_NAV}>
        <section className="mx-auto max-w-2xl space-y-4" aria-labelledby="approval-heading">
          <Alert tone="warning" title="Approval pending" role="status">
            Your enrollment is awaiting clinician approval. Daily logging and clinical features remain unavailable until approval.
          </Alert>
          <Card title="Enrollment status" description="A clinician will review your baseline and selected care track.">
            <p id="approval-heading" className="font-semibold text-ink-primary">Pending clinician approval</p>
            <p className="mt-2 text-sm text-ink-secondary">You can return here to check your status. No AI-generated drafts are available in the member workspace.</p>
          </Card>
        </section>
      </AppShell>
    );
  }
  return (
    <AppShell title="Member workspace" subtitle="Small daily actions, grounded in your care plan." userName={user.full_name} userRole={user.role} enrollmentStatus={enrollmentStatus} navItems={MEMBER_NAV}>
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-sm text-ink-secondary"><HeartPulse className="h-4 w-4" aria-hidden /> Your clinician-approved wellness plan</div>
        {tab === 'today' ? <TodayPanel /> : null}
        {tab === 'meals' ? <MealsPanel /> : null}
        {tab === 'progress' ? <ProgressPanel /> : null}
        {tab === 'care' ? <CarePanel /> : null}
        {tab === 'privacy' ? <PrivacyPanel fertilityEnabled={Boolean(session.fertility_module_enabled)} /> : null}
      </div>
    </AppShell>
  );
}

function Feedback({ action }: { action: ReturnType<typeof useActionFeedback> }) {
  return <>{action.error ? <Alert tone="danger" title="Action could not be completed">{action.error}</Alert> : null}{action.message ? <Alert tone="success">{action.message}</Alert> : null}</>;
}

function TodayPanel() {
  const fasting = usePortalResource<unknown>('/v1/journal/fasting/active');
  const logs = usePortalResource<unknown>('/v1/journal/daily-logs');
  const plans = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules/today');
  const triage = usePortalResource<unknown>('/v1/ai/triage/my-requests');
  const action = useActionFeedback();
  const [protocol, setProtocol] = useState('16:8');
  const [triageSymptoms, setTriageSymptoms] = useState('');
  const [energy, setEnergy] = useState('');
  const [stress, setStress] = useState('');
  const [sleep, setSleep] = useState('');
  const [dailyWeight, setDailyWeight] = useState('');
  const [dailyWaist, setDailyWaist] = useState('');
  const [dailyGlucose, setDailyGlucose] = useState('');
  const [steps, setSteps] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const urgent = rowsFrom(triage.data).some((item) => item.is_urgent_red_flag === true && item.clinician_status === 'pending_clinician_review');
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {urgent ? <div className="lg:col-span-2"><Alert tone="danger" title="Urgent warning signs detected — seek immediate emergency medical attention" role="alert">Your care team has also been notified. Do not wait for an in-app response.</Alert></div> : null}
      <Card title="Fasting window" description="Track your current fasting window. Follow the protocol agreed with your clinician.">
        <PortalState loading={fasting.loading} error={fasting.error} data={fasting.data} label="fasting status" retry={fasting.reload}>
          {(data) => {
            const activeSession = isRecord(data) && isRecord(data.session) ? data.session : isRecord(data) ? data : {};
            const active = Boolean(activeSession.id || activeSession.started_at || activeSession.active);
            return <div className="space-y-3">
              {active ? <FastingTimer startedAt={textValue(activeSession.started_at, '')} targetHours={Number(activeSession.target_hours ?? 0)} /> : <p className="text-sm text-ink-secondary">No active fast. Start when it fits your approved plan.</p>}
              {active ? <Button actionId="fasting.stop" loading={action.busy === 'fasting.stop'} onClick={() => action.submit('fasting.stop', {}, 'Fasting window ended.', fasting.reload)}>End fast</Button> : <div className="flex flex-wrap gap-2">
                <Select aria-label="Fasting protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)}><option>14:10</option><option>16:8</option><option>18:6</option></Select>
                <Button actionId="fasting.start" loading={action.busy === 'fasting.start'} onClick={() => action.submit('fasting.start', { protocol, target_hours: Number(protocol.split(':')[0]) }, 'Fasting window started.', fasting.reload)}>Start fast</Button>
              </div>}
            </div>;
          }}
        </PortalState>
      </Card>
      <Card title="Daily check-in" description="A quick snapshot of how you are feeling today.">
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void action.submit('journal.log_daily', { log_date: todayIso(), energy_level: energy ? Number(energy) : null, stress_level: stress ? Number(stress) : null, sleep_hours: sleep ? Number(sleep) : null, weight_kg: dailyWeight ? Number(dailyWeight) : null, waist_cm: dailyWaist ? Number(dailyWaist) : null, fasting_glucose_mmol: dailyGlucose ? Number(dailyGlucose) : null, steps_count: steps ? Number(steps) : 0, symptoms_noticed: symptoms.split(',').map((item) => item.trim()).filter(Boolean) }, 'Daily check-in saved.', logs.reload); }}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Energy (1–10)" htmlFor="daily-energy"><TextInput id="daily-energy" type="number" min="1" max="10" value={energy} onChange={(e) => setEnergy(e.target.value)} /></Field>
            <Field label="Stress (0–10)" htmlFor="daily-stress"><TextInput id="daily-stress" type="number" min="0" max="10" value={stress} onChange={(e) => setStress(e.target.value)} /></Field>
            <Field label="Sleep (hours)" htmlFor="daily-sleep"><TextInput id="daily-sleep" type="number" min="0" max="24" step="0.25" value={sleep} onChange={(e) => setSleep(e.target.value)} /></Field>
            <Field label="Weight (kg)" htmlFor="daily-weight"><TextInput id="daily-weight" type="number" min="1" step="0.1" value={dailyWeight} onChange={(e) => setDailyWeight(e.target.value)} /></Field>
            <Field label="Waist (cm)" htmlFor="daily-waist"><TextInput id="daily-waist" type="number" min="1" step="0.1" value={dailyWaist} onChange={(e) => setDailyWaist(e.target.value)} /></Field>
            <Field label="Fasting glucose (mmol/L)" htmlFor="daily-glucose"><TextInput id="daily-glucose" type="number" min="0" step="0.1" value={dailyGlucose} onChange={(e) => setDailyGlucose(e.target.value)} /></Field>
            <Field label="Steps" htmlFor="daily-steps"><TextInput id="daily-steps" type="number" min="0" value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>
          </div>
          <Field label="Symptoms noticed (comma separated)" htmlFor="daily-symptoms"><TextInput id="daily-symptoms" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} /></Field>
          <Button actionId="journal.log_daily" type="submit" loading={action.busy === 'journal.log_daily'}>Save check-in</Button>
        </form>
        <PortalState loading={logs.loading} error={logs.error} data={logs.data} label="daily check-ins" retry={logs.reload}>
          {(data) => <p className="mt-3 text-xs text-ink-muted">{rowsFrom(data).length ? `${rowsFrom(data).length} recent daily log(s) recorded.` : 'No daily check-ins yet.'}</p>}
        </PortalState>
      </Card>
      <Card title="Today's planned meals" description="Confirm what you ate, or swap without changing the shared family schedule.">
        <PortalState loading={plans.loading} error={plans.error} data={plans.data} label="planned meals" retry={plans.reload}>
          {(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No planned meals today" emptyDescription="Add meals to a weekly schedule in Meals & schedule." renderRow={(meal) => <PlannedMeal key={textValue(meal.id)} meal={meal} refresh={plans.reload} />} />}
        </PortalState>
      </Card>
      <Card title="Triage follow-up" description="Only clinician-reviewed responses can appear here. AI drafts are never shown to members.">
        <div className="space-y-3">
          <Field label="What is concerning you?" htmlFor="triage-symptoms"><TextArea id="triage-symptoms" value={triageSymptoms} onChange={(e) => setTriageSymptoms(e.target.value)} maxLength={4000} placeholder="Describe symptoms or questions for your care team." /></Field>
          <Button actionId="triage.submit_request" loading={action.busy === 'triage.submit_request'} onClick={() => action.submit('triage.submit_request', { symptoms_text: triageSymptoms.trim(), structured_vitals: {} }, 'Your request was sent to your care team.', triage.reload)} disabled={!triageSymptoms.trim()}>Send to clinician</Button>
          <PortalState loading={triage.loading} error={triage.error} data={triage.data} label="triage requests" retry={triage.reload}>
            {(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No requests yet" emptyDescription="A clinician-reviewed response will appear here when available." renderRow={(item) => {
              const reviewed = item.clinician_status === 'confirmed' || item.clinician_status === 'edited_confirmed';
              return <div className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap items-center gap-2"><Badge tone={item.is_urgent_red_flag === true ? 'danger' : 'neutral'}>{item.is_urgent_red_flag === true ? 'Urgent' : textValue(item.clinician_status, 'Pending review')}</Badge><span className="text-xs text-ink-muted">{textValue(item.created_at)}</span></div>{reviewed ? <p className="mt-2 text-sm text-ink-primary">{textValue(item.final_member_response, 'Your clinician reviewed this request.')}</p> : <p className="mt-2 text-sm text-ink-secondary">Awaiting clinician review. No AI draft or recommendation is available here.</p>}</div>;
            }} />}
          </PortalState>
        </div>
      </Card>
      <div className="lg:col-span-2"><Feedback action={action} /></div>
      <div className="lg:col-span-2"><Card title="Recent progress" description="Longitudinal trends are available in Weekly progress."><p className="flex items-center gap-2 text-sm text-ink-secondary"><Activity className="h-4 w-4" />Your charts use recorded measurements and deterministic platform calculations.</p></Card></div>
    </div>
  );
}

function FastingTimer({ startedAt, targetHours }: { startedAt: string; targetHours: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return <p className="text-sm text-ink-secondary">Fasting window active · target {targetHours} hours</p>;
  const elapsedMinutes = Math.max(0, Math.floor((now - started) / 60_000));
  const targetMinutes = Math.max(0, Math.round(targetHours * 60));
  const remainingMinutes = Math.max(0, targetMinutes - elapsedMinutes);
  const formatDuration = (minutes: number) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return <div className="text-sm text-ink-secondary"><p>Started {new Date(started).toLocaleString('en-KE')}</p><p className="mt-1 font-semibold text-ink-primary" role="timer">Elapsed {formatDuration(elapsedMinutes)} · {formatDuration(remainingMinutes)} remaining</p></div>;
}

function PlannedMeal({ meal, refresh }: { meal: PortalRecord; refresh: () => void }) {
  const action = useActionFeedback();
  const saved = usePortalResource<unknown>('/v1/nutrition/saved-meals?scope=all');
  const [swapMealId, setSwapMealId] = useState('');
  const [saveSwap, setSaveSwap] = useState(false);
  const slotId = textValue(meal.weekly_slot_id ?? meal.slot_id ?? meal.id, '');
  const logDate = textValue(meal.log_date, todayIso());
  const savedMeals = rowsFrom(saved.data);
  const selectedMeal = savedMeals.find((item) => textValue(item.id) === swapMealId);
  const items = selectedMeal && Array.isArray(selectedMeal.items)
    ? selectedMeal.items
    : isRecord(meal.saved_meal) && Array.isArray(meal.saved_meal.items) ? meal.saved_meal.items : [];
  return <article className="rounded-md border border-border bg-surface p-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="font-semibold text-ink-primary">{textValue(meal.planned_title ?? meal.meal_name ?? meal.name ?? meal.title, 'Planned meal')}</p><p className="text-xs text-ink-secondary">{textValue(meal.meal_slot ?? meal.slot)} · {textValue(meal.status, 'unconfirmed')} · {textValue(meal.portion_multiplier, '1')} serving(s)</p></div>
      <Button actionId="meal_log.confirm_planned" size="sm" loading={action.busy === 'meal_log.confirm_planned'} onClick={() => action.submit('meal_log.confirm_planned', { weekly_slot_id: slotId, log_date: logDate, portion_multiplier: Number(meal.portion_multiplier ?? 1) }, 'Planned meal confirmed.', refresh)}>Confirm</Button>
    </div>
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <Field label="Swap with saved meal" htmlFor={`swap-${slotId}`}><Select id={`swap-${slotId}`} value={swapMealId} onChange={(e) => setSwapMealId(e.target.value)}><option value="">Choose a saved meal</option>{savedMeals.map((item) => <option key={textValue(item.id)} value={textValue(item.id)}>{textValue(item.name)}</option>)}</Select></Field>
      <label className="flex items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={saveSwap} onChange={(e) => setSaveSwap(e.target.checked)} />Save swap to weekly schedule</label>
      <Button actionId="meal_log.swap_planned" size="sm" variant="secondary" disabled={!selectedMeal || !items.length} loading={action.busy === 'meal_log.swap_planned'} onClick={() => action.submit('meal_log.swap_planned', { weekly_slot_id: slotId, log_date: logDate, saved_meal_id: selectedMeal?.id, title: textValue(selectedMeal?.name), update_weekly_schedule: saveSwap, items }, 'Meal swapped.', refresh)}>Swap</Button>
    </div>
    <PortalState loading={saved.loading} error={saved.error} data={saved.data} label="saved meals for swap" retry={saved.reload}>{(data) => rowsFrom(data).length ? null : <p className="mt-2 text-xs text-ink-muted">Save a meal before swapping this planned slot.</p>}</PortalState>
    <Feedback action={action} />
  </article>;
}

function MealsPanel() {
  const saved = usePortalResource<unknown>('/v1/nutrition/saved-meals?scope=all');
  const todayPlans = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules/today');
  const action = useActionFeedback();
  const [query, setQuery] = useState('');
  const [foodResults, setFoodResults] = useState<PortalRecord[]>([]);
  const [foodError, setFoodError] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [typedMeal, setTypedMeal] = useState('');
  const [typedPreview, setTypedPreview] = useState(false);
  const [mealItems, setMealItems] = useState<PortalRecord[]>([]);
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [householdId, setHouseholdId] = useState('');
  const [savedScope, setSavedScope] = useState<'personal' | 'family'>('personal');
  const [mealName, setMealName] = useState('');
  const [foodId, setFoodId] = useState('');
  const [grams, setGrams] = useState('100');
  const [scheduleName, setScheduleName] = useState('My weekly meals');
  const [templateId, setTemplateId] = useState('');
  const [scheduleSlots, setScheduleSlots] = useState<Record<string, string>>({});
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const mealSlots = ['breakfast', 'lunch', 'dinner'];
  async function searchFood(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setFoodError(null);
    try {
      const result = await runPortalAction<unknown>('food.search', { q: query.trim(), source: 'all', limit: 20 });
      setFoodResults(rowsFrom(result));
    } catch (cause) { setFoodError(errorMessage(cause)); }
  }
  async function lookupBarcode() {
    setFoodError(null);
    try {
      const result = await runPortalAction<unknown>('food.lookup_barcode', { barcode: barcode.trim() });
      setFoodResults(rowsFrom(result));
    } catch (cause) { setFoodError(errorMessage(cause)); }
  }
  async function parseMealText() {
    setFoodError(null);
    try {
      await runPortalAction('snap_verify.parse_text', { text: typedMeal.trim(), language: 'auto' });
      setTypedPreview(true);
      setMealName(typedMeal.trim());
    } catch (cause) { setFoodError(errorMessage(cause)); }
  }
  const schedulePayload = useMemo(() => ({
    name: scheduleName,
    track_code: 'moderate',
    is_active: true,
    slots: Object.entries(scheduleSlots).filter(([, id]) => id).map(([key, saved_meal_id]) => {
      const [day, slot] = key.split(':');
      return { day_of_week: days.indexOf(day ?? '') + 1, meal_slot: slot, saved_meal_id, portion_multiplier: 1 };
    }),
  }), [days, scheduleName, scheduleSlots]);
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Food search & meal logging" description="Search Kenyan food records, then log a manual or typed meal.">
      <form className="flex gap-2" onSubmit={searchFood}><Field label="Search foods" htmlFor="food-search"><TextInput id="food-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. sukuma wiki" /></Field><Button actionId="food.search" className="mt-6" type="submit">Search</Button></form>
      {foodError ? <Alert tone="danger" title="Food search failed">{foodError}</Alert> : null}
      <div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Barcode lookup" htmlFor="food-barcode"><TextInput id="food-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Barcode number" /></Field><Button actionId="food.lookup_barcode" size="sm" variant="secondary" disabled={!barcode.trim()} onClick={lookupBarcode}>Look up barcode</Button></div>
      <div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Typed meal (English or Kiswahili)" htmlFor="typed-meal"><TextInput id="typed-meal" value={typedMeal} onChange={(e) => setTypedMeal(e.target.value)} placeholder="e.g. mayai mawili na sukuma" /></Field><Button actionId="snap_verify.parse_text" size="sm" variant="secondary" disabled={!typedMeal.trim()} onClick={parseMealText}>Parse text</Button></div>
      {typedPreview ? <div className="mt-2 rounded-md border border-info-border bg-info-surface p-3 text-xs text-ink-primary">Review the text parse against real food records before saving. Nutrition values come from the food database.</div> : null}
      {!foodResults.length ? <EmptyState title="Search the food database" description="KFCT, USDA, Open Food Facts and approved custom foods are available." /> : <div className="mt-3 space-y-2">{foodResults.map((food, index) => <button key={textValue(food.id, String(index))} type="button" className="w-full rounded-md border border-border bg-surface p-3 text-left hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => { const selectedId = textValue(food.id, ''); setFoodId(selectedId); if (!mealName) setMealName(textValue(food.name, '')); setMealItems((existing) => [...existing, { food_id: selectedId, grams: Number(grams) || 100 }]); }}><span className="font-semibold text-ink-primary">{textValue(food.name)}</span><span className="ml-2 text-xs text-ink-secondary">{textValue(food.source)} · {textValue(food.carbs_g_per_100g)}g carbs/100g</span></button>)}</div>}
      <div className="mt-4 border-t border-border pt-4">
        <h3 className="font-semibold text-ink-primary">Log a meal</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Meal title" htmlFor="manual-meal-title"><TextInput id="manual-meal-title" value={mealName} onChange={(e) => setMealName(e.target.value)} /></Field><Field label="Food record ID" htmlFor="manual-food-id"><TextInput id="manual-food-id" value={foodId} onChange={(e) => setFoodId(e.target.value)} /></Field><Field label="Amount (grams)" htmlFor="manual-grams"><TextInput id="manual-grams" type="number" min="1" value={grams} onChange={(e) => setGrams(e.target.value)} /></Field></div>
        <p className="my-2 text-xs text-ink-secondary">{mealItems.length} food item(s) selected. Select another result to build a multi-item meal.</p>
        <Button className="mt-3" actionId="meal_log.create_manual" disabled={!foodId || !mealName.trim()} loading={action.busy === 'meal_log.create_manual'} onClick={() => action.submit('meal_log.create_manual', { log_date: todayIso(), meal_slot: 'breakfast', logging_method: typedPreview ? 'typed_text' : 'manual', title: mealName.trim(), items: mealItems.length ? mealItems : [{ food_id: foodId, grams: Number(grams) }] }, 'Meal logged.', saved.reload)}>Log meal</Button>
      </div>
      <Feedback action={action} />
    </Card>
    <Card title="Personal & household meals" description="Create a household, join with an invite code, and save recipes for family sharing.">
      <PortalState loading={saved.loading} error={saved.error} data={saved.data} label="saved meals" retry={saved.reload}>
        {(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No saved meals yet" emptyDescription="Create a personal or household meal below." renderRow={(meal) => <div className="rounded-md border border-border bg-surface p-3"><p className="font-semibold text-ink-primary">{textValue(meal.name)}</p><p className="text-xs text-ink-secondary">{textValue(meal.scope)} · {textValue(meal.serving_net_carbs_g)}g net carbs</p></div>} />}
      </PortalState>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Field label="Household name" htmlFor="household-name"><TextInput id="household-name" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} /></Field><Button actionId="household.create" size="sm" disabled={householdName.trim().length < 2} onClick={() => action.submit('household.create', { name: householdName.trim() }, 'Household created.')}>Create household</Button></div>
        <div className="space-y-2"><Field label="Invite code" htmlFor="household-invite"><TextInput id="household-invite" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} /></Field><Button actionId="household.join" size="sm" disabled={!inviteCode.trim()} onClick={() => action.submit('household.join', { invite_code: inviteCode.trim() }, 'Joined household.')}>Join household</Button></div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="Saved meal name" htmlFor="saved-meal-name"><TextInput id="saved-meal-name" value={mealName} onChange={(e) => setMealName(e.target.value)} /></Field><Field label="Selected food record ID" htmlFor="saved-meal-food"><TextInput id="saved-meal-food" value={foodId} onChange={(e) => setFoodId(e.target.value)} /></Field><Field label="Meal sharing" htmlFor="saved-meal-scope"><Select id="saved-meal-scope" value={savedScope} onChange={(e) => setSavedScope(e.target.value as 'personal' | 'family')}><option value="personal">Personal</option><option value="family">Household</option></Select></Field>{savedScope === 'family' ? <Field label="Household ID" htmlFor="saved-meal-household"><TextInput id="saved-meal-household" value={householdId} onChange={(e) => setHouseholdId(e.target.value)} /></Field> : null}</div>
      <Button className="mt-3" actionId="saved_meal.create" disabled={!mealName.trim() || !foodId} onClick={() => action.submit('saved_meal.create', { name: mealName.trim(), scope: savedScope, household_id: savedScope === 'family' ? householdId || null : null, items: mealItems.length ? mealItems : [{ food_id: foodId, grams: Number(grams) }] }, 'Saved meal created.', saved.reload)}>Save meal</Button>
      <Feedback action={action} />
    </Card>
    <Card title="Weekly meal scheduler" description="Plan breakfast, lunch and dinner for Monday–Sunday; meal logs do not overwrite this shared schedule.">
      <Field label="Schedule name" htmlFor="schedule-name"><TextInput id="schedule-name" value={scheduleName} onChange={(e) => setScheduleName(e.target.value)} /></Field>
      <div className="mt-3 overflow-x-auto"><table className="min-w-full text-sm"><thead><tr><th className="p-2 text-left">Day</th>{mealSlots.map((slot) => <th className="p-2 text-left capitalize" key={slot}>{slot}</th>)}</tr></thead><tbody>{days.map((day) => <tr key={day} className="border-t border-border"><th className="p-2 text-left">{day}</th>{mealSlots.map((slot) => <td className="p-2" key={slot}><Select aria-label={`${day} ${slot}`} value={scheduleSlots[`${day}:${slot}`] ?? ''} onChange={(e) => setScheduleSlots({ ...scheduleSlots, [`${day}:${slot}`]: e.target.value })}><option value="">Unplanned</option>{rowsFrom(saved.data).map((meal) => <option key={textValue(meal.id)} value={textValue(meal.id)}>{textValue(meal.name)}</option>)}</Select></td>)}</tr>)}</tbody></table></div>
      <Button className="mt-3" actionId="weekly_plan.upsert" disabled={!schedulePayload.slots.length} onClick={() => action.submit('weekly_plan.upsert', schedulePayload, 'Weekly schedule saved.', todayPlans.reload)}>Save weekly schedule</Button>
      <div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Published template ID" htmlFor="template-id"><TextInput id="template-id" value={templateId} onChange={(e) => setTemplateId(e.target.value)} /></Field><Button actionId="weekly_plan.apply_template" variant="secondary" disabled={!templateId.trim()} onClick={() => action.submit('weekly_plan.apply_template', { template_id: templateId.trim(), household_id: householdId || null }, 'Weekly template applied.', todayPlans.reload)}>Apply template</Button></div>
      <Feedback action={action} />
      <PortalState loading={todayPlans.loading} error={todayPlans.error} data={todayPlans.data} label="today's schedule" retry={todayPlans.reload}>{(data) => <p className="mt-3 text-xs text-ink-secondary">{rowsFrom(data).length} planned meal(s) today.</p>}</PortalState>
    </Card>
    <Card title="Daily meal confirmation" description="Confirm planned slots or use Swap on the Today tab to record a different meal.">
      <p className="flex items-center gap-2 text-sm text-ink-secondary"><Utensils className="h-4 w-4" />Confirm, swap, and log actions carry idempotency keys through the BFF.</p>
    </Card>
  </div>;
}

function ProgressPanel() {
  const [week, setWeek] = useState(1);
  const prefill = usePortalResource<unknown>(`/v1/journal/weekly-checkins/prefill?week_number=${week}`);
  const themes = usePortalResource<unknown>('/v1/journal/weekly-themes');
  const charts = usePortalResource<unknown>('/v1/journal/progress-charts?days=90');
  const action = useActionFeedback();
  const pre = isRecord(prefill.data) ? prefill.data : {};
  const chartRows = rowsFrom(charts.data);
  const themeRows = rowsFrom(themes.data);
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [adjustments, setAdjustments] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const theme = themeRows.find((row) => Number(row.week_number) === week);
  return <div className="space-y-5">
    <ScorecardPanel />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {['weight_kg', 'waist_cm', 'avg_fasting_glucose_mmol', 'avg_daily_net_carbs_g', 'avg_daily_steps'].map((key) => <StatTile key={key} label={key.replaceAll('_', ' ')} value={textValue(pre[`prefilled_${key}`] ?? pre[key])} />)}
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Weekly check-in" description="Confirm pre-filled measurements and reflect on your week.">
        <Field label="Program week" htmlFor="week-number"><Select id="week-number" value={String(week)} onChange={(e) => { setWeek(Number(e.target.value)); setWeight(''); setWaist(''); }}><option value="1">Week 1</option>{Array.from({ length: 11 }, (_, i) => <option key={i + 2} value={i + 2}>Week {i + 2}</option>)}</Select></Field>
        <PortalState loading={prefill.loading} error={prefill.error} data={prefill.data} label="weekly check-in prefill" retry={prefill.reload}>
          {(data) => <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); void action.submit('checkin.submit_weekly', { week_number: week, week_start_date: isRecord(data) ? textValue(data.week_start_date, todayIso()) : todayIso(), confirmed_weight_kg: weight ? Number(weight) : (isRecord(data) ? data.prefilled_weight_kg : null), confirmed_waist_cm: waist ? Number(waist) : (isRecord(data) ? data.prefilled_waist_cm : null), wins, challenges, next_week_adjustments: adjustments }, 'Weekly check-in submitted.'); }}>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Weight (kg)" htmlFor="weekly-weight"><TextInput id="weekly-weight" type="number" step="0.1" value={weight || textValue(pre.prefilled_weight_kg, '')} onChange={(e) => setWeight(e.target.value)} /></Field><Field label="Waist (cm)" htmlFor="weekly-waist"><TextInput id="weekly-waist" type="number" step="0.1" value={waist || textValue(pre.prefilled_waist_cm, '')} onChange={(e) => setWaist(e.target.value)} /></Field></div>
            <Field label="Wins" htmlFor="weekly-wins"><TextArea id="weekly-wins" value={wins} onChange={(e) => setWins(e.target.value)} /></Field>
            <Field label="Challenges" htmlFor="weekly-challenges"><TextArea id="weekly-challenges" value={challenges} onChange={(e) => setChallenges(e.target.value)} /></Field>
            <Field label="Next-week adjustments" htmlFor="weekly-adjustments"><TextArea id="weekly-adjustments" value={adjustments} onChange={(e) => setAdjustments(e.target.value)} /></Field>
            <Button actionId="checkin.submit_weekly" type="submit" loading={action.busy === 'checkin.submit_weekly'}>Submit weekly check-in</Button>
          </form>}
        </PortalState>
        <Feedback action={action} />
      </Card>
      <Card title="12-week learning themes" description="Weekly curriculum and milestone themes.">
        <PortalState loading={themes.loading} error={themes.error} data={themes.data} label="weekly themes" retry={themes.reload}>{() => <><RecordList rows={themeRows} emptyTitle="Themes are not available yet" emptyDescription="Your curriculum will appear here when it is published." renderRow={(row) => <div className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap gap-2"><Badge tone={Number(row.week_number) === week ? 'primary' : 'neutral'}>Week {textValue(row.week_number)}</Badge><span className="font-semibold">{textValue(row.title)}</span></div><p className="mt-1 text-sm text-ink-secondary">{textValue(row.summary)}</p>{Number(row.week_number) === week ? <p className="mt-2 text-sm text-ink-primary">{textValue(row.reflection_prompt)}</p> : null}</div>} />{theme ? <p className="mt-3 text-sm text-ink-secondary">Affirmation: {textValue(theme.daily_affirmation)}</p> : null}</>}</PortalState>
      </Card>
    </div>
    <Card title="Progress charts" description="Longitudinal trends for glucose, WHtR, BMI, HOMA-IR and daily net carbohydrates.">
      <PortalState loading={charts.loading} error={charts.error} data={charts.data} label="progress charts" retry={charts.reload}>
        {() => chartRows.length ? <><div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[['fasting_glucose_mmol', 'Fasting glucose (mmol/L)'], ['whtr', 'WHtR'], ['bmi', 'BMI'], ['homa_ir', 'HOMA-IR'], ['net_carbs_g', 'Daily net carbs (g)']].map(([key, label]) => <TrendChart key={key ?? ''} rows={chartRows} valueKey={key ?? ''} label={label ?? ''} />)}</div><DataTable caption="Progress chart data" columns={[{ key: 'date', label: 'Date' }, { key: 'fasting_glucose_mmol', label: 'Fasting glucose' }, { key: 'whtr', label: 'WHtR' }, { key: 'bmi', label: 'BMI' }, { key: 'homa_ir', label: 'HOMA-IR' }, { key: 'net_carbs_g', label: 'Net carbs g/day' }]}>{chartRows.map((row, i) => <tr key={textValue(row.date, String(i))}><td className="px-4 py-2">{textValue(row.date)}</td><td className="px-4 py-2">{textValue(row.fasting_glucose_mmol)}</td><td className="px-4 py-2">{textValue(row.whtr)}</td><td className="px-4 py-2">{textValue(row.bmi)}</td><td className="px-4 py-2">{textValue(row.homa_ir)}</td><td className="px-4 py-2">{textValue(row.net_carbs_g ?? row.daily_net_carbs_g)}</td></tr>)}</DataTable></> : <EmptyState title="No chart measurements yet" description="Keep logging meals and check-ins to build your longitudinal charts." />}
      </PortalState>
    </Card>
  </div>;
}

function ScorecardPanel() {
  const scorecard = usePortalResource<unknown>('/v1/onboarding/scorecard', true, true);
  const action = useActionFeedback();
  const [unit, setUnit] = useState<'mmol_l' | 'mg_dl'>('mmol_l');
  const [glucose, setGlucose] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  return <Card title="Metabolic scorecard" description="Record a clinician-reviewed milestone assessment. Glucose unit is explicit; platform calculations stay deterministic.">
    <PortalState loading={scorecard.loading} error={scorecard.error} data={scorecard.data} label="latest scorecard" retry={scorecard.reload}>{(data) => {
      const current = isRecord(data) ? data : {};
      return <div className="space-y-3"><div className="flex flex-wrap gap-3"><Badge tone={current.risk_band === 'highest' ? 'danger' : 'primary'}>{textValue(current.risk_band, 'No scorecard yet')}</Badge><span className="text-sm text-ink-secondary">Latest assessment: {textValue(current.assessment_type)}</span><span className="text-sm text-ink-secondary">Score: {textValue(current.score)}</span></div>
        <div className="grid gap-3 sm:grid-cols-3"><Field label="Glucose input unit" htmlFor="scorecard-unit"><Select id="scorecard-unit" value={unit} onChange={(e) => setUnit(e.target.value as 'mmol_l' | 'mg_dl')}><option value="mmol_l">mmol/L</option><option value="mg_dl">mg/dL</option></Select></Field><Field label={`Fasting glucose (${unit === 'mmol_l' ? 'mmol/L' : 'mg/dL'})`} htmlFor="scorecard-glucose"><TextInput id="scorecard-glucose" type="number" step="0.1" value={glucose} onChange={(e) => setGlucose(e.target.value)} /></Field><Field label="Weight (kg)" htmlFor="scorecard-weight"><TextInput id="scorecard-weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field><Field label="Waist (cm)" htmlFor="scorecard-waist"><TextInput id="scorecard-waist" type="number" step="0.1" value={waist} onChange={(e) => setWaist(e.target.value)} /></Field></div>
        <Button actionId="scorecard.record_baseline" disabled={!glucose && !weight && !waist} onClick={() => action.submit('scorecard.record_baseline', { assessment_type: 'adhoc', input_unit: unit, fasting_glucose: glucose ? Number(glucose) : undefined, weight_kg: weight ? Number(weight) : undefined, waist_cm: waist ? Number(waist) : undefined }, 'Scorecard updated.', scorecard.reload)}>Record scorecard</Button>
      </div>;
    }}</PortalState><Feedback action={action} />
  </Card>;
}

function CarePanel() {
  const reports = usePortalResource<unknown>('/v1/ai/reports/my-released');
  const letter = usePortalResource<unknown>('/v1/onboarding/future-self-letter', true, true);
  const action = useActionFeedback();
  const [letterText, setLetterText] = useState('');
  const [period, setPeriod] = useState('weekly');
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Released progress reports" description="Only reports approved and released by your clinician are available here.">
      <PortalState loading={reports.loading} error={reports.error} data={reports.data} label="released reports" retry={reports.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No released reports yet" emptyDescription="Reports stay private until your clinician reviews and releases them." renderRow={(report) => <article className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap items-center gap-2"><Badge tone="success">Released</Badge><span className="font-semibold">{textValue(report.report_period)} report</span><span className="text-xs text-ink-muted">{textValue(report.period_start)} – {textValue(report.period_end)}</span></div><p className="mt-2 text-sm text-ink-secondary">{textValue(report.final_narrative, 'Your clinician has released this report.')}</p></article>} />}</PortalState>
      <Button className="mt-3" actionId="report.export_pdf" variant="secondary" disabled={!rowsFrom(reports.data)[0]?.id} onClick={() => action.submit('report.export_pdf', { report_id: textValue(rowsFrom(reports.data)[0]?.id, '') }, 'Report export requested.')}>Export released report as PDF</Button>
      <Feedback action={action} />
    </Card>
    <Card title="Letter to your future self" description="Write a private note to be unlocked at your Day-90 milestone.">
      <PortalState loading={letter.loading} error={letter.error} data={letter.data} label="future-self letter" retry={letter.reload}>{(data) => {
        const currentLetter = isRecord(data) ? data : {};
        const hasSavedLetter = Boolean(currentLetter.id);
        const unlocked = currentLetter.is_unlocked === true;
        return <div className="space-y-3">{hasSavedLetter && !unlocked ? <Alert tone="info" title="Your letter is locked until Day 90">The letter has been safely saved. Its contents remain hidden until your milestone.</Alert> : unlocked ? <Alert tone="success" title="Your Day-90 letter is unlocked">{textValue(currentLetter.letter_text, 'Your letter is ready.')}</Alert> : <><Field label="Letter" htmlFor="future-letter"><TextArea id="future-letter" rows={6} value={letterText} onChange={(e) => setLetterText(e.target.value)} placeholder="Write a note for the person you will be in 90 days." /></Field><Button actionId="letter.lock_future_self" disabled={letterText.trim().length < 10} onClick={() => action.submit('letter.lock_future_self', { letter_text: letterText.trim() }, 'Your Day-90 letter is locked.', letter.reload)}>Lock letter</Button></>}</div>;
      }}</PortalState>
      <div className="mt-4 border-t border-border pt-4">
        <h3 className="font-semibold">Report schedule</h3>
        <div className="mt-2 flex gap-2"><Select aria-label="Report period" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></Select><Badge tone="neutral">Clinician release required</Badge></div>
      </div>
      <Feedback action={action} />
    </Card>
  </div>;
}

function PrivacyPanel({ fertilityEnabled }: { fertilityEnabled: boolean }) {
  const logs = usePortalResource<unknown>('/v1/journal/fertility-logs', fertilityEnabled);
  const action = useActionFeedback();
  const [cycleDay, setCycleDay] = useState('');
  const [flow, setFlow] = useState('none');
  const [bbt, setBbt] = useState('');
  return <div className="grid gap-5 lg:grid-cols-2">
    <Card title="Kenya DPA data rights" description="Request a copy of your data or ask for account deletion.">
      <p className="mb-4 text-sm text-ink-secondary">Export requests create a secure archive request. Deletion is a verified workflow and preserves anonymized legal audit integrity.</p>
      <div className="flex flex-wrap gap-3"><Button actionId="privacy.export_my_data" loading={action.busy === 'privacy.export_my_data'} onClick={() => action.submit('privacy.export_my_data', {}, 'Your data export request was queued.')}>Request data export</Button><Button actionId="privacy.request_account_deletion" variant="danger" loading={action.busy === 'privacy.request_account_deletion'} onClick={() => { if (globalThis.confirm('Request account deletion? This starts a verified deletion workflow.')) void action.submit('privacy.request_account_deletion', { immediate_anonymize: false }, 'Your deletion request was submitted.'); }}>Request account deletion</Button></div>
      <Feedback action={action} />
    </Card>
    <Card title="Optional fertility & cycle tracking" description={fertilityEnabled ? 'This optional module is enabled for your care plan.' : 'This feature is optional and is not enabled in your current profile.'}>
      {fertilityEnabled ? <><div className="grid gap-3 sm:grid-cols-2"><Field label="Cycle day" htmlFor="cycle-day"><TextInput id="cycle-day" type="number" min="1" max="180" value={cycleDay} onChange={(e) => setCycleDay(e.target.value)} /></Field><Field label="Menstrual flow" htmlFor="cycle-flow"><Select id="cycle-flow" value={flow} onChange={(e) => setFlow(e.target.value)}>{['none', 'spotting', 'light', 'medium', 'heavy'].map((item) => <option key={item}>{item}</option>)}</Select></Field><Field label="Basal body temperature °C" htmlFor="cycle-bbt"><TextInput id="cycle-bbt" type="number" step="0.01" min="34" max="41" value={bbt} onChange={(e) => setBbt(e.target.value)} /></Field></div><Button className="mt-3" actionId="fertility.log_cycle" disabled={!cycleDay} onClick={() => action.submit('fertility.log_cycle', { log_date: todayIso(), cycle_day: Number(cycleDay), menstrual_flow: flow, basal_body_temp_c: bbt ? Number(bbt) : null, pcos_symptoms: [] }, 'Cycle entry saved.', logs.reload)}>Save cycle entry</Button><PortalState loading={logs.loading} error={logs.error} data={logs.data} label="fertility logs" retry={logs.reload}>{(data) => <p className="mt-3 text-sm text-ink-secondary">{rowsFrom(data).length} cycle entry/entries.</p>}</PortalState></> : <EmptyState title="Not enabled" description="You can ask your clinician about enabling optional fertility tracking." />}
      <Feedback action={action} />
    </Card>
  </div>;
}
