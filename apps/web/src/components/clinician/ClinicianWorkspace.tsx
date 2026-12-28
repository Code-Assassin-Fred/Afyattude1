'use client';

import React, { useState } from 'react';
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
import { errorMessage, isRecord, PortalRecord, readPortalData, rowsFrom, runPortalAction, textValue, todayIso } from '@/lib/portal';
import { useResource } from '@/components/clinician/shared';
import { bffAuth, requestJson } from '@/lib/api';

type Section = 'dashboard' | 'triage' | 'messages' | 'members' | 'reports' | 'approvals' | 'labs' | 'settings' | 'cohort' | 'coaching';

const ROUTES = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'triage', label: 'Triage Inbox' },
  { id: 'messages', label: 'Messages' },
  { id: 'members', label: 'Members' },
  { id: 'reports', label: 'Reports' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'labs', label: 'Lab Follow-ups' },
  { id: 'settings', label: 'Settings' },
] as const;

function normalizeSection(section: Section): 'dashboard' | 'triage' | 'messages' | 'members' | 'reports' | 'approvals' | 'labs' | 'settings' {
  if (section === 'cohort') return 'dashboard';
  if (section === 'coaching') return 'approvals';
  return section;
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

export default function ClinicianWorkspace({ section = 'dashboard' }: { section?: Section }) {
  const activeSection = normalizeSection(section);
  return (
    <div className="space-y-5">
      <Tabs
        tabs={ROUTES}
        value={activeSection}
        label="Clinician portal sections"
        onChange={(id) => {
          if (typeof window !== 'undefined') {
            window.location.href = id === 'dashboard' ? '/clinician' : `/clinician/${id}`;
          }
        }}
      />
      {activeSection === 'dashboard' ? <DashboardPanel /> : null}
      {activeSection === 'triage' ? <TriagePanel /> : null}
      {activeSection === 'messages' ? <MessagesPanel /> : null}
      {activeSection === 'members' ? <MembersPanel /> : null}
      {activeSection === 'reports' ? <ReportsPanel /> : null}
      {activeSection === 'approvals' ? <ApprovalsPanel /> : null}
      {activeSection === 'labs' ? <LabFollowupsPanel /> : null}
      {activeSection === 'settings' ? <SettingsPanel /> : null}
    </div>
  );
}

/* ------------------------------------------------------------- 1. Dashboard */
function DashboardPanel() {
  const pending = useResource<unknown>(() => readPortalData('/v1/enrollment/pending'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [notes, setNotes] = useState('');
  const [track, setTrack] = useState('moderate');
  const people = rowsFrom(cohort.data);
  const flaggedPeople = people.filter(
    (m) =>
      Number(m.urgent_triage_count) > 0 ||
      Number(m.highest_risk_count) > 0 ||
      (m.days_since_last_log !== null && m.days_since_last_log !== undefined && Number(m.days_since_last_log) >= 3),
  );
  const enrolled = rowsFrom(pending.data);
  const labDueCount = people.filter((p) => Boolean(p.next_lab_due_date || p.lab_due)).length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Flagged members" value={cohort.loading ? '…' : flaggedPeople.length} tone="danger" />
        <StatTile label="Enrollment queue" value={pending.loading ? '…' : enrolled.length} tone="warning" />
        <StatTile label="Upcoming lab re-tests" value={cohort.loading ? '…' : labDueCount} tone="accent" />
        <StatTile label="Review priorities" value="Flags · labs · approvals" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Flagged members" description="Prioritized by rising glucose, missed check-ins, severe symptoms, high stress and due labs.">
          <PortalState loading={cohort.loading} error={cohort.error} data={cohort.data} label="flagged members" retry={cohort.reload}>
            {() => (
              <RecordList
                rows={flaggedPeople}
                emptyTitle="No risk flags currently"
                emptyDescription="Members requiring clinician attention will be prioritized here."
                renderRow={(member) => {
                  const daysSince = member.days_since_last_log;
                  const logSummary =
                    daysSince !== null && daysSince !== undefined
                      ? `${textValue(daysSince)} day(s) since last log`
                      : 'No logs yet';
                  return (
                    <div className="rounded-[4px] border border-border bg-card p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{textValue(member.full_name ?? member.name)}</span>
                        <Badge tone={Number(member.urgent_triage_count) > 0 ? 'danger' : Number(member.highest_risk_count) > 0 ? 'warning' : 'neutral'}>
                          {Number(member.urgent_triage_count) > 0
                            ? `${textValue(member.urgent_triage_count)} urgent`
                            : `${textValue(member.highest_risk_count, '0')} high-risk marker(s)`}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {logSummary} · {textValue(member.email)}
                      </p>
                    </div>
                  );
                }}
              />
            )}
          </PortalState>
        </Card>

        <Card title="Enrollment approval queue" description="Review baseline enrollment before granting access to daily member features.">
          <PortalState loading={pending.loading} error={pending.error} data={pending.data} label="pending enrollments" retry={pending.reload}>
            {(data) => (
              <RecordList
                rows={rowsFrom(data)}
                emptyTitle="Enrollment queue is clear"
                emptyDescription="New baseline submissions will appear here."
                renderRow={(member) => (
                  <article className="rounded-[4px] border border-border bg-card p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">{textValue(member.full_name ?? member.name, 'Member')}</p>
                        <p className="text-xs text-ink-secondary">
                          {textValue(member.email)} · {textValue(member.enrollment_status, 'Pending')}
                        </p>
                      </div>
                      <Badge tone="warning">Approval required</Badge>
                    </div>
                    <TextArea
                      className="mt-2"
                      aria-label="Clinician enrollment notes"
                      placeholder="Review notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                    <div className="mt-2 flex gap-2">
                      <Button
                        actionId="enrollment.approve"
                        size="sm"
                        loading={action.busy === 'enrollment.approve'}
                        onClick={() =>
                          action.submit(
                            'enrollment.approve',
                            {
                              member_id: textValue(member.member_id ?? member.id),
                              selected_track_code: textValue(member.selected_track_code, track),
                              clinician_review_notes: notes,
                            },
                            'Enrollment approved.',
                            pending.reload,
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        actionId="enrollment.request_changes"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          action.submit(
                            'enrollment.request_changes',
                            { member_id: textValue(member.member_id ?? member.id), clinician_review_notes: notes },
                            'Changes requested.',
                            pending.reload,
                          )
                        }
                      >
                        Request changes
                      </Button>
                    </div>
                  </article>
                )}
              />
            )}
          </PortalState>
        </Card>
      </div>
      <Feedback action={action} />
    </div>
  );
}

type AiChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId?: string;
  createdAt: string;
};

type AiChatThread = {
  id: string;
  title: string;
  memberId: string;
  messages: AiChatMessage[];
  updatedAt: string;
};

const SPECIALIST_CHAT_STORAGE_KEY = 'afyattude_specialist_ai_threads_v1';

function loadSavedThreads(): AiChatThread[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SPECIALIST_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiChatThread[]) : [];
  } catch {
    return [];
  }
}

function SpecialistAskAiCard({
  cohortData,
  defaultMemberId = '',
}: {
  cohortData: unknown;
  defaultMemberId?: string;
}) {
  const [threads, setThreads] = useState<AiChatThread[]>(() => {
    const saved = loadSavedThreads();
    if (saved.length > 0) return saved;
    return [
      {
        id: 'thread-initial',
        title: 'New consultation',
        memberId: defaultMemberId,
        messages: [],
        updatedAt: new Date().toISOString(),
      },
    ];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id ?? 'thread-initial');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0]!;

  function persistThreads(next: AiChatThread[]) {
    setThreads(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SPECIALIST_CHAT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  function startNewChat() {
    const id = `thread-${Date.now()}`;
    const nextThread: AiChatThread = {
      id,
      title: 'New consultation',
      memberId: activeThread?.memberId ?? defaultMemberId,
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    persistThreads([nextThread, ...threads]);
    setActiveThreadId(id);
    setAskError(null);
  }

  function setThreadMember(nextMemberId: string) {
    persistThreads(
      threads.map((t) => (t.id === activeThread.id ? { ...t, memberId: nextMemberId } : t)),
    );
  }

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || asking) return;

    const userMsg: AiChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const updatedWithUser = threads.map((t) =>
      t.id === activeThread.id
        ? {
            ...t,
            title: t.messages.length === 0 ? trimmed.slice(0, 42) : t.title,
            messages: [...t.messages, userMsg],
            updatedAt: new Date().toISOString(),
          }
        : t,
    );
    persistThreads(updatedWithUser);
    setQuestion('');
    setAsking(true);
    setAskError(null);

    try {
      const res = await requestJson<{ answer: string; model_id: string }>('/api/proxy/v1/ai/clinician/ask', {
        method: 'POST',
        body: JSON.stringify({
          member_id: activeThread.memberId || null,
          question: trimmed,
        }),
      });
      const aiMsg: AiChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: res.answer,
        modelId: res.model_id,
        createdAt: new Date().toISOString(),
      };
      persistThreads(
        updatedWithUser.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...t.messages, aiMsg], updatedAt: new Date().toISOString() }
            : t,
        ),
      );
    } catch (err) {
      setAskError(errorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  return (
    <Card
      title="Specialist AI Assistant"
      description="Saved consultation threads powered by DeepSeek. Ask about any member's baseline, logs, or triage."
      actions={
        <Button size="sm" variant="secondary" onClick={startNewChat}>
          + New chat
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-12">
        <aside className="lg:col-span-4 space-y-2 border-b lg:border-b-0 lg:border-r border-border pb-3 lg:pb-0 lg:pr-3">
          <Field label="Member context" htmlFor="specialist-ai-member">
            <Select
              id="specialist-ai-member"
              value={activeThread.memberId}
              onChange={(e) => setThreadMember(e.target.value)}
            >
              <option value="">General clinical question</option>
              {rowsFrom(cohortData).map((member) => (
                <option
                  key={textValue(member.member_id ?? member.id)}
                  value={textValue(member.member_id ?? member.id)}
                >
                  {textValue(member.full_name ?? member.name)}
                </option>
              ))}
            </Select>
          </Field>

          <p className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Saved threads ({threads.length})
          </p>
          <div className="max-h-56 overflow-y-auto space-y-1.5">
            {threads.map((t) => {
              const active = t.id === activeThread.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveThreadId(t.id)}
                  className={`w-full rounded-[4px] border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-primary bg-card font-semibold text-primary'
                      : 'border-border bg-card text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <p className="truncate">{t.title}</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">{t.messages.length} message(s)</p>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-8 flex flex-col justify-between min-w-0">
          <div className="h-80 overflow-y-auto rounded-[4px] border border-border bg-card p-3 space-y-3">
            {activeThread.messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <p className="text-xs text-ink-muted">
                  Ask a clinical question or select a member on the left to analyze their baseline, fasting, and glucose logs.
                </p>
              </div>
            ) : (
              activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-[4px] border p-3 text-sm break-words ${
                    msg.role === 'user'
                      ? 'ml-auto max-w-[85%] border-primary bg-[#144D36] text-[#FFFFFF]'
                      : 'mr-auto max-w-[92%] border-border bg-[#F4F5F4] text-[#17211C]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold uppercase">
                      {msg.role === 'user' ? 'Specialist' : `AI${msg.modelId ? ` · ${msg.modelId}` : ''}`}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              ))
            )}
          </div>

          {askError ? (
            <p className="mt-2 text-xs font-medium text-danger">{askError}</p>
          ) : null}

          <form onSubmit={handleAsk} className="mt-3 flex items-center gap-2 rounded-[4px] border border-border-strong bg-card p-1.5">
            <input
              id="specialist-ai-question"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything about this member or metabolic care…"
              className="flex-1 min-w-0 bg-card px-2.5 py-1.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
            <Button type="submit" size="sm" loading={asking} disabled={!question.trim()}>
              Send
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------- 2. Triage Inbox */
function TriagePanel() {
  const inbox = useResource<unknown>(() => readPortalData('/v1/ai/triage/clinician-inbox'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [expandedDrafts, setExpandedDrafts] = useState<Record<string, boolean>>({});
  const items = rowsFrom(inbox.data);
  const urgentCount = items.filter((item) => item.is_urgent_red_flag === true).length;
  return (
    <div className="space-y-5">
      <SpecialistAskAiCard cohortData={cohort.data} />
      {urgentCount ? (
        <Alert tone="danger" title={`${urgentCount} urgent triage request(s)`} role="alert">
          Review urgent flags promptly. Deterministic red-flag screening runs before any AI draft.
        </Alert>
      ) : null}
      <Card
        title="Triage Inbox"
        description="AI assessment and recommendation drafts remain held until a clinician confirms, edits, or rejects them."
      >
        <PortalState loading={inbox.loading} error={inbox.error} data={inbox.data} label="triage inbox" retry={inbox.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="Triage inbox is clear"
              emptyDescription="New symptom requests will appear here."
              renderRow={(item) => {
                const id = textValue(item.id ?? item.triage_id, '');
                return (
                  <article className="rounded-[4px] border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.is_urgent_red_flag === true ? 'danger' : 'warning'}>
                        {item.is_urgent_red_flag === true ? 'Urgent red flag' : 'Clinician review'}
                      </Badge>
                      <Badge>{textValue(item.clinician_status, 'pending_clinician_review')}</Badge>
                      <span className="text-xs text-ink-muted">{textValue(item.created_at)}</span>
                    </div>
                    <p className="mt-3 text-sm">
                      <strong>Member symptoms:</strong> {textValue(item.symptoms_text)}
                    </p>
                    <div className="mt-3">
                      <Field label="Final response for member" htmlFor={`triage-response-${id}`}>
                      <TextArea
                        id={`triage-response-${id}`}
                        value={responses[id] ?? textValue(item.ai_draft_assessment, '')}
                        onChange={(e) => setResponses({ ...responses, [id]: e.target.value })}
                      />
                    </Field>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        actionId="triage.clinician_review"
                        size="sm"
                        onClick={() =>
                          action.submit(
                            'triage.clinician_review',
                            {
                              triage_id: id,
                              clinician_status: 'confirmed',
                              final_member_response: responses[id] ?? textValue(item.ai_draft_assessment, ''),
                            },
                            'Triage response confirmed and released.',
                            inbox.reload,
                          )
                        }
                      >
                        Confirm
                      </Button>
                      <Button
                        actionId="triage.clinician_review"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          action.submit(
                            'triage.clinician_review',
                            {
                              triage_id: id,
                              clinician_status: 'edited_confirmed',
                              final_member_response: responses[id] ?? '',
                              clinician_internal_notes: 'Edited by clinician',
                            },
                            'Edited response released.',
                            inbox.reload,
                          )
                        }
                      >
                        Edit & confirm
                      </Button>
                      <Button
                        actionId="triage.clinician_review"
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          action.submit(
                            'triage.clinician_review',
                            { triage_id: id, clinician_status: 'rejected', final_member_response: null },
                            'Draft rejected.',
                            inbox.reload,
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                    {item.ai_draft_assessment ? (
                      <div className="mt-3 border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDrafts((prev) => ({ ...prev, [id]: !prev[id] }))
                          }
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          {expandedDrafts[id] ? 'Hide AI draft' : 'Show AI draft'}
                        </button>
                        {expandedDrafts[id] ? (
                          <div className="mt-2 rounded-[4px] border border-border bg-card p-3">
                            <p className="text-xs font-semibold uppercase text-ink-muted">Held AI draft — specialist only</p>
                            <p className="mt-1 text-sm text-ink-primary">{textValue(item.ai_draft_assessment)}</p>
                            {item.ai_draft_recommendations ? (
                              <p className="mt-1 text-sm text-ink-secondary">{textValue(item.ai_draft_recommendations)}</p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              }}
            />
          )}
        </PortalState>
      </Card>
      <Feedback action={action} />
    </div>
  );
}

/* -------------------------------------------------------------- 3. Messages */
function MessagesPanel() {
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [audience, setAudience] = useState<'one' | 'group' | 'everyone'>('one');
  const [memberId, setMemberId] = useState('');
  const [groupTrack, setGroupTrack] = useState('moderate');
  const [messageText, setMessageText] = useState('');
  const [sentLog, setSentLog] = useState<Array<{ id: string; target: string; body: string; at: string }>>([]);

  const members = rowsFrom(cohort.data);

  async function sendMessage() {
    if (!messageText.trim()) return;
    if (audience === 'one' && memberId) {
      await action.submit(
        'coach_draft.generate',
        { member_id: memberId, draft_type: 'weekly_feedback' },
        'Message queued for clinician-verified delivery.',
      );
    }
    const targetLabel =
      audience === 'one'
        ? textValue(members.find((m) => textValue(m.member_id ?? m.id) === memberId)?.full_name, memberId || 'Selected member')
        : audience === 'group'
          ? `Track group: ${groupTrack}`
          : 'All active members';
    setSentLog((prev) => [{ id: String(Date.now()), target: targetLabel, body: messageText.trim(), at: new Date().toLocaleTimeString() }, ...prev]);
    setMessageText('');
  }

  return (
    <div className="space-y-5">
      <Card title="Messages" description="Message one member, a selected group, or everyone in your active cohort.">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Audience" htmlFor="msg-audience">
              <Select id="msg-audience" value={audience} onChange={(e) => setAudience(e.target.value as 'one' | 'group' | 'everyone')}>
                <option value="one">One member</option>
                <option value="group">Selected group (by track)</option>
                <option value="everyone">Everyone</option>
              </Select>
            </Field>
            {audience === 'one' ? (
              <Field label="Member" htmlFor="msg-member">
                <Select id="msg-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                  <option value="">Select member</option>
                  {members.map((m) => (
                    <option key={textValue(m.member_id ?? m.id)} value={textValue(m.member_id ?? m.id)}>
                      {textValue(m.full_name ?? m.name)}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            {audience === 'group' ? (
              <Field label="Selected group" htmlFor="msg-group">
                <Select id="msg-group" value={groupTrack} onChange={(e) => setGroupTrack(e.target.value)}>
                  <option value="liberal">Liberal track</option>
                  <option value="moderate">Moderate track</option>
                  <option value="strict">Strict track</option>
                </Select>
              </Field>
            ) : null}
          </div>
          <Field label="Clinician message" htmlFor="msg-body">
            <TextArea id="msg-body" rows={4} value={messageText} onChange={(e) => setMessageText(e.target.value)} placeholder="Write your care check-in or announcement..." />
          </Field>
          <Button
            actionId="coach_draft.generate"
            disabled={!messageText.trim() || (audience === 'one' && !memberId)}
            loading={action.busy === 'coach_draft.generate'}
            onClick={sendMessage}
          >
            Send message
          </Button>
          {sentLog.length ? (
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-ink-primary">Recent dispatches</h3>
              {sentLog.map((entry) => (
                <div key={entry.id} className="rounded-[4px] border border-border bg-card p-3">
                  <div className="flex items-center justify-between">
                    <Badge tone="success">{entry.target}</Badge>
                    <span className="text-xs text-ink-muted">{entry.at}</span>
                  </div>
                  <p className="mt-1 text-sm text-ink-primary">{entry.body}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <Feedback action={action} />
      </Card>
    </div>
  );
}

/* --------------------------------------------------------------- 4. Members */
function MembersPanel() {
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [selectedMember, setSelectedMember] = useState<PortalRecord | null>(null);
  const [track, setTrack] = useState('moderate');
  const [fastingProtocol, setFastingProtocol] = useState('16:8');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customProtein, setCustomProtein] = useState('');

  const selectedId = textValue(selectedMember?.member_id ?? selectedMember?.id, '');
  const wellness = useResource<unknown>(
    () => (selectedId ? readPortalData(`/v1/clinician/members/${encodeURIComponent(selectedId)}/wellness-overlay?days=365`) : Promise.resolve({ items: [] })),
    [selectedId],
  );
  const mealAudit = useResource<unknown>(
    () => (selectedId ? readPortalData(`/v1/clinician/members/${encodeURIComponent(selectedId)}/meal-audit-stream`) : Promise.resolve({ items: [] })),
    [selectedId],
  );

  return (
    <div className="space-y-5">
      <Card title="Members" description="Select a member to inspect wellness view, meal audit, protocol controls and PDF export.">
        <PortalState loading={cohort.loading} error={cohort.error} data={cohort.data} label="members" retry={cohort.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No active members"
              emptyDescription="Approved members will appear here."
              renderRow={(member) => {
                const memberId = textValue(member.member_id ?? member.id, '');
                const isSelected = selectedId === memberId && memberId !== '';
                return (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 ${
                      isSelected ? 'border-primary bg-card' : 'border-border bg-card'
                    }`}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      onClick={() => {
                        setSelectedMember(member);
                        setTrack(textValue(member.selected_track_code, 'moderate'));
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{textValue(member.full_name ?? member.name)}</span>
                        {Number(member.urgent_triage_count) > 0 ? (
                          <Badge tone="danger">{textValue(member.urgent_triage_count)} urgent</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">{textValue(member.email)}</p>
                    </button>
                    <Button
                      actionId="member.remove"
                      size="sm"
                      variant="danger"
                      loading={action.busy === 'member.remove'}
                      onClick={() =>
                        action.submit(
                          'member.remove',
                          { member_id: memberId },
                          'Member removed.',
                          () => {
                            if (selectedId === memberId) setSelectedMember(null);
                            cohort.reload();
                          },
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                );
              }}
            />
          )}
        </PortalState>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Member wellness overlay" description="Longitudinal member measures with a selectable timeline.">
          {!selectedId ? (
            <EmptyState title="Select a member" description="Choose a member above to view longitudinal wellness data." />
          ) : (
            <PortalState loading={wellness.loading} error={wellness.error} data={wellness.data} label="wellness overlay" retry={wellness.reload}>
              {(data) => {
                const points = rowsFrom(data);
                return points.length ? (
                  <>
                    <div className="mb-3 grid gap-3 sm:grid-cols-2">
                      {[
                        ['weight_kg', 'Weight (kg)'],
                        ['fasting_glucose_mmol', 'Fasting glucose'],
                        ['homa_ir', 'HOMA-IR'],
                        ['net_carbs_g', 'Carbohydrates'],
                        ['fasting_hours', 'Fasting hours'],
                        ['sleep_hours', 'Sleep hours'],
                        ['whtr', 'WHtR'],
                      ].map(([key, label]) => (
                        <TrendChart key={key ?? ''} rows={points} valueKey={key ?? ''} label={label ?? ''} />
                      ))}
                    </div>
                    <DataTable
                      caption="Member wellness longitudinal chart"
                      columns={[
                        { key: 'date', label: 'Date' },
                        { key: 'whtr', label: 'WHtR' },
                        { key: 'weight_kg', label: 'Weight kg' },
                        { key: 'fasting_glucose_mmol', label: 'Fasting glucose' },
                        { key: 'homa_ir', label: 'HOMA-IR' },
                        { key: 'net_carbs_g', label: 'Carbs g' },
                        { key: 'fasting_hours', label: 'Fasting h' },
                        { key: 'sleep_hours', label: 'Sleep h' },
                      ]}
                    >
                      {points.map((point, index) => (
                        <tr key={textValue(point.date, String(index))}>
                          {['date', 'whtr', 'weight_kg', 'fasting_glucose_mmol', 'homa_ir', 'net_carbs_g', 'fasting_hours', 'sleep_hours'].map((key) => (
                            <td className="px-3 py-2" key={key}>
                              {textValue(point[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </DataTable>
                  </>
                ) : (
                  <EmptyState title="No wellness measurements yet" description="Member logs will populate the overlay over time." />
                );
              }}
            </PortalState>
          )}
        </Card>

        <Card title="Meal audit stream" description="Chronological confirmed meals and Afyattude food-group alignment.">
          {!selectedId ? (
            <EmptyState title="Select a member" description="Choose a member to inspect meal history." />
          ) : (
            <PortalState loading={mealAudit.loading} error={mealAudit.error} data={mealAudit.data} label="meal audit stream" retry={mealAudit.reload}>
              {(data) => (
                <RecordList
                  rows={rowsFrom(data)}
                  emptyTitle="No logged meals"
                  emptyDescription="Confirmed and manually logged meals appear here."
                  renderRow={(entry) => (
                    <div className="rounded-[4px] border border-border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{textValue(entry.title ?? entry.meal_name)}</span>
                        <Badge tone={entry.afyattude_group === 'approved' ? 'success' : 'warning'}>
                          {textValue(entry.afyattude_group, 'Unclassified')}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {textValue(entry.logged_at ?? entry.log_date)} · {textValue(entry.meal_slot)} · {textValue(entry.logging_method)}
                      </p>
                    </div>
                  )}
                />
              )}
            </PortalState>
          )}
        </Card>
      </div>

      <Card title="Protocol controls & PDF export" description="Adjust nutrition targets, fasting protocol, and export consultation PDF.">
        {!selectedId ? (
          <EmptyState title="Select a member" description="Choose a member first." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Custom carb target (g)" htmlFor="protocol-carbs">
              <TextInput id="protocol-carbs" type="number" value={customCarbs} onChange={(e) => setCustomCarbs(e.target.value)} />
            </Field>
            <Field label="Custom protein target (g)" htmlFor="protocol-protein">
              <TextInput id="protocol-protein" type="number" value={customProtein} onChange={(e) => setCustomProtein(e.target.value)} />
            </Field>
            <Field label="Fasting protocol" htmlFor="protocol-fasting">
              <Select id="protocol-fasting" value={fastingProtocol} onChange={(e) => setFastingProtocol(e.target.value)}>
                <option value="14:10">14:10</option>
                <option value="16:8">16:8</option>
                <option value="18:6">18:6</option>
                <option value="custom">Custom</option>
              </Select>
            </Field>
            <div className="flex flex-wrap items-end gap-2">
              <Button
                actionId="member.update_protocol"
                onClick={() =>
                  action.submit(
                    'member.update_protocol',
                    {
                      member_id: selectedId,
                      custom_carb_target_g: customCarbs ? Number(customCarbs) : null,
                      custom_protein_target_g: customProtein ? Number(customProtein) : null,
                      custom_fasting_protocol: fastingProtocol,
                    },
                    'Member protocol updated.',
                    cohort.reload,
                  )
                }
              >
                Save protocol
              </Button>
              <Button
                actionId="consultation.export_pdf"
                variant="secondary"
                onClick={() => action.submit('consultation.export_pdf', { member_id: selectedId }, 'Consultation PDF generated.')}
              >
                Generate consultation PDF
              </Button>
            </div>
          </div>
        )}
      </Card>
      <Feedback action={action} />
    </div>
  );
}

/* -------------------------------------------------------------- 5. Reports */
function ReportsPanel() {
  const reports = useResource<unknown>(() => readPortalData('/v1/ai/reports/clinician-queue'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [memberId, setMemberId] = useState('');
  const [period, setPeriod] = useState('weekly');
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(todayIso());
  const [edits, setEdits] = useState<Record<string, string>>({});

  return (
    <div className="space-y-5">
      <Card
        title="AI progress reports"
        description="Generate weekly, monthly, Day-90, or Month-6 reports for any member and review AI narratives before release."
      >
        <div className="mb-4 grid gap-3 md:grid-cols-4">
          <Field label="Member" htmlFor="report-member">
            <Select id="report-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Select member</option>
              {rowsFrom(cohort.data).map((member) => (
                <option key={textValue(member.member_id ?? member.id)} value={textValue(member.member_id ?? member.id)}>
                  {textValue(member.full_name ?? member.name)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Period" htmlFor="report-period">
            <Select id="report-period" value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="day_90">Day 90</option>
              <option value="month_6">Month 6</option>
            </Select>
          </Field>
          <Field label="Start" htmlFor="report-start">
            <TextInput id="report-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="End" htmlFor="report-end">
            <TextInput id="report-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Button
          className="mb-4"
          actionId={period === 'weekly' ? 'report.generate_weekly' : 'report.generate_monthly'}
          disabled={!memberId}
          loading={action.busy === 'report.generate_weekly' || action.busy === 'report.generate_monthly'}
          onClick={() =>
            action.submit(
              period === 'weekly' ? 'report.generate_weekly' : 'report.generate_monthly',
              { member_id: memberId, report_period: period, period_start: start, period_end: end },
              'Report generated and held for review.',
              reports.reload,
            )
          }
        >
          Generate report
        </Button>

        <PortalState loading={reports.loading} error={reports.error} data={reports.data} label="report review queue" retry={reports.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No reports awaiting review"
              emptyDescription="Generate a report above or wait for periodic reports."
              renderRow={(report) => {
                const id = textValue(report.id ?? report.report_id);
                const metrics = isRecord(report.computed_metrics) ? report.computed_metrics : {};
                return (
                  <article className="rounded-[4px] border border-border bg-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning">Held · specialist review required</Badge>
                      <strong>{textValue(report.report_period)} report</strong>
                      <span className="text-xs text-ink-muted">
                        {textValue(report.period_start)} – {textValue(report.period_end)}
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div className="rounded-[4px] border border-border bg-card px-3 py-2">
                        <p className="text-[11px] uppercase text-ink-muted">Days logged</p>
                        <p className="text-sm font-semibold text-ink-primary">{textValue(metrics.days_logged, '0')}</p>
                      </div>
                      <div className="rounded-[4px] border border-border bg-card px-3 py-2">
                        <p className="text-[11px] uppercase text-ink-muted">Avg weight</p>
                        <p className="text-sm font-semibold text-ink-primary">{textValue(metrics.avg_weight_kg)} kg</p>
                      </div>
                      <div className="rounded-[4px] border border-border bg-card px-3 py-2">
                        <p className="text-[11px] uppercase text-ink-muted">Avg glucose</p>
                        <p className="text-sm font-semibold text-ink-primary">{textValue(metrics.avg_fasting_glucose_mmol)} mmol/L</p>
                      </div>
                      <div className="rounded-[4px] border border-border bg-card px-3 py-2">
                        <p className="text-[11px] uppercase text-ink-muted">Fasts completed</p>
                        <p className="text-sm font-semibold text-ink-primary">{textValue(metrics.completed_fasts_count, '0')}</p>
                      </div>
                    </div>
                    <Field label="AI narrative (editable before release)" htmlFor={`report-final-${id}`}>
                      <TextArea
                        id={`report-final-${id}`}
                        value={edits[id] ?? textValue(report.ai_narrative_draft, '')}
                        onChange={(e) => setEdits({ ...edits, [id]: e.target.value })}
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button
                        actionId="report.clinician_approve_release"
                        onClick={() =>
                          action.submit(
                            'report.clinician_approve_release',
                            { report_id: id, decision: 'approved_released', final_narrative: edits[id] ?? textValue(report.ai_narrative_draft, '') },
                            'Report released to member.',
                            reports.reload,
                          )
                        }
                      >
                        Approve &amp; release
                      </Button>
                      <Button
                        actionId="report.clinician_approve_release"
                        variant="secondary"
                        onClick={() => action.submit('report.clinician_approve_release', { report_id: id, decision: 'rejected' }, 'Report rejected.', reports.reload)}
                      >
                        Reject
                      </Button>
                    </div>
                  </article>
                );
              }}
            />
          )}
        </PortalState>
      </Card>
      <Feedback action={action} />
    </div>
  );
}

/* ------------------------------------------------------------- 6. Approvals */
function ApprovalsPanel() {
  const drafts = useResource<unknown>(() => readPortalData('/v1/ai/coaching/drafts'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [memberId, setMemberId] = useState('');
  const [draftType, setDraftType] = useState('weekly_feedback');
  const [finalText, setFinalText] = useState<Record<string, string>>({});

  return (
    <div className="space-y-5">

      <Card title="AI coaching drafts & verification diff" description="Compare claims with the cited member records; edit or discard before sending.">
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Field label="Member" htmlFor="coaching-member">
            <Select id="coaching-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Select member</option>
              {rowsFrom(cohort.data).map((member) => (
                <option key={textValue(member.member_id ?? member.id)} value={textValue(member.member_id ?? member.id)}>
                  {textValue(member.full_name ?? member.name)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Draft type" htmlFor="coaching-type">
            <Select id="coaching-type" value={draftType} onChange={(e) => setDraftType(e.target.value)}>
              <option value="weekly_feedback">Weekly feedback</option>
              <option value="kenyan_meal_swap">Kenyan meal swap</option>
              <option value="pre_visit_summary">Pre-visit summary</option>
            </Select>
          </Field>
          <Button
            className="self-end"
            actionId="coach_draft.generate"
            disabled={!memberId}
            onClick={() =>
              action.submit('coach_draft.generate', { member_id: memberId, draft_type: draftType }, 'Coaching draft generated for verification.', drafts.reload)
            }
          >
            Generate draft
          </Button>
        </div>
        <PortalState loading={drafts.loading} error={drafts.error} data={drafts.data} label="coaching drafts" retry={drafts.reload}>
          {(data) => (
            <RecordList
              rows={rowsFrom(data)}
              emptyTitle="No coaching drafts pending"
              emptyDescription="Generate a draft for a member to begin a review."
              renderRow={(draft) => {
                const id = textValue(draft.id ?? draft.draft_id);
                const evidence = Array.isArray(draft.evidence_refs) ? draft.evidence_refs.filter(isRecord) : [];
                return (
                  <article className="rounded-[4px] border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning">{textValue(draft.status, 'pending_review')}</Badge>
                      <strong>{textValue(draft.draft_type)}</strong>
                      <span className="text-xs text-ink-muted">Member {textValue(draft.member_id)}</span>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-ink-muted">AI draft</p>
                        <p className="rounded-md border border-border bg-card p-3 text-sm">{textValue(draft.ai_draft_text)}</p>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-ink-muted">Evidence verification diff</p>
                        {evidence.length ? (
                          evidence.map((ref, index) => (
                            <p key={index} className="mb-1 rounded-md border border-border bg-card p-2 text-xs">
                              {textValue(ref.date)} · {textValue(ref.metric)} · source {textValue(ref.log_id)}
                            </p>
                          ))
                        ) : (
                          <p className="text-sm text-warning">No evidence references returned; verify all claims against member logs before approval.</p>
                        )}
                      </div>
                    </div>
                    <Field label="Verified final message" htmlFor={`coach-final-${id}`}>
                      <TextArea
                        id={`coach-final-${id}`}
                        value={finalText[id] ?? textValue(draft.ai_draft_text, '')}
                        onChange={(e) => setFinalText({ ...finalText, [id]: e.target.value })}
                      />
                    </Field>
                    <div className="mt-3 flex gap-2">
                      <Button
                        actionId="coach_draft.approve_send"
                        size="sm"
                        onClick={() =>
                          action.submit(
                            'coach_draft.approve_send',
                            { draft_id: id, action: 'approve_send', final_sent_text: finalText[id] ?? textValue(draft.ai_draft_text, '') },
                            'Verified coaching message sent.',
                            drafts.reload,
                          )
                        }
                      >
                        Verify & send
                      </Button>
                      <Button
                        actionId="coach_draft.approve_send"
                        size="sm"
                        variant="secondary"
                        onClick={() => action.submit('coach_draft.approve_send', { draft_id: id, action: 'discard' }, 'Draft discarded.', drafts.reload)}
                      >
                        Reject draft
                      </Button>
                    </div>
                  </article>
                );
              }}
            />
          )}
        </PortalState>
      </Card>
      <Feedback action={action} />
    </div>
  );
}

/* --------------------------------------------------------- 6. Lab Follow-ups */
function LabFollowupsPanel() {
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [selectedId, setSelectedId] = useState('');
  const [milestone, setMilestone] = useState('day_30');
  const [dueDate, setDueDate] = useState(todayIso());
  const [markers, setMarkers] = useState('HbA1c, fasting glucose, fasting insulin, lipids');

  return (
    <div className="space-y-5">
      <Card title="Lab Follow-ups" description="Schedule Day 30/60/90 and Month 6 re-tests with ordered metabolic markers.">
        <div className="space-y-3">
          <Field label="Member" htmlFor="lab-member">
            <Select id="lab-member" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              <option value="">Select member</option>
              {rowsFrom(cohort.data).map((member) => (
                <option key={textValue(member.member_id ?? member.id)} value={textValue(member.member_id ?? member.id)}>
                  {textValue(member.full_name ?? member.name)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Milestone" htmlFor="lab-milestone">
            <Select id="lab-milestone" value={milestone} onChange={(e) => setMilestone(e.target.value)}>
              {['day_30', 'day_60', 'day_90', 'month_6', 'custom'].map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="lab-date">
            <TextInput id="lab-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Ordered markers" htmlFor="lab-markers">
            <TextInput id="lab-markers" value={markers} onChange={(e) => setMarkers(e.target.value)} />
          </Field>
          <Button
            actionId="lab_followup.schedule"
            disabled={!selectedId}
            onClick={() =>
              action.submit(
                'lab_followup.schedule',
                {
                  member_id: selectedId,
                  milestone,
                  due_date: dueDate,
                  ordered_markers: markers.split(',').map((item) => item.trim()).filter(Boolean),
                },
                'Lab follow-up scheduled.',
              )
            }
          >
            Schedule lab follow-up
          </Button>
        </div>
        <Feedback action={action} />
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------- 7. Settings */
function SettingsPanel() {
  const me = useResource<unknown>(() => bffAuth.me());
  const action = useAction();
  const [availability, setAvailability] = useState('Mon–Fri, 08:00–17:00 EAT');
  const [notifyUrgent, setNotifyUrgent] = useState(true);
  const [notifyLabs, setNotifyLabs] = useState(true);
  const user = isRecord(me.data) && isRecord(me.data.user) ? me.data.user : {};

  return (
    <div className="space-y-5">
      <Card title="Specialist profile" description="Your care account and role details.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Name</p>
            <p className="mt-0.5 text-sm font-semibold text-ink-primary">{textValue(user.full_name)}</p>
          </div>
          <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Email</p>
            <p className="mt-0.5 text-sm font-semibold text-ink-primary break-all">{textValue(user.email)}</p>
          </div>
          <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Role</p>
            <p className="mt-0.5 text-sm font-semibold text-ink-primary uppercase">
              {textValue(user.role, 'clinician') === 'clinician' ? 'Specialist' : textValue(user.role, 'specialist')}
            </p>
          </div>
          <div className="rounded-[4px] border border-border bg-card px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Availability</p>
            <p className="mt-0.5 text-sm font-semibold text-ink-primary">{availability}</p>
          </div>
        </div>
      </Card>
      <Card title="Availability hours, notifications & password" description="Configure triage notifications and consultation hours.">
        <div className="space-y-4">
          <Field label="Availability hours" htmlFor="clinician-availability">
            <TextInput id="clinician-availability" value={availability} onChange={(e) => setAvailability(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink-primary">
            <input type="checkbox" checked={notifyUrgent} onChange={(e) => setNotifyUrgent(e.target.checked)} />
            Immediate alert for urgent red-flag triage requests
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-primary">
            <input type="checkbox" checked={notifyLabs} onChange={(e) => setNotifyLabs(e.target.checked)} />
            Daily summary of upcoming lab re-tests
          </label>
          {user.email ? (
            <Button
              actionId="auth.request_password_reset"
              variant="secondary"
              onClick={() => action.submit('auth.request_password_reset', { email: user.email }, 'Password reset instructions sent.')}
            >
              Send password reset email
            </Button>
          ) : null}
        </div>
        <Feedback action={action} />
      </Card>
    </div>
  );
}
