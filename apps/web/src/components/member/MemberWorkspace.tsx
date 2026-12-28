'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
} from '@afyattude/clinical-math';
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
  Tabs,
  TextArea,
  TextInput,
} from '@/components/ui';
import { PortalState, RecordList, TrendChart } from '@/components/PortalStates';
import { bffAuth, extractErrorMessage, homeRouteFor, isApiError, webApiClient } from '@/lib/api';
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
  const [redirectingToAuth, setRedirectingToAuth] = useState(false);
  const [tab, setTab] = useState<MemberTab>('home');

  useEffect(() => {
    bffAuth
      .me()
      .then((me) => {
        if (me.user.role === 'member' && me.enrollment_status === 'onboarding_incomplete') {
          setRedirectingToAuth(true);
          router.replace('/onboarding');
          return;
        }
        setSession(me);
      })
      .catch((cause: unknown) => {
        const msg = extractErrorMessage(cause);
        const status = (cause as { status?: number } | null)?.status;
        if (
          status === 401 ||
          (typeof isApiError === 'function' && isApiError(cause, 401)) ||
          /not authenticated|authentication required|session expired/i.test(msg)
        ) {
          setRedirectingToAuth(true);
          router.replace('/login');
          return;
        }
        setAuthError(msg);
      });
  }, [router]);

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

  if (redirectingToAuth || (!session && !authError)) {
    return (
      <main className="min-h-screen bg-[#F4F5F4] flex items-center justify-center p-8" role="status" aria-label="Loading member workspace">
        <Loader2 className="h-6 w-6 animate-spin text-[#144D36]" aria-hidden="true" />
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
            Your enrollment is awaiting clinician approval. Daily logging and care features remain unavailable until approval.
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
      title=""
      subtitle="Small daily actions, grounded in your care plan."
      userName={user.full_name}
      userRole={user.role}
      enrollmentStatus={enrollmentStatus}
      navItems={MEMBER_NAV}
    >
      <div className="space-y-5">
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
function ProgressRing({
  percent,
  label,
  sublabel,
  color,
}: {
  percent: number;
  label: string;
  sublabel: string;
  color: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  return (
    <div className="flex flex-col items-center text-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" role="img" aria-label={`${label}: ${clamped}%`}>
        <circle cx="40" cy="40" r={radius} fill="none" stroke="#E6E8E7" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="butt"
        />
        <text
          x="40"
          y="44"
          textAnchor="middle"
          transform="rotate(90 40 40)"
          className="fill-[#17211C] text-sm font-bold"
        >
          {clamped}%
        </text>
      </svg>
      <p className="mt-2 text-xs font-semibold text-ink-primary">{label}</p>
      <p className="text-[11px] text-ink-secondary">{sublabel}</p>
    </div>
  );
}

function HomePanel() {
  const fasting = usePortalResource<unknown>('/v1/journal/fasting/active');
  const plans = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules/today');
  const scorecard = usePortalResource<unknown>('/v1/onboarding/scorecard', true, true);
  const triage = usePortalResource<unknown>('/v1/ai/triage/my-requests');
  const logs = usePortalResource<unknown>('/v1/journal/daily-logs');
  const action = useActionFeedback();
  const [protocol, setProtocol] = useState('16:8');
  const [activityRange, setActivityRange] = useState<'weekly' | 'monthly'>('weekly');

  const urgent = rowsFrom(triage.data).some(
    (item) => item.is_urgent_red_flag === true && item.clinician_status === 'pending_clinician_review',
  );
  const currentScorecard = isRecord(scorecard.data) ? scorecard.data : {};
  const logRows = rowsFrom(logs.data);
  const todayLogged = logRows.some((row) => textValue(row.log_date, '').startsWith(todayIso()));
  const plannedMeals = rowsFrom(plans.data);
  const confirmedMeals = plannedMeals.filter((m) => m.status === 'confirmed').length;
  const mealPct = plannedMeals.length ? Math.round((confirmedMeals / plannedMeals.length) * 100) : 0;

  const recentSlice = activityRange === 'weekly' ? logRows.slice(0, 7) : logRows.slice(0, 30);
  const totalMovementHours = (
    recentSlice.reduce((sum, row) => sum + (Number(row.movement_minutes ?? 0) || 0), 0) / 60
  ).toFixed(1);
  const consistencyPct = Math.min(100, Math.round((logRows.slice(0, 7).length / 7) * 100));

  const dayLabels = activityRange === 'weekly' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['W1', 'W2', 'W3', 'W4'];
  const chartValues = dayLabels.map((_, idx) => {
    const row = recentSlice[idx];
    const mins = row ? Number(row.movement_minutes ?? 0) || 0 : 0;
    return mins;
  });
  const maxVal = Math.max(60, ...chartValues);
  const chartPoints = chartValues
    .map((val, idx) => {
      const x = 16 + (idx / Math.max(dayLabels.length - 1, 1)) * 268;
      const y = 96 - (val / maxVal) * 76;
      return `${x},${y}`;
    })
    .join(' ');

  const riskBand = textValue(currentScorecard.risk_band, 'Baseline pending').replaceAll('_', ' ');
  const riskColor =
    currentScorecard.risk_band === 'highest'
      ? 'text-danger'
      : currentScorecard.risk_band === 'moderate'
        ? 'text-warning'
        : 'text-success';

  return (
    <div className="space-y-5">
      {urgent ? (
        <Alert tone="danger" title="Urgent warning signs detected — seek immediate emergency medical attention" role="alert">
          Your care team has also been notified. Do not wait for an in-app response.
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Curio-style Activity Graph + Fasting Timer */}
        <div className="lg:col-span-5">
          <Card className="h-full">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink-primary">Activity</h2>
              <div className="inline-flex border border-border rounded-[3px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setActivityRange('weekly')}
                  className={`px-3 py-1 text-xs font-semibold ${
                    activityRange === 'weekly'
                      ? 'bg-[#18538A] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF] text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  Weekly
                </button>
                <button
                  type="button"
                  onClick={() => setActivityRange('monthly')}
                  className={`px-3 py-1 text-xs font-semibold ${
                    activityRange === 'monthly'
                      ? 'bg-[#18538A] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF] text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-3xl font-bold tabular-nums text-ink-primary">{totalMovementHours}</p>
              <p className="text-xs text-ink-secondary">
                {activityRange === 'weekly' ? 'Movement Hours This Week' : 'Movement Hours Last 30 Days'}
              </p>
            </div>

            <div className="mt-5">
              <svg className="h-32 w-full" viewBox="0 0 300 120" role="img" aria-label="Activity trend">
                {[20, 45, 70, 96].map((y) => (
                  <line key={y} x1="12" y1={y} x2="288" y2={y} stroke="#E6E8E7" strokeWidth="1" />
                ))}
                <polyline
                  points={chartPoints}
                  fill="none"
                  stroke="#18538A"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {chartValues.map((val, idx) => {
                  const x = 16 + (idx / Math.max(dayLabels.length - 1, 1)) * 268;
                  const y = 96 - (val / maxVal) * 76;
                  return <circle key={idx} cx={x} cy={y} r="3" fill="#18538A" />;
                })}
                {dayLabels.map((lbl, idx) => {
                  const x = 16 + (idx / Math.max(dayLabels.length - 1, 1)) * 268;
                  return (
                    <text key={lbl + idx} x={x} y="114" textAnchor="middle" className="fill-[#68756E] text-[10px]">
                      {lbl}
                    </text>
                  );
                })}
              </svg>
              <p className="mt-1 text-center text-xs text-ink-secondary">Active Movement &amp; Check-in Cadence</p>
            </div>

            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-ink-primary">Fasting timer</h3>
              <div className="mt-2">
                <PortalState loading={fasting.loading} error={fasting.error} data={fasting.data} label="fasting status" retry={fasting.reload}>
                  {(data) => {
                    const activeSession = isRecord(data) && isRecord(data.session) ? data.session : isRecord(data) ? data : {};
                    const active = Boolean(activeSession.id || activeSession.started_at || activeSession.active);
                    return (
                      <div className="space-y-3">
                        {active ? (
                          <FastingTimer startedAt={textValue(activeSession.started_at, '')} targetHours={Number(activeSession.target_hours ?? 0)} />
                        ) : (
                          <p className="text-xs text-ink-secondary">No active fast. Start when it fits your approved plan.</p>
                        )}
                        {active ? (
                          <Button
                            actionId="fasting.stop"
                            size="sm"
                            loading={action.busy === 'fasting.stop'}
                            onClick={() => action.submit('fasting.stop', {}, 'Fasting window ended.', fasting.reload)}
                          >
                            End fast
                          </Button>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Select aria-label="Fasting protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)} className="w-28">
                              <option>14:10</option>
                              <option>16:8</option>
                              <option>18:6</option>
                            </Select>
                            <Button
                              actionId="fasting.start"
                              size="sm"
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
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Curio-style Progress Rings + Today's Tasks */}
        <div className="lg:col-span-7 space-y-5">
          <Card title="Progress" description="Your daily care overview">
            <div className="grid gap-5 sm:grid-cols-12 items-center">
              <div className="sm:col-span-8 grid grid-cols-3 gap-3">
                <ProgressRing
                  percent={todayLogged ? 100 : 0}
                  label="Today's check-in"
                  sublabel={todayLogged ? 'Completed' : 'Pending'}
                  color="#144D36"
                />
                <ProgressRing
                  percent={mealPct}
                  label="Planned meals"
                  sublabel={`${confirmedMeals} of ${plannedMeals.length} today`}
                  color="#18538A"
                />
                <ProgressRing
                  percent={consistencyPct}
                  label="7-day streak"
                  sublabel={`${logRows.slice(0, 7).length} / 7 days`}
                  color="#176B3E"
                />
              </div>

              <div className="sm:col-span-4 rounded-[3px] border border-border bg-card p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Risk status</p>
                <p className={`text-sm font-bold ${riskColor}`}>{riskBand}</p>
                <p className="text-xs text-ink-secondary">
                  Assessment: {textValue(currentScorecard.assessment_type)}
                </p>
                <a
                  href="/member#journal"
                  className="inline-block mt-1 px-3 py-1.5 rounded-[3px] bg-[#144D36] text-[#FFFFFF] text-xs font-semibold hover:bg-[#0E3928]"
                >
                  Open journal
                </a>
              </div>
            </div>
          </Card>

          <Card title="Quick actions" description="Jump straight to your daily tools.">
            <div className="flex flex-wrap gap-2">
              <a
                href="/member#meals"
                className="inline-flex items-center px-3.5 py-2 rounded-[4px] bg-[#144D36] text-[#FFFFFF] text-xs font-semibold hover:bg-[#0E3928]"
              >
                Log a meal
              </a>
              <a
                href="/member#journal"
                className="inline-flex items-center px-3.5 py-2 rounded-[4px] border border-[#B5BBB8] bg-card text-[#17211C] text-xs font-semibold hover:bg-[#EAECEB]"
              >
                Daily journal
              </a>
              <a
                href="/member#goals"
                className="inline-flex items-center px-3.5 py-2 rounded-[4px] border border-[#B5BBB8] bg-card text-[#17211C] text-xs font-semibold hover:bg-[#EAECEB]"
              >
                Goals &amp; check-ins
              </a>
              <a
                href="/member#triage"
                className="inline-flex items-center px-3.5 py-2 rounded-[4px] border border-[#B5BBB8] bg-card text-[#17211C] text-xs font-semibold hover:bg-[#EAECEB]"
              >
                Ask / Triage
              </a>
            </div>
          </Card>

          <Card title="Today's tasks" description="Your core daily actions and planned meals for today.">
            <div className="space-y-3">
              <div className="rounded-[3px] border border-border bg-card p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">Daily Journal Check-in</p>
                  <p className="text-xs text-ink-secondary">Log fasting, glucose, movement, hydration, sleep, mood and symptoms.</p>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${todayLogged ? 'text-success' : 'text-warning'}`}>
                  {todayLogged ? 'Done' : 'Due today'}
                </span>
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
      </div>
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
                  <div className="rounded-[3px] border border-border bg-card p-3 text-xs text-ink-secondary">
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
    <article className="rounded-[3px] border border-border bg-card p-3">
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
const WEEKDAY_NAMES: Record<string, string> = {
  '1': 'Monday',
  '2': 'Tuesday',
  '3': 'Wednesday',
  '4': 'Thursday',
  '5': 'Friday',
  '6': 'Saturday',
  '7': 'Sunday',
};

type SnapCandidateRow = {
  food_id: string | null;
  food_name: string;
  household_qty_label: string | null;
  estimated_grams: number;
  confidence: number;
  estimated_kcal?: number | null;
  estimated_net_carbs_g?: number | null;
};

type ClarifyingPromptRow = {
  id: string;
  question: string;
  options: string[];
};

function MealsPanel() {
  const weeklyPlan = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules');
  const todayPlan = usePortalResource<unknown>('/v1/meal-plans/weekly-schedules/today');
  const savedMeals = usePortalResource<unknown>('/v1/nutrition/saved-meals');
  const action = useActionFeedback();
  const [mealsSectionTab, setMealsSectionTab] = useState<'log' | 'plan' | 'history'>('log');
  const [foodError, setFoodError] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [barcodeResult, setBarcodeResult] = useState<PortalRecord | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerNote, setScannerNote] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [foodSearchQuery, setFoodSearchQuery] = useState('');
  const [foodSearchResults, setFoodSearchResults] = useState<PortalRecord[]>([]);
  const [searchingFoods, setSearchingFoods] = useState(false);

  const [mealName, setMealName] = useState('');
  const [mealSlot, setMealSlot] = useState('breakfast');
  const [foodId, setFoodId] = useState('');
  const [grams, setGrams] = useState('100');
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [selectedPlanDay, setSelectedPlanDay] = useState(() => {
    const d = new Date().getDay();
    return String(d === 0 ? 7 : d);
  });

  const [photoFileName, setPhotoFileName] = useState('');
  const [photoKey, setPhotoKey] = useState('');
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [snapCandidates, setSnapCandidates] = useState<SnapCandidateRow[]>([]);
  const [clarifyingPrompts, setClarifyingPrompts] = useState<ClarifyingPromptRow[]>([]);
  const [clarificationSelections, setClarificationSelections] = useState<Record<string, string>>({});

  // Combined card state: 'weekly' | 'recipes'
  const [planTab, setPlanTab] = useState<'weekly' | 'recipes'>('weekly');
  const [recipeTitle, setRecipeTitle] = useState('');
  const [recipeGrams, setRecipeGrams] = useState('150');
  const [recipeFoodId, setRecipeFoodId] = useState('');

  const [scheduleMode, setScheduleMode] = useState<'direct' | 'recipe'>('direct');
  const [scheduleDay, setScheduleDay] = useState('1');
  const [scheduleSlot, setScheduleSlot] = useState('breakfast');
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleGrams, setScheduleGrams] = useState('200');
  const [scheduleRecipeId, setScheduleRecipeId] = useState('');
  const [scheduleMultiplier, setScheduleMultiplier] = useState('1');
  const [scheduleNotes, setScheduleNotes] = useState('');

  const savedRecipeRows = useMemo(() => rowsFrom(savedMeals.data), [savedMeals.data]);
  const weeklySlotRows = useMemo(() => {
    if (isRecord(weeklyPlan.data) && Array.isArray(weeklyPlan.data.slots)) {
      return weeklyPlan.data.slots.filter(isRecord);
    }
    return rowsFrom(weeklyPlan.data);
  }, [weeklyPlan.data]);

  function stopBarcodeScanner() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function lookupBarcodeValue(codeToLookup: string) {
    const clean = codeToLookup.trim();
    if (!clean) return;
    setFoodError(null);
    try {
      const result = await runPortalAction<unknown>('food.lookup_barcode', { barcode: clean });
      const rows = rowsFrom(result);
      const first = rows[0] ?? (isRecord(result) ? result : null);
      if (first) {
        setBarcodeResult(first);
        const selectedId = textValue(first.id, '');
        if (selectedId) setFoodId(selectedId);
        setMealName(textValue(first.name, ''));
        const servingGrams = Number(first.serving_grams);
        if (Number.isFinite(servingGrams) && servingGrams > 0) {
          setGrams(String(servingGrams));
        }
      } else {
        setFoodError('No matching food found for that barcode. Enter the meal manually below.');
      }
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  async function startBarcodeScanner() {
    setScannerNote(null);
    setFoodError(null);
    const BarcodeDetectorCtor = (globalThis as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => {
        detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
      };
    }).BarcodeDetector;

    if (!BarcodeDetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setScannerNote('Camera barcode scanning is not supported in this browser. Please enter the barcode number manually.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScannerOpen(true);
      const detector = new BarcodeDetectorCtor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 50);

      const scanFrame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const found = codes.find((c) => c.rawValue)?.rawValue;
          if (found) {
            setBarcode(found);
            stopBarcodeScanner();
            await lookupBarcodeValue(found);
            return;
          }
        } catch {
          // ignore transient detection frame errors
        }
        if (streamRef.current) {
          window.requestAnimationFrame(() => {
            void scanFrame();
          });
        }
      };
      window.requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch {
      setScannerNote('Camera permission denied or unavailable. Enter the barcode number manually.');
      stopBarcodeScanner();
    }
  }

  async function searchFoods() {
    if (!foodSearchQuery.trim()) return;
    setSearchingFoods(true);
    setFoodError(null);
    try {
      const res = await runPortalAction<{ items?: PortalRecord[] }>('food.search', {
        q: foodSearchQuery.trim(),
        limit: 8,
      });
      setFoodSearchResults(Array.isArray(res?.items) ? res.items : rowsFrom(res));
    } catch (cause) {
      setFoodError(errorMessage(cause));
    } finally {
      setSearchingFoods(false);
    }
  }

  async function analyzeUploadedPhoto(objectKey: string, captionText?: string | null) {
    setAnalyzingPhoto(true);
    try {
      const analysis = await runPortalAction<{
        candidates?: SnapCandidateRow[];
        clarifying_prompts?: ClarifyingPromptRow[];
      }>('snap_verify.analyze_meal', {
        object_key: objectKey,
        caption: captionText || null,
      });
      const candidates = Array.isArray(analysis?.candidates) ? analysis.candidates : [];
      setSnapCandidates(candidates);
      setClarifyingPrompts(Array.isArray(analysis?.clarifying_prompts) ? analysis.clarifying_prompts : []);
      setClarificationSelections({});
      if (candidates.length > 0) {
        setMealName(candidates.map((c) => c.food_name).join(', '));
        const totalGrams = candidates.reduce((acc, c) => acc + (Number(c.estimated_grams) || 0), 0);
        if (totalGrams > 0) setGrams(String(Math.round(totalGrams)));
        const firstId = candidates.find((c) => c.food_id)?.food_id;
        if (firstId) setFoodId(firstId);
      }
    } catch (cause) {
      setFoodError(errorMessage(cause));
    } finally {
      setAnalyzingPhoto(false);
    }
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFoodError(null);
    setPhotoFileName(file.name);
    setSnapCandidates([]);
    setClarifyingPrompts([]);
    setClarificationSelections({});
    try {
      const contentType =
        file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const upload = await runPortalAction<{ upload_url?: string; object_key?: string }>('snap_verify.presign_upload', {
        content_type: contentType,
        byte_size: file.size,
      });
      if (upload?.upload_url) {
        const putRes = await fetch(upload.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: file,
        });
        if (!putRes.ok) {
          throw new Error('Could not upload photo to storage.');
        }
      }
      if (upload?.object_key) {
        setPhotoKey(upload.object_key);
        await analyzeUploadedPhoto(upload.object_key, mealName.trim() || null);
      }
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  async function refinePhotoWithAnswers() {
    if (!photoKey) return;
    const answers = clarifyingPrompts
      .filter((p) => clarificationSelections[p.id])
      .map((p) => `${p.question}: ${clarificationSelections[p.id]}`);
    await analyzeUploadedPhoto(photoKey, [mealName.trim(), ...answers].filter(Boolean).join('; '));
  }

  function applySavedRecipeToMealForm(recipe: PortalRecord) {
    setMealName(textValue(recipe.name, ''));
    const items = Array.isArray(recipe.items) ? recipe.items : [];
    const firstItem = items[0] && isRecord(items[0]) ? items[0] : null;
    if (firstItem) {
      setFoodId(textValue(firstItem.food_id, ''));
      setGrams(String(Number(firstItem.grams) || 100));
    }
    setSelectedRecipeId(textValue(recipe.id, ''));
    setSnapCandidates([]);
  }

  async function logSavedRecipeNow(recipe: PortalRecord, targetSlot = mealSlot) {
    const items = Array.isArray(recipe.items)
      ? recipe.items
          .filter(isRecord)
          .map((i) => ({ food_id: textValue(i.food_id, ''), grams: Number(i.grams) || 100 }))
          .filter((i) => Boolean(i.food_id))
      : [];
    await action.submit(
      'meal_log.create_manual',
      {
        log_date: todayIso(),
        meal_slot: targetSlot,
        logging_method: 'saved_meal',
        saved_meal_id: textValue(recipe.id, '') || null,
        title: textValue(recipe.name, 'Saved recipe'),
        items,
      },
      `Logged "${textValue(recipe.name)}" for ${targetSlot}.`,
      () => todayPlan.reload(),
    );
  }

  async function fillDayFromWeeklyPlan(dayNumStr: string) {
    const daySlots = weeklySlotRows.filter((s) => String(s.day_of_week) === dayNumStr);
    if (daySlots.length === 0) {
      setFoodError(`No meals configured for ${WEEKDAY_NAMES[dayNumStr] ?? `Day ${dayNumStr}`} in your weekly plan.`);
      return;
    }
    setFoodError(null);
    let loggedCount = 0;
    for (const slot of daySlots) {
      const slotId = textValue(slot.id, '');
      const slotMeal = textValue(slot.meal_slot, 'breakfast');
      const title = textValue(slot.planned_title ?? slot.saved_meal_name ?? slot.food_name, 'Planned meal');
      const slotGrams = Number(slot.grams) > 0 ? Number(slot.grams) : 100;
      const savedMealId = textValue(slot.saved_meal_id, '') || null;
      const customFoodId = textValue(slot.custom_food_id, '') || null;
      if (slotId && dayNumStr === String(new Date().getDay() === 0 ? 7 : new Date().getDay())) {
        await runPortalAction('meal_log.confirm_planned', {
          weekly_slot_id: slotId,
          log_date: todayIso(),
          portion_multiplier: Number(slot.portion_multiplier) || 1,
        });
      } else {
        await runPortalAction('meal_log.create_manual', {
          log_date: todayIso(),
          meal_slot: slotMeal,
          logging_method: savedMealId ? 'saved_meal' : 'manual',
          saved_meal_id: savedMealId,
          title,
          items: customFoodId ? [{ food_id: customFoodId, grams: slotGrams }] : [],
        });
      }
      loggedCount += 1;
    }
    todayPlan.reload();
    setFoodError(null);
    action.submit(
      'meal_log.confirm_planned',
      {
        weekly_slot_id: textValue(daySlots[0]?.id, ''),
        log_date: todayIso(),
        portion_multiplier: Number(daySlots[0]?.portion_multiplier) || 1,
      },
      `Filled today with ${loggedCount} meal(s) from ${WEEKDAY_NAMES[dayNumStr] ?? 'weekly plan'}.`,
      () => todayPlan.reload(),
    ).catch(() => {});
  }

  async function removeWeeklySlot(slotId: string) {
    try {
      await webApiClient.weeklyPlans.removeSlot(slotId);
      weeklyPlan.reload();
      todayPlan.reload();
    } catch (cause) {
      setFoodError(errorMessage(cause));
    }
  }

  return (
    <div className="space-y-5">
      <Tabs
        label="Meals sections"
        value={mealsSectionTab}
        onChange={setMealsSectionTab}
        tabs={[
          { id: 'log', label: 'Log a meal' },
          { id: 'plan', label: 'Weekly plan & recipes' },
          { id: 'history', label: 'Meal history' },
        ]}
      />

      {mealsSectionTab === 'log' ? (
      <Card title="Log a meal" description="Enter a meal manually, scan a barcode, upload a photo for AI estimation, or fill from your saved recipes and weekly plan.">
        {foodError ? <Alert tone="danger" title="Meal action issue">{foodError}</Alert> : null}

        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-[3px] border border-border bg-card p-3">
          <Field label="Quick-fill from saved recipe" htmlFor="quick-fill-recipe">
            <Select
              id="quick-fill-recipe"
              value={selectedRecipeId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedRecipeId(id);
                const found = savedRecipeRows.find((r) => textValue(r.id) === id);
                if (found) applySavedRecipeToMealForm(found);
              }}
            >
              <option value="">Select a saved recipe…</option>
              {savedRecipeRows.map((r) => (
                <option key={textValue(r.id)} value={textValue(r.id)}>
                  {textValue(r.name)}
                </option>
              ))}
            </Select>
          </Field>
          {selectedRecipeId ? (
            <Button
              size="sm"
              variant="secondary"
              actionId="meal_log.create_manual"
              onClick={() => {
                const found = savedRecipeRows.find((r) => textValue(r.id) === selectedRecipeId);
                if (found) void logSavedRecipeNow(found);
              }}
            >
              Log recipe now
            </Button>
          ) : null}

          <Field label="Fill today from weekly plan day" htmlFor="quick-fill-plan-day">
            <Select id="quick-fill-plan-day" value={selectedPlanDay} onChange={(e) => setSelectedPlanDay(e.target.value)}>
              {Object.entries(WEEKDAY_NAMES).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </Select>
          </Field>
          <Button
            size="sm"
            variant="secondary"
            actionId="meal_log.confirm_planned"
            onClick={() => void fillDayFromWeeklyPlan(selectedPlanDay)}
          >
            Fill day from plan
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-[3px] border border-border bg-card p-4">
            <h3 className="text-sm font-semibold text-ink-primary">Barcode scan or lookup</h3>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Barcode number" htmlFor="food-barcode">
                <TextInput id="food-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Enter or scan barcode" />
              </Field>
              <Button actionId="food.lookup_barcode" size="sm" variant="secondary" disabled={!barcode.trim()} onClick={() => void lookupBarcodeValue(barcode)}>
                Look up barcode
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => (scannerOpen ? stopBarcodeScanner() : void startBarcodeScanner())}
              >
                {scannerOpen ? 'Close camera' : 'Scan with camera'}
              </Button>
            </div>
            {scannerNote ? <p className="text-xs text-ink-secondary">{scannerNote}</p> : null}
            {scannerOpen ? (
              <div className="overflow-hidden rounded-[3px] border border-border bg-black">
                <video ref={videoRef} className="h-44 w-full object-cover" muted playsInline />
              </div>
            ) : null}
            {barcodeResult ? (
              <div className="rounded-[3px] border border-border bg-card p-2.5 text-xs text-ink-secondary">
                <p className="font-semibold text-ink-primary">{textValue(barcodeResult.name)}</p>
                <p className="mt-0.5">
                  {textValue(barcodeResult.kcal_per_100g)} kcal · {textValue(barcodeResult.net_carbs_g_per_100g)}g net carbs · {textValue(barcodeResult.protein_g_per_100g)}g protein
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-[3px] border border-border bg-card p-4">
            <h3 className="text-sm font-semibold text-ink-primary">Take or upload a meal photo (AI)</h3>
            <Field label="Meal photo" htmlFor="meal-photo-upload">
              <input
                id="meal-photo-upload"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoUpload}
                className="block w-full text-xs text-ink-secondary file:mr-3 file:rounded-[3px] file:border file:border-border-strong file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink-primary"
              />
            </Field>
            {photoFileName ? (
              <p className="text-xs text-ink-secondary">Selected photo: {photoFileName}</p>
            ) : null}
            {analyzingPhoto ? (
              <p className="text-xs font-medium text-ink-primary">Analyzing meal photo with AI…</p>
            ) : null}
            {snapCandidates.length > 0 ? (
              <div className="space-y-2 rounded-[3px] border border-border bg-card p-3">
                <p className="text-xs font-semibold text-ink-primary">AI food estimate</p>
                {snapCandidates.map((cand, idx) => (
                  <div key={`${cand.food_name}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-medium text-ink-primary">{cand.food_name}</span>
                      {cand.household_qty_label ? <span className="text-ink-secondary"> · {cand.household_qty_label}</span> : null}
                      {cand.estimated_kcal != null ? (
                        <span className="text-ink-secondary"> · ~{cand.estimated_kcal} kcal / {cand.estimated_net_carbs_g ?? 0}g net carbs</span>
                      ) : null}
                    </div>
                  </div>
                ))}
                {clarifyingPrompts.map((prompt) => (
                  <div key={prompt.id} className="space-y-1 pt-1">
                    <p className="text-xs font-medium text-ink-primary">{prompt.question}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {prompt.options.map((opt) => (
                        <Button
                          key={opt}
                          size="sm"
                          variant={clarificationSelections[prompt.id] === opt ? 'primary' : 'secondary'}
                          onClick={() => setClarificationSelections((prev) => ({ ...prev, [prompt.id]: opt }))}
                        >
                          {opt}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
                {clarifyingPrompts.length > 0 ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    actionId="snap_verify.analyze_meal"
                    disabled={analyzingPhoto || clarifyingPrompts.some((p) => !clarificationSelections[p.id])}
                    onClick={() => void refinePhotoWithAnswers()}
                  >
                    Update AI estimate
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-ink-primary">Manual meal entry & food search</h3>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Field label="Search food catalog" htmlFor="manual-food-search">
              <TextInput
                id="manual-food-search"
                value={foodSearchQuery}
                onChange={(e) => setFoodSearchQuery(e.target.value)}
                placeholder="Search ugali, sukuma, tilapia, eggs…"
              />
            </Field>
            <Button size="sm" variant="secondary" actionId="food.search" loading={searchingFoods} onClick={() => void searchFoods()}>
              Search foods
            </Button>
          </div>
          {foodSearchResults.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {foodSearchResults.map((food) => (
                <Button
                  key={textValue(food.id)}
                  size="sm"
                  variant={foodId === textValue(food.id) ? 'primary' : 'secondary'}
                  onClick={() => {
                    setFoodId(textValue(food.id));
                    setMealName(textValue(food.name));
                    setGrams(String(Number(food.serving_grams) || 100));
                  }}
                >
                  {textValue(food.name)}
                </Button>
              ))}
            </div>
          ) : null}

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Meal name" htmlFor="manual-meal-title">
              <TextInput id="manual-meal-title" value={mealName} onChange={(e) => setMealName(e.target.value)} placeholder="e.g. Eggs and sukuma wiki" />
            </Field>
            <Field label="Meal slot" htmlFor="manual-meal-slot">
              <Select id="manual-meal-slot" value={mealSlot} onChange={(e) => setMealSlot(e.target.value)}>
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="snack_1">Snack 1</option>
                <option value="snack_2">Snack 2</option>
              </Select>
            </Field>
          </div>
          <Button
            className="mt-3"
            actionId="meal_log.create_manual"
            disabled={!mealName.trim()}
            loading={action.busy === 'meal_log.create_manual'}
            onClick={() => {
              const snapItems = snapCandidates
                .filter((c) => Boolean(c.food_id))
                .map((c) => ({
                  food_id: c.food_id!,
                  grams: Number(c.estimated_grams) || 100,
                  household_qty_label: c.household_qty_label,
                }));
              const items = snapItems.length > 0
                ? snapItems
                : foodId
                  ? [{ food_id: foodId, grams: Number(grams) || 100 }]
                  : [];

              return action.submit(
                'meal_log.create_manual',
                {
                  log_date: todayIso(),
                  meal_slot: mealSlot,
                  logging_method: photoKey ? 'snap_verify' : barcodeResult ? 'barcode' : selectedRecipeId ? 'saved_meal' : 'manual',
                  saved_meal_id: selectedRecipeId || null,
                  title: mealName.trim(),
                  photo_object_key: photoKey || null,
                  items,
                },
                'Meal logged.',
                () => {
                  setMealName('');
                  setPhotoFileName('');
                  setPhotoKey('');
                  setSnapCandidates([]);
                  setClarifyingPrompts([]);
                  setBarcodeResult(null);
                  setSelectedRecipeId('');
                  todayPlan.reload();
                },
              );
            }}
          >
            Log meal
          </Button>
        </div>
        <Feedback action={action} />
      </Card>
      ) : null}

      {mealsSectionTab === 'history' ? (
      <Card title="Today's scheduled meals" description="Tick off your planned meals for today.">
        <PortalState loading={todayPlan.loading} error={todayPlan.error} data={todayPlan.data} label="today's planned meals" retry={todayPlan.reload}>
          {(data) => {
            const todayRows = isRecord(data) && Array.isArray(data.slots) ? data.slots.filter(isRecord) : rowsFrom(data);
            return (
              <RecordList
                rows={todayRows}
                emptyTitle="No meals scheduled for today"
                emptyDescription="Add meals to your weekly meal plan to tick them off each day."
                renderRow={(meal) => <PlannedMeal key={textValue(meal.weekly_slot_id ?? meal.id)} meal={meal} refresh={todayPlan.reload} />}
              />
            );
          }}
        </PortalState>
      </Card>
      ) : null}

      {mealsSectionTab === 'plan' ? (
      <Card
        title="Weekly meal plans & saved recipes"
        description="Switch between your recurring weekly meal schedule and reusable saved recipes."
      >
        <div className="mb-4 flex flex-wrap gap-2 border-b border-border pb-3">
          <Button
            size="sm"
            variant={planTab === 'weekly' ? 'primary' : 'secondary'}
            onClick={() => setPlanTab('weekly')}
          >
            Weekly meal plans
          </Button>
          <Button
            size="sm"
            variant={planTab === 'recipes' ? 'primary' : 'secondary'}
            onClick={() => setPlanTab('recipes')}
          >
            Saved recipes ({savedRecipeRows.length})
          </Button>
        </div>

        {planTab === 'weekly' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={scheduleMode === 'direct' ? 'primary' : 'secondary'}
                onClick={() => setScheduleMode('direct')}
              >
                Write meal / recipe directly
              </Button>
              <Button
                size="sm"
                variant={scheduleMode === 'recipe' ? 'primary' : 'secondary'}
                onClick={() => setScheduleMode('recipe')}
              >
                Fill from saved recipes
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Day of week" htmlFor="schedule-day">
                <Select id="schedule-day" value={scheduleDay} onChange={(e) => setScheduleDay(e.target.value)}>
                  <option value="1">Monday</option>
                  <option value="2">Tuesday</option>
                  <option value="3">Wednesday</option>
                  <option value="4">Thursday</option>
                  <option value="5">Friday</option>
                  <option value="6">Saturday</option>
                  <option value="7">Sunday</option>
                </Select>
              </Field>
              <Field label="Meal slot" htmlFor="schedule-slot">
                <Select id="schedule-slot" value={scheduleSlot} onChange={(e) => setScheduleSlot(e.target.value)}>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack_1">Snack 1</option>
                  <option value="snack_2">Snack 2</option>
                </Select>
              </Field>

              {scheduleMode === 'recipe' ? (
                <>
                  <Field label="Saved recipe" htmlFor="schedule-recipe-select">
                    <Select
                      id="schedule-recipe-select"
                      value={scheduleRecipeId}
                      onChange={(e) => setScheduleRecipeId(e.target.value)}
                    >
                      <option value="">Choose a recipe…</option>
                      {savedRecipeRows.map((r) => (
                        <option key={textValue(r.id)} value={textValue(r.id)}>
                          {textValue(r.name)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Servings / multiplier" htmlFor="schedule-multiplier">
                    <TextInput
                      id="schedule-multiplier"
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={scheduleMultiplier}
                      onChange={(e) => setScheduleMultiplier(e.target.value)}
                    />
                  </Field>
                </>
              ) : (
                <Field label="Meal / recipe title" htmlFor="schedule-title">
                  <TextInput
                    id="schedule-title"
                    value={scheduleTitle}
                    onChange={(e) => setScheduleTitle(e.target.value)}
                    placeholder="e.g. Grilled tilapia & greens"
                  />
                </Field>
              )}
            </div>

            <Field label="Notes (optional)" htmlFor="schedule-notes">
              <TextInput
                id="schedule-notes"
                value={scheduleNotes}
                onChange={(e) => setScheduleNotes(e.target.value)}
                placeholder="e.g. 2 eggs + 1.5 cups sukuma wiki, little oil"
              />
            </Field>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                actionId="weekly_plan.upsert"
                disabled={scheduleMode === 'recipe' ? !scheduleRecipeId : !scheduleTitle.trim()}
                loading={action.busy === 'weekly_plan.upsert'}
                onClick={() => {
                  const chosenRecipe = savedRecipeRows.find((r) => textValue(r.id) === scheduleRecipeId);
                  const titleToSave =
                    scheduleMode === 'recipe'
                      ? textValue(chosenRecipe?.name, 'Saved recipe')
                      : scheduleTitle.trim();
                  return action.submit(
                    'weekly_plan.upsert',
                    {
                      name: 'My Weekly Meal Plan',
                      slots: [
                        {
                          day_of_week: Number(scheduleDay),
                          meal_slot: scheduleSlot,
                          saved_meal_id: scheduleMode === 'recipe' ? scheduleRecipeId : null,
                          planned_title: titleToSave,
                          grams: scheduleMode === 'direct' ? Number(scheduleGrams) || 100 : null,
                          portion_multiplier: scheduleMode === 'recipe' ? Number(scheduleMultiplier) || 1 : 1,
                          notes: scheduleNotes.trim() || null,
                        },
                      ],
                    },
                    'Weekly meal slot saved.',
                    () => {
                      setScheduleTitle('');
                      setScheduleNotes('');
                      weeklyPlan.reload();
                      todayPlan.reload();
                    },
                  );
                }}
              >
                Add to weekly plan
              </Button>
              {weeklySlotRows.length > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  actionId="meal_log.confirm_planned"
                  onClick={() => void fillDayFromWeeklyPlan(scheduleDay)}
                >
                  Fill {WEEKDAY_NAMES[scheduleDay] ?? 'day'} to today&apos;s log
                </Button>
              ) : null}
            </div>

            <PortalState loading={weeklyPlan.loading} error={weeklyPlan.error} data={weeklyPlan.data} label="weekly meal plan" retry={weeklyPlan.reload}>
              {() => (
                <RecordList
                  rows={weeklySlotRows}
                  emptyTitle="No weekly meal slots configured"
                  emptyDescription="Write a meal above or fill from your saved recipes."
                  renderRow={(slot) => {
                    const slotId = textValue(slot.id, '');
                    const dayLabel = WEEKDAY_NAMES[String(slot.day_of_week)] ?? `Day ${textValue(slot.day_of_week)}`;
                    return (
                      <div key={slotId || `${textValue(slot.day_of_week)}-${textValue(slot.meal_slot)}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-border bg-card p-3">
                        <div>
                          <p className="font-semibold text-ink-primary">
                            {textValue(slot.planned_title ?? slot.saved_meal_name ?? slot.food_name ?? slot.meal_slot)}
                          </p>
                          <p className="text-xs text-ink-secondary">
                            {dayLabel} · {textValue(slot.meal_slot)}
                            {slot.notes ? ` · ${textValue(slot.notes)}` : ''}
                          </p>
                        </div>
                        {slotId ? (
                          <Button size="sm" variant="secondary" onClick={() => void removeWeeklySlot(slotId)}>
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    );
                  }}
                />
              )}
            </PortalState>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New recipe title" htmlFor="saved-recipe-title">
                <TextInput
                  id="saved-recipe-title"
                  value={recipeTitle}
                  onChange={(e) => setRecipeTitle(e.target.value)}
                  placeholder="e.g. Sukuma & Grilled Tilapia"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  size="sm"
                  actionId="saved_meal.create"
                  disabled={!recipeTitle.trim()}
                  loading={action.busy === 'saved_meal.create'}
                  onClick={() => {
                    const chosenFoodId = recipeFoodId || foodId;
                    return action.submit(
                      'saved_meal.create',
                      {
                        name: recipeTitle.trim(),
                        scope: 'personal',
                        items: chosenFoodId ? [{ food_id: chosenFoodId, grams: Number(recipeGrams) || 150 }] : [],
                      },
                      'Recipe saved.',
                      () => {
                        setRecipeTitle('');
                        setRecipeFoodId('');
                        savedMeals.reload();
                      },
                    );
                  }}
                >
                  Save recipe
                </Button>
              </div>
            </div>
            <PortalState loading={savedMeals.loading} error={savedMeals.error} data={savedMeals.data} label="saved recipes" retry={savedMeals.reload}>
              {() => (
                <RecordList
                  rows={savedRecipeRows}
                  emptyTitle="No saved recipes yet"
                  emptyDescription="Enter a recipe title above to save it for quick reuse."
                  renderRow={(recipe) => (
                    <div key={textValue(recipe.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-border bg-card p-3">
                      <div>
                        <p className="font-semibold text-ink-primary">{textValue(recipe.name)}</p>
                        <p className="text-xs text-ink-secondary">
                          {textValue(recipe.serving_net_carbs_g ?? recipe.total_net_carbs_g)}g net carbs · {textValue(recipe.serving_kcal ?? recipe.total_kcal)} kcal
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => applySavedRecipeToMealForm(recipe)}>
                          Fill log form
                        </Button>
                        <Button size="sm" actionId="meal_log.create_manual" onClick={() => void logSavedRecipeNow(recipe)}>
                          Log now
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setScheduleMode('recipe');
                            setScheduleRecipeId(textValue(recipe.id));
                            setPlanTab('weekly');
                          }}
                        >
                          Add to plan
                        </Button>
                      </div>
                    </div>
                  )}
                />
              )}
            </PortalState>
          </div>
        )}
      </Card>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------- 4. Goals & Check-ins */
function GoalsCheckinsPanel() {
  const [goalsTab, setGoalsTab] = useState<'checkin' | 'smart'>('checkin');
  const [week, setWeek] = useState(1);
  const prefill = usePortalResource<unknown>(`/v1/journal/weekly-checkins/prefill?week_number=${week}`);
  const action = useActionFeedback();
  const pre = isRecord(prefill.data) ? prefill.data : {};
  const [smartSpecific, setSmartSpecific] = useState('');
  const [smartMeasurable, setSmartMeasurable] = useState('');
  const [smartTimebound, setSmartTimebound] = useState('This week (7 days)');
  const [savedGoals, setSavedGoals] = useState<Array<{ id: string; goal: string; measure: string; due: string }>>([]);
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [adjustments, setAdjustments] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');

  const summaryFields: Array<{ key: string; label: string; unit?: string }> = [
    { key: 'weight_kg', label: 'Weight', unit: 'kg' },
    { key: 'waist_cm', label: 'Waist', unit: 'cm' },
    { key: 'avg_fasting_glucose_mmol', label: 'Avg fasting glucose', unit: 'mmol/L' },
    { key: 'avg_daily_net_carbs_g', label: 'Avg daily net carbs', unit: 'g' },
    { key: 'avg_daily_steps', label: 'Avg daily steps' },
  ];

  return (
    <div className="space-y-5">
      <Tabs
        label="Goals and check-ins"
        value={goalsTab}
        onChange={setGoalsTab}
        tabs={[
          { id: 'checkin', label: 'Weekly check-in' },
          { id: 'smart', label: 'SMART goals' },
        ]}
      />

      {goalsTab === 'smart' ? (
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
              <div key={g.id} className="rounded-[3px] border border-border bg-card p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">{g.goal}</p>
                  <p className="text-xs text-ink-secondary">{g.measure} · {g.due}</p>
                </div>
                <span className="text-xs font-semibold text-primary">Active</span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>
      ) : null}

      {goalsTab === 'checkin' ? (
      <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {summaryFields.map(({ key, label, unit }) => {
          const val = textValue(pre[`prefilled_${key}`] ?? pre[key]);
          return (
            <StatTile
              key={key}
              label={label}
              value={val}
              unit={val !== '—' ? unit : undefined}
              hint={val === '—' ? 'Populates from daily logs' : undefined}
            />
          );
        })}
      </div>

      <Card title="Weekly check-in" description="Confirm pre-filled measurements from your daily logs and reflect on your week.">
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
      </>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------- 5. Progress */
function ProgressPanel() {
  const [progressTab, setProgressTab] = useState<'charts' | 'calculators'>('charts');
  const charts = usePortalResource<unknown>('/v1/journal/progress-charts?days=90');
  const chartRows = rowsFrom(charts.data);

  return (
    <div className="space-y-5">
      <Tabs
        label="Progress sections"
        value={progressTab}
        onChange={setProgressTab}
        tabs={[
          { id: 'charts', label: 'Progress charts' },
          { id: 'calculators', label: 'Health calculators' },
        ]}
      />
      {progressTab === 'calculators' ? <CalculatorsPanel /> : null}
      {progressTab === 'charts' ? (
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
      ) : null}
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
    <Card title="Health calculators" description="Deterministic BMI, WHtR, HOMA-IR and glucose unit conversions.">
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

/* --------------------------------------------------------------- 6. Reports */
function ReportsPanel() {
  const reports = usePortalResource<unknown>('/v1/ai/reports/my-released');
  const action = useActionFeedback();
  const [period, setPeriod] = useState('weekly');
  return (
    <div className="space-y-5">
      <Card title="Approved weekly & monthly reports" description="Only reports approved and released by your clinician appear here.">
        <PortalState loading={reports.loading} error={reports.error} data={reports.data} label="released reports" retry={reports.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No released reports yet"
              emptyDescription="Reports stay private until your clinician reviews and releases them."
              renderRow={(report) => (
                <article className="rounded-[3px] border border-border bg-card p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-success">Released</span>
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
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="font-semibold text-ink-primary">Report schedule</h3>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Select aria-label="Report period" value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Select>
            <span className="text-xs font-semibold text-ink-secondary">Clinician release required</span>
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
                  <div className="rounded-[3px] border border-border bg-card p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-semibold ${item.is_urgent_red_flag === true ? 'text-danger' : 'text-ink-secondary'}`}>
                        {item.is_urgent_red_flag === true ? 'Urgent' : textValue(item.clinician_status, 'Pending review')}
                      </span>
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
                <div className="rounded-[3px] border border-border bg-card p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-success">Clinician verified</span>
                    <span className="text-xs text-ink-muted">{textValue(msg.created_at)}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    <strong>{userName}:</strong> {textValue(msg.symptoms_text)}
                  </p>
                  <p className="text-sm text-ink-primary pt-1">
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
}: {
  user: { full_name: string; email?: string; role: string };
  profile?: Record<string, unknown> | null;
}) {
  const action = useActionFeedback();
  const [notifyCheckin, setNotifyCheckin] = useState(true);
  const [notifyReports, setNotifyReports] = useState(true);

  return (
    <div className="space-y-5">
      <Card title="Health baseline & profile" description="Your active clinical profile.">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile label="Member name" value={user.full_name} />
          <StatTile label="Email" value={user.email ?? '—'} />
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
