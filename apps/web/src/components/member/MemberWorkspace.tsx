'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
} from '@afyattude/clinical-math';
import { Activity, HeartPulse } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AppShell, type NavItem } from '@/components/AppShell';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Select,
  StatTile,
  TextArea,
  TextInput,
} from '@/components/ui';
import { PortalState, RecordList, TrendChart } from '@/components/PortalStates';
import { bffAuth, extractErrorMessage, homeRouteFor } from '@/lib/api';
import {
  errorMessage,
  isRecord,
  PortalRecord,
  readPortalData,
  rowsFrom,
  runPortalAction,
  textValue,
  todayIso,
} from '@/lib/portal';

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
    readPortalData<T>(path)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (treatNotFoundAsEmpty && isRecord(cause) && cause.status === 404) {
          setData(null as T);
          return;
        }
        setError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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
  { id: 'home', label: 'Home' },
  { id: 'journal', label: 'Daily Journal' },
  { id: 'meals', label: 'Meals' },
  { id: 'goals', label: 'Goals & Check-ins' },
  { id: 'progress', label: 'Progress' },
  { id: 'reports', label: 'Reports' },
  { id: 'triage', label: 'Ask / Triage' },
  { id: 'messages', label: 'Messages' },
  { id: 'settings', label: 'Profile & Settings' },
] as const;

type MemberTab = (typeof TABS)[number]['id'];

const MEMBER_NAV: NavItem[] = [
  { href: '/member', label: 'Home', icon: 'home' },
  { href: '/member#journal', label: 'Daily Journal', icon: 'journal' },
  { href: '/member#meals', label: 'Meals', icon: 'meals' },
  { href: '/member#goals', label: 'Goals & Check-ins', icon: 'goals' },
  { href: '/member#progress', label: 'Progress', icon: 'progress' },
  { href: '/member#reports', label: 'Reports', icon: 'reports' },
  { href: '/member#triage', label: 'Ask / Triage', icon: 'triage' },
  { href: '/member#messages', label: 'Messages', icon: 'messages' },
  { href: '/member#settings', label: 'Profile & Settings', icon: 'settings' },
];

const MEMBER_ENROLLMENT_NAV: NavItem[] = [
  { href: '/member', label: 'Enrollment status', icon: 'member' },
];

export default function MemberWorkspace() {
  const router = useRouter();
  const [session, setSession] = useState<Awaited<ReturnType<typeof bffAuth.me>>>();
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<MemberTab>('home');

  useEffect(() => {
    bffAuth.me().then(setSession).catch((cause: unknown) => setAuthError(extractErrorMessage(cause)));
  }, []);

  useEffect(() => {
    if (session && session.user.role !== 'member') {
      router.replace(homeRouteFor(session));
    }
  }, [router, session]);

  useEffect(() => {
    const syncTabToHash = () => {
      const hash = window.location.hash.slice(1);
      setTab(TABS.some((item) => item.id === hash) ? (hash as MemberTab) : 'home');
    };
    syncTabToHash();
    window.addEventListener('hashchange', syncTabToHash);
    return () => window.removeEventListener('hashchange', syncTabToHash);
  }, []);

  if (!session && !authError) {
    return (
      <main className="min-h-screen bg-surface p-8 text-center text-ink-secondary" role="status">
        Loading your member workspace…
      </main>
    );
  }
  if (authError || !session) {
    return (
      <main className="min-h-screen bg-surface p-6">
        <Alert tone="danger" title="Could not load member workspace">
          {authError ?? 'Sign in to continue.'}
        </Alert>
      </main>
    );
  }

  const { user, enrollment_status: enrollmentStatus } = session;
  if (user.role !== 'member') {
    return (
      <main className="min-h-screen bg-surface p-8 text-center text-ink-secondary" role="status">
        Redirecting you to your {user.role} workspace…
      </main>
    );
  }

  if (enrollmentStatus !== 'approved_active') {
    return (
      <AppShell
        title="Member enrollment"
        subtitle="Your care starts after clinician review."
        userName={user.full_name}
        userRole={user.role}
        navItems={MEMBER_ENROLLMENT_NAV}
      >
        <section className="mx-auto max-w-2xl space-y-4" aria-labelledby="approval-heading">
          <Alert tone="warning" title="Approval pending" role="status">
            Your enrollment is awaiting clinician approval. Daily logging and clinical features remain unavailable until approval.
          </Alert>
          <Card title="Enrollment status" description="A clinician will review your baseline and selected care track.">
            <p id="approval-heading" className="font-semibold text-ink-primary">
              Pending clinician approval
            </p>
            <p className="mt-2 text-sm text-ink-secondary">
              You can return here to check your status. No AI-generated drafts are available in the member workspace.
            </p>
          </Card>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Member portal"
      subtitle="Small daily actions, grounded in your care plan."
      userName={user.full_name}
      userRole={user.role}
      enrollmentStatus={enrollmentStatus}
      navItems={MEMBER_NAV}
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-sm text-ink-secondary">
          <HeartPulse className="h-4 w-4" aria-hidden /> Your clinician-approved wellness plan
        </div>
        {tab === 'home' ? <HomePanel /> : null}
        {tab === 'journal' ? <DailyJournalPanel /> : null}
        {tab === 'meals' ? <MealsPanel /> : null}
        {tab === 'goals' ? <GoalsCheckinsPanel /> : null}
        {tab === 'progress' ? <ProgressPanel /> : null}
        {tab === 'reports' ? <ReportsPanel /> : null}
        {tab === 'triage' ? <AskTriagePanel /> : null}
        {tab === 'messages' ? <MessagesPanel userName={user.full_name} /> : null}
        {tab === 'settings' ? <ProfileSettingsPanel user={user} profile={session.profile} /> : null}
      </div>
    </AppShell>
  );
}

function Feedback({ action }: { action: ReturnType<typeof useActionFeedback> }) {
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

/* ------------------------------------------------------------------ 1. Home */
function HomePanel() {
  const fasting = usePortalResource<unknown>('/v1/journal/fasting/active');
  const plans = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules/today');
  const scorecard = usePortalResource<unknown>('/v1/onboarding/scorecard', true, true);
  const triage = usePortalResource<unknown>('/v1/ai/triage/my-requests');
  const logs = usePortalResource<unknown>('/v1/journal/daily-logs');
  const action = useActionFeedback();
  const [protocol, setProtocol] = useState('16:8');

  const urgent = rowsFrom(triage.data).some(
    (item) => item.is_urgent_red_flag === true && item.clinician_status === 'pending_clinician_review',
  );
  const currentScorecard = isRecord(scorecard.data) ? scorecard.data : {};
  const todayLogged = rowsFrom(logs.data).some((row) => textValue(row.log_date, '').startsWith(todayIso()));
  const plannedMeals = rowsFrom(plans.data);

  return (
    <div className="space-y-5">
      {urgent ? (
        <Alert tone="danger" title="Urgent warning signs detected — seek immediate emergency medical attention" role="alert">
          Your care team has also been notified. Do not wait for an in-app response.
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Today's check-in" value={todayLogged ? 'Completed' : 'Pending'} tone={todayLogged ? 'success' : 'warning'} />
        <StatTile label="Planned meals today" value={plannedMeals.length} tone="primary" />
        <StatTile
          label="Risk status"
          value={textValue(currentScorecard.risk_band, 'Baseline pending').replaceAll('_', ' ')}
          tone={currentScorecard.risk_band === 'highest' ? 'danger' : currentScorecard.risk_band === 'moderate' ? 'warning' : 'success'}
        />
        <StatTile label="Scorecard score" value={textValue(currentScorecard.score, '—')} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Fasting timer" description="Track your current fasting window. Follow the protocol agreed with your clinician.">
          <PortalState loading={fasting.loading} error={fasting.error} data={fasting.data} label="fasting status" retry={fasting.reload}>
            {(data) => {
              const activeSession = isRecord(data) && isRecord(data.session) ? data.session : isRecord(data) ? data : {};
              const active = Boolean(activeSession.id || activeSession.started_at || activeSession.active);
              return (
                <div className="space-y-3">
                  {active ? (
                    <FastingTimer startedAt={textValue(activeSession.started_at, '')} targetHours={Number(activeSession.target_hours ?? 0)} />
                  ) : (
                    <p className="text-sm text-ink-secondary">No active fast. Start when it fits your approved plan.</p>
                  )}
                  {active ? (
                    <Button
                      actionId="fasting.stop"
                      loading={action.busy === 'fasting.stop'}
                      onClick={() => action.submit('fasting.stop', {}, 'Fasting window ended.', fasting.reload)}
                    >
                      End fast
                    </Button>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Select aria-label="Fasting protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)}>
                        <option>14:10</option>
                        <option>16:8</option>
                        <option>18:6</option>
                      </Select>
                      <Button
                        actionId="fasting.start"
                        loading={action.busy === 'fasting.start'}
                        onClick={() =>
                          action.submit(
                            'fasting.start',
                            { protocol, target_hours: Number(protocol.split(':')[0]) },
                            'Fasting window started.',
                            fasting.reload,
                          )
                        }
                      >
                        Start fast
                      </Button>
                    </div>
                  )}
                </div>
              );
            }}
          </PortalState>
        </Card>

        <Card title="Today's tasks" description="Your core daily actions and planned meals for today.">
          <div className="space-y-3">
            <div className="rounded-md border border-border bg-surface p-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-ink-primary">Daily Journal Check-in</p>
                <p className="text-xs text-ink-secondary">Log fasting, glucose, movement, hydration, sleep, mood and symptoms.</p>
              </div>
              <Badge tone={todayLogged ? 'success' : 'warning'}>{todayLogged ? 'Done' : 'Due today'}</Badge>
            </div>
            <PortalState loading={plans.loading} error={plans.error} data={plans.data} label="planned meals" retry={plans.reload}>
              {(data) => (
                <RecordList
                  rows={rowsFrom(data)}
                  emptyTitle="No planned meals today"
                  emptyDescription="Your weekly meal plan slots will appear here."
                  renderRow={(meal) => <PlannedMeal key={textValue(meal.id)} meal={meal} refresh={plans.reload} />}
                />
              )}
            </PortalState>
          </div>
        </Card>
      </div>

      <Card title="Risk status summary" description="Latest clinician-reviewed 7-marker metabolic risk status.">
        <PortalState loading={scorecard.loading} error={scorecard.error} data={scorecard.data} label="risk status" retry={scorecard.reload}>
          {(data) => {
            const current = isRecord(data) ? data : {};
            return (
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={current.risk_band === 'highest' ? 'danger' : current.risk_band === 'moderate' ? 'warning' : 'success'}>
                  {textValue(current.risk_band, 'No scorecard yet')}
                </Badge>
                <span className="text-sm text-ink-secondary">Score: {textValue(current.score)}</span>
                <span className="text-sm text-ink-secondary">Assessment: {textValue(current.assessment_type)}</span>
              </div>
            );
          }}
        </PortalState>
      </Card>
      <Feedback action={action} />
    </div>
  );
}

/* --------------------------------------------------------- 2. Daily Journal */
function DailyJournalPanel() {
  const fasting = usePortalResource<unknown>('/v1/journal/fasting/active');
  const logs = usePortalResource<unknown>('/v1/journal/daily-logs');
  const action = useActionFeedback();
  const [protocol, setProtocol] = useState('16:8');
  const [energy, setEnergy] = useState('');
  const [stress, setStress] = useState('');
  const [sleep, setSleep] = useState('');
  const [hydration, setHydration] = useState('');
  const [movement, setMovement] = useState('');
  const [dailyWeight, setDailyWeight] = useState('');
  const [dailyWaist, setDailyWaist] = useState('');
  const [dailyGlucose, setDailyGlucose] = useState('');
  const [steps, setSteps] = useState('');
  const [mood, setMood] = useState('');
  const [symptoms, setSymptoms] = useState('');

  return (
    <div className="space-y-5">
      <Card title="Fasting log" description="Start or end your fasting window.">
        <PortalState loading={fasting.loading} error={fasting.error} data={fasting.data} label="fasting status" retry={fasting.reload}>
          {(data) => {
            const activeSession = isRecord(data) && isRecord(data.session) ? data.session : isRecord(data) ? data : {};
            const active = Boolean(activeSession.id || activeSession.started_at || activeSession.active);
            return (
              <div className="space-y-3">
                {active ? (
                  <FastingTimer startedAt={textValue(activeSession.started_at, '')} targetHours={Number(activeSession.target_hours ?? 0)} />
                ) : (
                  <p className="text-sm text-ink-secondary">No active fast right now.</p>
                )}
                {active ? (
                  <Button
                    actionId="fasting.stop"
                    loading={action.busy === 'fasting.stop'}
                    onClick={() => action.submit('fasting.stop', {}, 'Fasting window ended.', fasting.reload)}
                  >
                    End fast
                  </Button>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Select aria-label="Fasting protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)}>
                      <option>14:10</option>
                      <option>16:8</option>
                      <option>18:6</option>
                    </Select>
                    <Button
                      actionId="fasting.start"
                      loading={action.busy === 'fasting.start'}
                      onClick={() =>
                        action.submit(
                          'fasting.start',
                          { protocol, target_hours: Number(protocol.split(':')[0]) },
                          'Fasting window started.',
                          fasting.reload,
                        )
                      }
                    >
                      Start fast
                    </Button>
                  </div>
                )}
              </div>
            );
          }}
        </PortalState>
      </Card>

      <Card title="Daily Journal" description="Log fasting blood sugar, movement, hydration, sleep, mood and symptoms.">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void action.submit(
              'journal.log_daily',
              {
                log_date: todayIso(),
                fasting_glucose_mmol: dailyGlucose ? Number(dailyGlucose) : null,
                movement_minutes: movement ? Number(movement) : 0,
                steps_count: steps ? Number(steps) : 0,
                hydration_cups: hydration ? Number(hydration) : 0,
                sleep_hours: sleep ? Number(sleep) : null,
                energy_level: energy ? Number(energy) : null,
                stress_level: stress ? Number(stress) : null,
                weight_kg: dailyWeight ? Number(dailyWeight) : null,
                waist_cm: dailyWaist ? Number(dailyWaist) : null,
                mood_notes: mood.trim() || null,
                symptoms_noticed: symptoms
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
              },
              'Daily journal entry saved.',
              logs.reload,
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Blood sugar (mmol/L)" htmlFor="daily-glucose">
              <TextInput id="daily-glucose" type="number" min="0" step="0.1" value={dailyGlucose} onChange={(e) => setDailyGlucose(e.target.value)} />
            </Field>
            <Field label="Movement (minutes)" htmlFor="daily-movement">
              <TextInput id="daily-movement" type="number" min="0" value={movement} onChange={(e) => setMovement(e.target.value)} />
            </Field>
            <Field label="Steps" htmlFor="daily-steps">
              <TextInput id="daily-steps" type="number" min="0" value={steps} onChange={(e) => setSteps(e.target.value)} />
            </Field>
            <Field label="Hydration (cups)" htmlFor="daily-hydration">
              <TextInput id="daily-hydration" type="number" min="0" value={hydration} onChange={(e) => setHydration(e.target.value)} />
            </Field>
            <Field label="Sleep (hours)" htmlFor="daily-sleep">
              <TextInput id="daily-sleep" type="number" min="0" max="24" step="0.25" value={sleep} onChange={(e) => setSleep(e.target.value)} />
            </Field>
            <Field label="Energy / Mood (1–10)" htmlFor="daily-energy">
              <TextInput id="daily-energy" type="number" min="1" max="10" value={energy} onChange={(e) => setEnergy(e.target.value)} />
            </Field>
            <Field label="Stress (0–10)" htmlFor="daily-stress">
              <TextInput id="daily-stress" type="number" min="0" max="10" value={stress} onChange={(e) => setStress(e.target.value)} />
            </Field>
            <Field label="Weight (kg)" htmlFor="daily-weight">
              <TextInput id="daily-weight" type="number" min="1" step="0.1" value={dailyWeight} onChange={(e) => setDailyWeight(e.target.value)} />
            </Field>
            <Field label="Waist (cm)" htmlFor="daily-waist">
              <TextInput id="daily-waist" type="number" min="1" step="0.1" value={dailyWaist} onChange={(e) => setDailyWaist(e.target.value)} />
            </Field>
          </div>
          <Field label="Mood & reflections" htmlFor="daily-mood">
            <TextInput id="daily-mood" value={mood} onChange={(e) => setMood(e.target.value)} placeholder="Calm, focused, tired..." />
          </Field>
          <Field label="Symptoms noticed (comma separated)" htmlFor="daily-symptoms">
            <TextInput id="daily-symptoms" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="e.g. headache, dizziness" />
          </Field>
          <Button actionId="journal.log_daily" type="submit" loading={action.busy === 'journal.log_daily'}>
            Save journal entry
          </Button>
        </form>
        <div className="mt-4">
          <PortalState loading={logs.loading} error={logs.error} data={logs.data} label="daily journal logs" retry={logs.reload}>
            {(data) => (
              <RecordList
                rows={rowsFrom(data)}
                emptyTitle="No daily logs yet"
                emptyDescription="Your recent daily journal entries will appear here."
                renderRow={(entry) => (
                  <div className="rounded-md border border-border bg-surface p-3 text-xs text-ink-secondary">
                    <span className="font-semibold text-ink-primary">{textValue(entry.log_date)}</span> · Glucose{' '}
                    {textValue(entry.fasting_glucose_mmol)} · Sleep {textValue(entry.sleep_hours)}h · Hydration{' '}
                    {textValue(entry.hydration_cups)} cups · Steps {textValue(entry.steps_count)}
                  </div>
                )}
              />
            )}
          </PortalState>
        </div>
        <Feedback action={action} />
      </Card>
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
  return (
    <div className="text-sm text-ink-secondary">
      <p>Started {new Date(started).toLocaleString('en-KE')}</p>
      <p className="mt-1 font-semibold text-ink-primary" role="timer">
        Elapsed {formatDuration(elapsedMinutes)} · {formatDuration(remainingMinutes)} remaining
      </p>
    </div>
  );
}

function PlannedMeal({ meal, refresh }: { meal: PortalRecord; refresh: () => void }) {
  const action = useActionFeedback();
  const slotId = textValue(meal.weekly_slot_id ?? meal.slot_id ?? meal.id, '');
  const logDate = textValue(meal.log_date, todayIso());
  return (
    <article className="rounded-md border border-border bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-ink-primary">
            {textValue(meal.planned_title ?? meal.meal_name ?? meal.name ?? meal.title, 'Planned meal')}
          </p>
          <p className="text-xs text-ink-secondary">
            {textValue(meal.meal_slot ?? meal.slot)} · {textValue(meal.status, 'unconfirmed')} · {textValue(meal.portion_multiplier, '1')} serving(s)
          </p>
        </div>
        <Button
          actionId="meal_log.confirm_planned"
          size="sm"
          loading={action.busy === 'meal_log.confirm_planned'}
          onClick={() =>
            action.submit(
              'meal_log.confirm_planned',
              { weekly_slot_id: slotId, log_date: logDate, portion_multiplier: Number(meal.portion_multiplier ?? 1) },
              'Planned meal confirmed.',
              refresh,
            )
          }
        >
          Confirm
        </Button>
      </div>
      <Feedback action={action} />
    </article>
  );
}

/* ----------------------------------------------------------------- 3. Meals */
function MealsPanel() {
  const weeklyPlan = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules');
  const savedMeals = usePortalResource<unknown>('/v1/nutrition/saved-meals');
  const me = usePortalResource<unknown>('/v1/auth/me');
  const action = useActionFeedback();
  const [query, setQuery] = useState('');
  const [foodResults, setFoodResults] = useState<PortalRecord[]>([]);
  const [foodError, setFoodError] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [typedMeal, setTypedMeal] = useState('');
  const [typedPreview, setTypedPreview] = useState(false);
  const [mealItems, setMealItems] = useState<PortalRecord[]>([]);
  const [mealName, setMealName] = useState('');
  const [foodId, setFoodId] = useState('');
  const [grams, setGrams] = useState('100');
  const [recipeTitle, setRecipeTitle] = useState('');

  const profile = isRecord(me.data) && isRecord(me.data.profile) ? me.data.profile : {};
  const activeTrack = textValue(profile.selected_track_code, 'moderate');

  async function searchFood(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setFoodError(null);
    try {
      const result = await runPortalAction<unknown>('food.search', { q: query.trim(), source: 'all', limit: 20 });
      setFoodResults(rowsFrom(result));
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  async function lookupBarcode() {
    setFoodError(null);
    try {
      const result = await runPortalAction<unknown>('food.lookup_barcode', { barcode: barcode.trim() });
      setFoodResults(rowsFrom(result));
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  async function parseMealText() {
    setFoodError(null);
    try {
      await runPortalAction('snap_verify.parse_text', { text: typedMeal.trim(), language: 'auto' });
      setTypedPreview(true);
      setMealName(typedMeal.trim());
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  return (
    <div className="space-y-5">
      <Card title="Meal track" description="Your clinician-assigned Afyattude nutrition track.">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="primary">{activeTrack.toUpperCase()} TRACK</Badge>
          <span className="text-sm text-ink-secondary">
            Tracks govern daily net-carb targets and food-group priorities (Liberal, Moderate, Strict).
          </span>
        </div>
      </Card>

      <Card title="Typed meal logging & food search" description="Type a meal in English or Kiswahili, scan a barcode, or search Kenyan food records.">
        <form className="flex gap-2" onSubmit={searchFood}>
          <Field label="Search foods" htmlFor="food-search">
            <TextInput id="food-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. sukuma wiki" />
          </Field>
          <Button actionId="food.search" className="mt-6" type="submit">
            Search
          </Button>
        </form>
        {foodError ? <Alert tone="danger" title="Food search failed">{foodError}</Alert> : null}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Barcode lookup" htmlFor="food-barcode">
            <TextInput id="food-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Barcode number" />
          </Field>
          <Button actionId="food.lookup_barcode" size="sm" variant="secondary" disabled={!barcode.trim()} onClick={lookupBarcode}>
            Look up barcode
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Typed meal (English or Kiswahili)" htmlFor="typed-meal">
            <TextInput id="typed-meal" value={typedMeal} onChange={(e) => setTypedMeal(e.target.value)} placeholder="e.g. mayai mawili na sukuma" />
          </Field>
          <Button actionId="snap_verify.parse_text" size="sm" variant="secondary" disabled={!typedMeal.trim()} onClick={parseMealText}>
            Parse text
          </Button>
        </div>
        {typedPreview ? (
          <div className="mt-2 rounded-md border border-info-border bg-info-surface p-3 text-xs text-ink-primary">
            Review the text parse against real food records before saving. Nutrition values come from the food database.
          </div>
        ) : null}
        {!foodResults.length ? (
          <EmptyState title="Search the food database" description="KFCT, USDA, Open Food Facts and approved custom foods are available." />
        ) : (
          <div className="mt-3 space-y-2">
            {foodResults.map((food, index) => (
              <button
                key={textValue(food.id, String(index))}
                type="button"
                className="w-full rounded-md border border-border bg-surface p-3 text-left hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => {
                  const selectedId = textValue(food.id, '');
                  setFoodId(selectedId);
                  if (!mealName) setMealName(textValue(food.name, ''));
                  setMealItems((existing) => [...existing, { food_id: selectedId, grams: Number(grams) || 100 }]);
                }}
              >
                <span className="font-semibold text-ink-primary">{textValue(food.name)}</span>
                <span className="ml-2 text-xs text-ink-secondary">
                  {textValue(food.source)} · {textValue(food.carbs_g_per_100g)}g carbs/100g
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="font-semibold text-ink-primary">Log a meal</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Meal title" htmlFor="manual-meal-title">
              <TextInput id="manual-meal-title" value={mealName} onChange={(e) => setMealName(e.target.value)} />
            </Field>
            <Field label="Food record ID" htmlFor="manual-food-id">
              <TextInput id="manual-food-id" value={foodId} onChange={(e) => setFoodId(e.target.value)} />
            </Field>
            <Field label="Amount (grams)" htmlFor="manual-grams">
              <TextInput id="manual-grams" type="number" min="1" value={grams} onChange={(e) => setGrams(e.target.value)} />
            </Field>
          </div>
          <p className="my-2 text-xs text-ink-secondary">
            {mealItems.length} food item(s) selected. Select another result to build a multi-item meal.
          </p>
          <Button
            className="mt-3"
            actionId="meal_log.create_manual"
            disabled={!foodId || !mealName.trim()}
            loading={action.busy === 'meal_log.create_manual'}
            onClick={() =>
              action.submit(
                'meal_log.create_manual',
                {
                  log_date: todayIso(),
                  meal_slot: 'breakfast',
                  logging_method: typedPreview ? 'typed_text' : 'manual',
                  title: mealName.trim(),
                  items: mealItems.length ? mealItems : [{ food_id: foodId, grams: Number(grams) }],
                },
                'Meal logged.',
              )
            }
          >
            Log meal
          </Button>
        </div>
        <Feedback action={action} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Weekly meal plan" description="Your set-once weekly schedule for 1-tap daily confirmation.">
          <PortalState loading={weeklyPlan.loading} error={weeklyPlan.error} data={weeklyPlan.data} label="weekly meal plan" retry={weeklyPlan.reload}>
            {(data) => (
              <RecordList
                rows={rowsFrom(data)}
                emptyTitle="No weekly meal slots configured"
                emptyDescription="Add saved recipes or ask your clinician to apply a template."
                renderRow={(slot) => (
                  <div className="rounded-md border border-border bg-surface p-3">
                    <p className="font-semibold text-ink-primary">{textValue(slot.planned_title ?? slot.title ?? slot.meal_slot)}</p>
                    <p className="text-xs text-ink-secondary">
                      Day {textValue(slot.day_of_week)} · {textValue(slot.meal_slot)}
                    </p>
                  </div>
                )}
              />
            )}
          </PortalState>
        </Card>

        <Card title="Saved recipes" description="Reusable meals with database-verified macros.">
          <div className="mb-3 flex gap-2">
            <Field label="New recipe title" htmlFor="saved-recipe-title">
              <TextInput id="saved-recipe-title" value={recipeTitle} onChange={(e) => setRecipeTitle(e.target.value)} placeholder="e.g. Sukuma & Grilled Tilapia" />
            </Field>
            <Button
              className="mt-6"
              size="sm"
              actionId="saved_meal.create"
              disabled={!recipeTitle.trim() || !foodId}
              onClick={() =>
                action.submit(
                  'saved_meal.create',
                  { name: recipeTitle.trim(), items: mealItems.length ? mealItems : [{ food_id: foodId, grams: Number(grams) || 100 }] },
                  'Recipe saved.',
                  savedMeals.reload,
                )
              }
            >
              Save recipe
            </Button>
          </div>
          <PortalState loading={savedMeals.loading} error={savedMeals.error} data={savedMeals.data} label="saved recipes" retry={savedMeals.reload}>
            {(data) => (
              <RecordList
                rows={rowsFrom(data)}
                emptyTitle="No saved recipes yet"
                emptyDescription="Select a food above and save it as a reusable recipe."
                renderRow={(recipe) => (
                  <div className="rounded-md border border-border bg-surface p-3">
                    <p className="font-semibold text-ink-primary">{textValue(recipe.name)}</p>
                    <p className="text-xs text-ink-secondary">{textValue(recipe.total_net_carbs_g)}g net carbs · {textValue(recipe.total_kcal)} kcal</p>
                  </div>
                )}
              />
            )}
          </PortalState>
        </Card>
      </div>
    </div>
  );
}

/* ----------------------------------------------------- 4. Goals & Check-ins */
function GoalsCheckinsPanel() {
  const [week, setWeek] = useState(1);
  const prefill = usePortalResource<unknown>(`/v1/journal/weekly-checkins/prefill?week_number=${week}`);
  const themes = usePortalResource<unknown>('/v1/journal/weekly-themes');
  const action = useActionFeedback();
  const pre = isRecord(prefill.data) ? prefill.data : {};
  const themeRows = rowsFrom(themes.data);
  const [smartSpecific, setSmartSpecific] = useState('');
  const [smartMeasurable, setSmartMeasurable] = useState('');
  const [smartTimebound, setSmartTimebound] = useState('This week (7 days)');
  const [savedGoals, setSavedGoals] = useState<Array<{ id: string; goal: string; measure: string; due: string }>>([]);
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [adjustments, setAdjustments] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const theme = themeRows.find((row) => Number(row.week_number) === week);

  return (
    <div className="space-y-5">
      <Card title="Weekly SMART goals" description="Set Specific, Measurable, Achievable, Relevant, Time-bound targets for this week.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Specific goal" htmlFor="smart-specific">
            <TextInput id="smart-specific" value={smartSpecific} onChange={(e) => setSmartSpecific(e.target.value)} placeholder="e.g. Walk 30 min after dinner" />
          </Field>
          <Field label="Measurable target" htmlFor="smart-measurable">
            <TextInput id="smart-measurable" value={smartMeasurable} onChange={(e) => setSmartMeasurable(e.target.value)} placeholder="e.g. 5 days/week" />
          </Field>
          <Field label="Timeframe" htmlFor="smart-timebound">
            <TextInput id="smart-timebound" value={smartTimebound} onChange={(e) => setSmartTimebound(e.target.value)} />
          </Field>
        </div>
        <Button
          className="mt-3"
          size="sm"
          disabled={!smartSpecific.trim()}
          onClick={() => {
            setSavedGoals((prev) => [
              ...prev,
              { id: String(Date.now()), goal: smartSpecific.trim(), measure: smartMeasurable.trim() || 'Daily', due: smartTimebound.trim() },
            ]);
            setSmartSpecific('');
            setSmartMeasurable('');
          }}
        >
          Add SMART goal
        </Button>
        {savedGoals.length ? (
          <div className="mt-3 space-y-2">
            {savedGoals.map((g) => (
              <div key={g.id} className="rounded-md border border-border bg-surface p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">{g.goal}</p>
                  <p className="text-xs text-ink-secondary">{g.measure} · {g.due}</p>
                </div>
                <Badge tone="primary">Active</Badge>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {['weight_kg', 'waist_cm', 'avg_fasting_glucose_mmol', 'avg_daily_net_carbs_g', 'avg_daily_steps'].map((key) => (
          <StatTile key={key} label={key.replaceAll('_', ' ')} value={textValue(pre[`prefilled_${key}`] ?? pre[key])} />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Weekly check-in" description="Confirm pre-filled measurements and reflect on your week.">
          <Field label="Program week" htmlFor="week-number">
            <Select
              id="week-number"
              value={String(week)}
              onChange={(e) => {
                setWeek(Number(e.target.value));
                setWeight('');
                setWaist('');
              }}
            >
              <option value="1">Week 1</option>
              {Array.from({ length: 11 }, (_, i) => (
                <option key={i + 2} value={i + 2}>
                  Week {i + 2}
                </option>
              ))}
            </Select>
          </Field>
          <PortalState loading={prefill.loading} error={prefill.error} data={prefill.data} label="weekly check-in prefill" retry={prefill.reload}>
            {(data) => (
              <form
                className="mt-3 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void action.submit(
                    'checkin.submit_weekly',
                    {
                      week_number: week,
                      week_start_date: isRecord(data) ? textValue(data.week_start_date, todayIso()) : todayIso(),
                      confirmed_weight_kg: weight ? Number(weight) : isRecord(data) ? data.prefilled_weight_kg : null,
                      confirmed_waist_cm: waist ? Number(waist) : isRecord(data) ? data.prefilled_waist_cm : null,
                      wins,
                      challenges,
                      next_week_adjustments: adjustments,
                    },
                    'Weekly check-in submitted.',
                  );
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Weight (kg)" htmlFor="weekly-weight">
                    <TextInput id="weekly-weight" type="number" step="0.1" value={weight || textValue(pre.prefilled_weight_kg, '')} onChange={(e) => setWeight(e.target.value)} />
                  </Field>
                  <Field label="Waist (cm)" htmlFor="weekly-waist">
                    <TextInput id="weekly-waist" type="number" step="0.1" value={waist || textValue(pre.prefilled_waist_cm, '')} onChange={(e) => setWaist(e.target.value)} />
                  </Field>
                </div>
                <Field label="Wins" htmlFor="weekly-wins">
                  <TextArea id="weekly-wins" value={wins} onChange={(e) => setWins(e.target.value)} />
                </Field>
                <Field label="Challenges" htmlFor="weekly-challenges">
                  <TextArea id="weekly-challenges" value={challenges} onChange={(e) => setChallenges(e.target.value)} />
                </Field>
                <Field label="Next-week adjustments" htmlFor="weekly-adjustments">
                  <TextArea id="weekly-adjustments" value={adjustments} onChange={(e) => setAdjustments(e.target.value)} />
                </Field>
                <Button actionId="checkin.submit_weekly" type="submit" loading={action.busy === 'checkin.submit_weekly'}>
                  Submit weekly check-in
                </Button>
              </form>
            )}
          </PortalState>
          <Feedback action={action} />
        </Card>

        <Card title="12-week learning themes" description="Weekly curriculum and milestone themes.">
          <PortalState loading={themes.loading} error={themes.error} data={themes.data} label="weekly themes" retry={themes.reload}>
            {() => (
              <>
                <RecordList
                  rows={themeRows}
                  emptyTitle="Themes are not available yet"
                  emptyDescription="Your curriculum will appear here when it is published."
                  renderRow={(row) => (
                    <div className="rounded-md border border-border bg-surface p-3">
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={Number(row.week_number) === week ? 'primary' : 'neutral'}>Week {textValue(row.week_number)}</Badge>
                        <span className="font-semibold">{textValue(row.title)}</span>
                      </div>
                      <p className="mt-1 text-sm text-ink-secondary">{textValue(row.summary)}</p>
                      {Number(row.week_number) === week ? <p className="mt-2 text-sm text-ink-primary">{textValue(row.reflection_prompt)}</p> : null}
                    </div>
                  )}
                />
                {theme ? <p className="mt-3 text-sm text-ink-secondary">Affirmation: {textValue(theme.daily_affirmation)}</p> : null}
              </>
            )}
          </PortalState>
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- 5. Progress */
function ProgressPanel() {
  const charts = usePortalResource<unknown>('/v1/journal/progress-charts?days=90');
  const chartRows = rowsFrom(charts.data);

  return (
    <div className="space-y-5">
      <ScorecardPanel />
      <CalculatorsPanel />
      <Card title="Progress charts" description="Longitudinal trends for glucose, WHtR, BMI, HOMA-IR and daily net carbohydrates.">
        <PortalState loading={charts.loading} error={charts.error} data={charts.data} label="progress charts" retry={charts.reload}>
          {() =>
            chartRows.length ? (
              <>
                <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ['fasting_glucose_mmol', 'Fasting glucose (mmol/L)'],
                    ['whtr', 'WHtR'],
                    ['bmi', 'BMI'],
                    ['homa_ir', 'HOMA-IR'],
                    ['net_carbs_g', 'Daily net carbs (g)'],
                  ].map(([key, label]) => (
                    <TrendChart key={key ?? ''} rows={chartRows} valueKey={key ?? ''} label={label ?? ''} />
                  ))}
                </div>
                <DataTable
                  caption="Progress chart data"
                  columns={[
                    { key: 'date', label: 'Date' },
                    { key: 'fasting_glucose_mmol', label: 'Fasting glucose' },
                    { key: 'whtr', label: 'WHtR' },
                    { key: 'bmi', label: 'BMI' },
                    { key: 'homa_ir', label: 'HOMA-IR' },
                    { key: 'net_carbs_g', label: 'Net carbs g/day' },
                  ]}
                >
                  {chartRows.map((row, i) => (
                    <tr key={textValue(row.date, String(i))}>
                      <td className="px-4 py-2">{textValue(row.date)}</td>
                      <td className="px-4 py-2">{textValue(row.fasting_glucose_mmol)}</td>
                      <td className="px-4 py-2">{textValue(row.whtr)}</td>
                      <td className="px-4 py-2">{textValue(row.bmi)}</td>
                      <td className="px-4 py-2">{textValue(row.homa_ir)}</td>
                      <td className="px-4 py-2">{textValue(row.net_carbs_g ?? row.daily_net_carbs_g)}</td>
                    </tr>
                  ))}
                </DataTable>
              </>
            ) : (
              <EmptyState title="No chart measurements yet" description="Keep logging meals and check-ins to build your longitudinal charts." />
            )
          }
        </PortalState>
      </Card>
    </div>
  );
}

function CalculatorsPanel() {
  const [heightCm, setHeightCm] = useState('170');
  const [weightKg, setWeightKg] = useState('75');
  const [waistCm, setWaistCm] = useState('88');
  const [glucoseMmol, setGlucoseMmol] = useState('5.5');
  const [insulin, setInsulin] = useState('10');

  const results = useMemo(() => {
    const h = Number(heightCm);
    const w = Number(weightKg);
    const wa = Number(waistCm);
    const g = Number(glucoseMmol);
    const ins = Number(insulin);
    return {
      bmi: h > 0 && w > 0 ? computeBmi(w, h) : null,
      whtr: h > 0 && wa > 0 ? computeWhtr(wa, h) : null,
      homaIr: g > 0 && ins > 0 ? computeHomaIrFromMmol(g, ins) : null,
      mgDl: g > 0 ? glucoseMmolToMgDl(g) : null,
      mmolFromMgDl: g > 0 ? glucoseMgDlToMmol(glucoseMmolToMgDl(g)) : null,
    };
  }, [heightCm, weightKg, waistCm, glucoseMmol, insulin]);

  return (
    <Card title="Clinical calculators" description="Deterministic BMI, WHtR, HOMA-IR and glucose unit conversions.">
      <div className="grid gap-3 sm:grid-cols-5">
        <Field label="Height (cm)" htmlFor="calc-height">
          <TextInput id="calc-height" type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} />
        </Field>
        <Field label="Weight (kg)" htmlFor="calc-weight">
          <TextInput id="calc-weight" type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
        </Field>
        <Field label="Waist (cm)" htmlFor="calc-waist">
          <TextInput id="calc-waist" type="number" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} />
        </Field>
        <Field label="Glucose (mmol/L)" htmlFor="calc-glucose">
          <TextInput id="calc-glucose" type="number" step="0.1" value={glucoseMmol} onChange={(e) => setGlucoseMmol(e.target.value)} />
        </Field>
        <Field label="Insulin (µIU/mL)" htmlFor="calc-insulin">
          <TextInput id="calc-insulin" type="number" step="0.1" value={insulin} onChange={(e) => setInsulin(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <StatTile label="BMI" value={results.bmi ?? '—'} />
        <StatTile label="WHtR (target < 0.5)" value={results.whtr ?? '—'} />
        <StatTile label="HOMA-IR" value={results.homaIr ?? '—'} />
        <StatTile label="Glucose (mg/dL)" value={results.mgDl ?? '—'} />
      </div>
    </Card>
  );
}

function ScorecardPanel() {
  const scorecard = usePortalResource<unknown>('/v1/onboarding/scorecard', true, true);
  const action = useActionFeedback();
  const [unit, setUnit] = useState<'mmol_l' | 'mg_dl'>('mmol_l');
  const [glucose, setGlucose] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  return (
    <Card title="Risk scorecard" description="Record a clinician-reviewed milestone assessment. Glucose unit is explicit; platform calculations stay deterministic.">
      <PortalState loading={scorecard.loading} error={scorecard.error} data={scorecard.data} label="latest scorecard" retry={scorecard.reload}>
        {(data) => {
          const current = isRecord(data) ? data : {};
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <Badge tone={current.risk_band === 'highest' ? 'danger' : 'primary'}>{textValue(current.risk_band, 'No scorecard yet')}</Badge>
                <span className="text-sm text-ink-secondary">Latest assessment: {textValue(current.assessment_type)}</span>
                <span className="text-sm text-ink-secondary">Score: {textValue(current.score)}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Glucose input unit" htmlFor="scorecard-unit">
                  <Select id="scorecard-unit" value={unit} onChange={(e) => setUnit(e.target.value as 'mmol_l' | 'mg_dl')}>
                    <option value="mmol_l">mmol/L</option>
                    <option value="mg_dl">mg/dL</option>
                  </Select>
                </Field>
                <Field label={`Fasting glucose (${unit === 'mmol_l' ? 'mmol/L' : 'mg/dL'})`} htmlFor="scorecard-glucose">
                  <TextInput id="scorecard-glucose" type="number" step="0.1" value={glucose} onChange={(e) => setGlucose(e.target.value)} />
                </Field>
                <Field label="Weight (kg)" htmlFor="scorecard-weight">
                  <TextInput id="scorecard-weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
                </Field>
                <Field label="Waist (cm)" htmlFor="scorecard-waist">
                  <TextInput id="scorecard-waist" type="number" step="0.1" value={waist} onChange={(e) => setWaist(e.target.value)} />
                </Field>
              </div>
              <Button
                actionId="scorecard.record_baseline"
                disabled={!glucose && !weight && !waist}
                onClick={() =>
                  action.submit(
                    'scorecard.record_baseline',
                    {
                      assessment_type: 'adhoc',
                      input_unit: unit,
                      fasting_glucose: glucose ? Number(glucose) : undefined,
                      weight_kg: weight ? Number(weight) : undefined,
                      waist_cm: waist ? Number(waist) : undefined,
                    },
                    'Scorecard updated.',
                    scorecard.reload,
                  )
                }
              >
                Record scorecard
              </Button>
            </div>
          );
        }}
      </PortalState>
      <Feedback action={action} />
    </Card>
  );
}

/* --------------------------------------------------------------- 6. Reports */
function ReportsPanel() {
  const reports = usePortalResource<unknown>('/v1/ai/reports/my-released');
  const letter = usePortalResource<unknown>('/v1/onboarding/future-self-letter', true, true);
  const action = useActionFeedback();
  const [letterText, setLetterText] = useState('');
  const [period, setPeriod] = useState('weekly');
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Approved weekly & monthly reports" description="Only reports approved and released by your clinician appear here.">
        <PortalState loading={reports.loading} error={reports.error} data={reports.data} label="released reports" retry={reports.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No released reports yet"
              emptyDescription="Reports stay private until your clinician reviews and releases them."
              renderRow={(report) => (
                <article className="rounded-md border border-border bg-surface p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="success">Released</Badge>
                    <span className="font-semibold">{textValue(report.report_period)} report</span>
                    <span className="text-xs text-ink-muted">
                      {textValue(report.period_start)} – {textValue(report.period_end)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink-secondary">{textValue(report.final_narrative, 'Your clinician has released this report.')}</p>
                </article>
              )}
            />
          )}
        </PortalState>
        <Button
          className="mt-3"
          actionId="report.export_pdf"
          variant="secondary"
          disabled={!rowsFrom(reports.data)[0]?.id}
          onClick={() => action.submit('report.export_pdf', { report_id: textValue(rowsFrom(reports.data)[0]?.id, '') }, 'Report export requested.')}
        >
          Export released report as PDF
        </Button>
        <Feedback action={action} />
      </Card>
      <Card title="Letter to your future self" description="Write a private note to be unlocked at your Day-90 milestone.">
        <PortalState loading={letter.loading} error={letter.error} data={letter.data} label="future-self letter" retry={letter.reload}>
          {(data) => {
            const currentLetter = isRecord(data) ? data : {};
            const hasSavedLetter = Boolean(currentLetter.id);
            const unlocked = currentLetter.is_unlocked === true;
            return (
              <div className="space-y-3">
                {hasSavedLetter && !unlocked ? (
                  <Alert tone="info" title="Your letter is locked until Day 90">
                    The letter has been safely saved. Its contents remain hidden until your milestone.
                  </Alert>
                ) : unlocked ? (
                  <Alert tone="success" title="Your Day-90 letter is unlocked">
                    {textValue(currentLetter.letter_text, 'Your letter is ready.')}
                  </Alert>
                ) : (
                  <>
                    <Field label="Letter" htmlFor="future-letter">
                      <TextArea
                        id="future-letter"
                        rows={6}
                        value={letterText}
                        onChange={(e) => setLetterText(e.target.value)}
                        placeholder="Write a note for the person you will be in 90 days."
                      />
                    </Field>
                    <Button
                      actionId="letter.lock_future_self"
                      disabled={letterText.trim().length < 10}
                      onClick={() => action.submit('letter.lock_future_self', { letter_text: letterText.trim() }, 'Your Day-90 letter is locked.', letter.reload)}
                    >
                      Lock letter
                    </Button>
                  </>
                )}
              </div>
            );
          }}
        </PortalState>
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="font-semibold">Report schedule</h3>
          <div className="mt-2 flex gap-2">
            <Select aria-label="Report period" value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Select>
            <Badge tone="neutral">Clinician release required</Badge>
          </div>
        </div>
        <Feedback action={action} />
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------- 7. Ask / Triage */
function AskTriagePanel() {
  const triage = usePortalResource<unknown>('/v1/ai/triage/my-requests');
  const action = useActionFeedback();
  const [triageSymptoms, setTriageSymptoms] = useState('');

  return (
    <Card title="Ask / Triage" description="Describe symptoms and see clinician-approved responses. AI drafts are never shown to members.">
      <div className="space-y-4">
        <Field label="What are you experiencing?" htmlFor="triage-symptoms">
          <TextArea
            id="triage-symptoms"
            value={triageSymptoms}
            onChange={(e) => setTriageSymptoms(e.target.value)}
            maxLength={4000}
            placeholder="Describe symptoms or questions for your care team."
          />
        </Field>
        <Button
          actionId="triage.submit_request"
          loading={action.busy === 'triage.submit_request'}
          onClick={() => {
            void action.submit(
              'triage.submit_request',
              { symptoms_text: triageSymptoms.trim(), structured_vitals: {} },
              'Your request was sent to your care team.',
              () => {
                setTriageSymptoms('');
                triage.reload();
              },
            );
          }}
          disabled={!triageSymptoms.trim()}
        >
          Send to clinician
        </Button>
        <PortalState loading={triage.loading} error={triage.error} data={triage.data} label="triage requests" retry={triage.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No requests yet"
              emptyDescription="A clinician-reviewed response will appear here when available."
              renderRow={(item) => {
                const reviewed = item.clinician_status === 'confirmed' || item.clinician_status === 'edited_confirmed';
                return (
                  <div className="rounded-md border border-border bg-surface p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.is_urgent_red_flag === true ? 'danger' : 'neutral'}>
                        {item.is_urgent_red_flag === true ? 'Urgent' : textValue(item.clinician_status, 'Pending review')}
                      </Badge>
                      <span className="text-xs text-ink-muted">{textValue(item.created_at)}</span>
                    </div>
                    {item.symptoms_text ? <p className="mt-2 text-xs text-ink-secondary">{textValue(item.symptoms_text)}</p> : null}
                    {reviewed ? (
                      <p className="mt-2 text-sm text-ink-primary">{textValue(item.final_member_response, 'Your clinician reviewed this request.')}</p>
                    ) : (
                      <p className="mt-2 text-sm text-ink-secondary">Awaiting clinician review. No AI draft or recommendation is available here.</p>
                    )}
                  </div>
                );
              }}
            />
          )}
        </PortalState>
        <Feedback action={action} />
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------- 8. Messages */
function MessagesPanel({ userName }: { userName: string }) {
  const triage = usePortalResource<unknown>('/v1/ai/triage/my-requests');
  const action = useActionFeedback();
  const [messageText, setMessageText] = useState('');

  const clinicianMessages = rowsFrom(triage.data).filter(
    (item) => item.clinician_status === 'confirmed' || item.clinician_status === 'edited_confirmed',
  );

  return (
    <Card title="Messages" description="Chat directly with your clinician. Only clinician-approved guidance is delivered.">
      <div className="space-y-4">
        <PortalState loading={triage.loading} error={triage.error} data={triage.data} label="clinician messages" retry={triage.reload}>
          {() => (
            <RecordList
              rows={clinicianMessages}
              emptyTitle="No clinician messages yet"
              emptyDescription="Send a message below to reach your assigned clinician."
              renderRow={(msg) => (
                <div className="rounded-md border border-border bg-surface p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge tone="success">Clinician verified</Badge>
                    <span className="text-xs text-ink-muted">{textValue(msg.created_at)}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    <strong>{userName}:</strong> {textValue(msg.symptoms_text)}
                  </p>
                  <p className="text-sm text-ink-primary border-l-2 border-primary pl-3">
                    <strong>Clinician:</strong> {textValue(msg.final_member_response)}
                  </p>
                </div>
              )}
            />
          )}
        </PortalState>
        <div className="border-t border-border pt-4 space-y-3">
          <Field label="Message your clinician" htmlFor="member-message-input">
            <TextArea
              id="member-message-input"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Write a message or question for your clinician..."
            />
          </Field>
          <Button
            actionId="triage.submit_request"
            disabled={!messageText.trim()}
            loading={action.busy === 'triage.submit_request'}
            onClick={() =>
              action.submit(
                'triage.submit_request',
                { symptoms_text: messageText.trim(), structured_vitals: {} },
                'Message sent to your clinician.',
                () => {
                  setMessageText('');
                  triage.reload();
                },
              )
            }
          >
            Send message
          </Button>
          <Feedback action={action} />
        </div>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------- 9. Profile & Settings */
function ProfileSettingsPanel({
  user,
  profile,
}: {
  user: { full_name: string; email?: string; role: string; preferred_glucose_unit?: string };
  profile?: Record<string, unknown> | null;
}) {
  const action = useActionFeedback();
  const [notifyCheckin, setNotifyCheckin] = useState(true);
  const [notifyReports, setNotifyReports] = useState(true);

  return (
    <div className="space-y-5">
      <Card title="Health baseline & profile" description="Your active clinical profile and baseline track.">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile label="Member name" value={user.full_name} />
          <StatTile label="Email" value={user.email ?? '—'} />
          <StatTile label="Preferred glucose unit" value={user.preferred_glucose_unit === 'mg_dl' ? 'mg/dL' : 'mmol/L'} />
          <StatTile label="Meal track" value={textValue(profile?.selected_track_code, 'moderate')} />
        </div>
      </Card>

      <Card title="Password & notifications" description="Manage account security and reminder preferences.">
        <div className="space-y-4">
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink-primary">
              <input type="checkbox" checked={notifyCheckin} onChange={(e) => setNotifyCheckin(e.target.checked)} />
              Daily journal & fasting window reminders
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-primary">
              <input type="checkbox" checked={notifyReports} onChange={(e) => setNotifyReports(e.target.checked)} />
              Notify when clinician releases a new report or message
            </label>
          </div>
          {user.email ? (
            <Button
              actionId="auth.request_password_reset"
              variant="secondary"
              loading={action.busy === 'auth.request_password_reset'}
              onClick={() => action.submit('auth.request_password_reset', { email: user.email }, 'Password reset instructions sent to your email.')}
            >
              Send password reset email
            </Button>
          ) : null}
        </div>
      </Card>

      <Card title="Kenya DPA data export & account deletion" description="Request a copy of your data or ask for account deletion.">
        <p className="mb-4 text-sm text-ink-secondary">
          Export requests create a secure archive request. Deletion is a verified workflow and preserves anonymized legal audit integrity.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            actionId="privacy.export_my_data"
            loading={action.busy === 'privacy.export_my_data'}
            onClick={() => action.submit('privacy.export_my_data', {}, 'Your data export request was queued.')}
          >
            Request data export
          </Button>
          <Button
            actionId="privacy.request_account_deletion"
            variant="danger"
            loading={action.busy === 'privacy.request_account_deletion'}
            onClick={() => {
              if (globalThis.confirm('Request account deletion? This starts a verified deletion workflow.')) {
                void action.submit('privacy.request_account_deletion', { immediate_anonymize: false }, 'Your deletion request was submitted.');
              }
            }}
          >
            Request account deletion
          </Button>
        </div>
      </Card>
      <Feedback action={action} />
    </div>
  );
}
