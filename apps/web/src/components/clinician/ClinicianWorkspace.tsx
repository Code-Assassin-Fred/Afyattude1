'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Field, Select, StatTile, Tabs, TextArea, TextInput } from '@/components/ui';
import { PortalState, RecordList, TrendChart } from '@/components/PortalStates';
import { errorMessage, isRecord, PortalRecord, readPortalData, rowsFrom, runPortalAction, textValue, todayIso } from '@/lib/portal';
import { useResource } from '@/components/clinician/shared';

type Section = 'cohort' | 'triage' | 'coaching' | 'reports';
const ROUTES = [
  { id: 'cohort', label: 'Enrollment & cohort' },
  { id: 'triage', label: 'Triage inbox' },
  { id: 'coaching', label: 'Coaching drafts' },
  { id: 'reports', label: 'Report review' },
] as const;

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

export default function ClinicianWorkspace({ section = 'cohort' }: { section?: Section }) {
  return <div className="space-y-5">
    <Tabs tabs={ROUTES} value={section} label="Clinician workspace sections" onChange={(id) => { if (typeof window !== 'undefined') window.location.href = id === 'cohort' ? '/clinician' : `/clinician/${id}`; }} />
    {section === 'cohort' ? <CohortPanel /> : null}
    {section === 'triage' ? <TriagePanel /> : null}
    {section === 'coaching' ? <CoachingPanel /> : null}
    {section === 'reports' ? <ReportsPanel /> : null}
  </div>;
}

function CohortPanel() {
  const pending = useResource<unknown>(() => readPortalData('/v1/enrollment/pending'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [selectedMember, setSelectedMember] = useState<PortalRecord | null>(null);
  const [notes, setNotes] = useState('');
  const [track, setTrack] = useState('moderate');
  const [fastingProtocol, setFastingProtocol] = useState('16:8');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [milestone, setMilestone] = useState('day_30');
  const [dueDate, setDueDate] = useState(todayIso());
  const [markers, setMarkers] = useState('HbA1c, fasting glucose, fasting insulin, lipids');
  const people = rowsFrom(cohort.data);
  const enrolled = rowsFrom(pending.data);
  const selectedId = textValue(selectedMember?.member_id ?? selectedMember?.id, '');
  const wellness = useResource<unknown>(() => selectedId ? readPortalData(`/v1/clinician/members/${encodeURIComponent(selectedId)}/wellness-overlay?days=90`) : Promise.resolve({ items: [] }), [selectedId]);
  const mealAudit = useResource<unknown>(() => selectedId ? readPortalData(`/v1/clinician/members/${encodeURIComponent(selectedId)}/meal-audit-stream`) : Promise.resolve({ items: [] }), [selectedId]);
  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile label="Enrollment queue" value={pending.loading ? '…' : enrolled.length} tone="warning" />
      <StatTile label="Risk-flagged cohort" value={cohort.loading ? '…' : people.length} tone="danger" />
      <StatTile label="Selected member" value={selectedMember ? textValue(selectedMember.full_name ?? selectedMember.name) : 'None'} />
      <StatTile label="Review priorities" value="Symptoms · check-ins · labs" />
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Enrollment approval queue" description="Review baseline enrollment before granting access to daily member features.">
        <PortalState loading={pending.loading} error={pending.error} data={pending.data} label="pending enrollments" retry={pending.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="Enrollment queue is clear" emptyDescription="New baseline submissions will appear here." renderRow={(member) => <article className="rounded-md border border-border bg-surface p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{textValue(member.full_name ?? member.name, 'Member')}</p><p className="text-xs text-ink-secondary">{textValue(member.email)} · {textValue(member.enrollment_status, 'Pending')}</p></div><Badge tone="warning">Approval required</Badge></div><label className="mt-2 block text-xs font-medium text-ink-secondary">Track<select className="mt-1 h-10 w-full rounded-md border border-border-strong bg-card px-3 text-sm" value={track} onChange={(e) => setTrack(e.target.value)}><option value="liberal">Liberal</option><option value="moderate">Moderate</option><option value="strict">Strict</option></select></label><TextArea className="mt-2" aria-label="Clinician enrollment notes" placeholder="Review notes" value={notes} onChange={(e) => setNotes(e.target.value)} /><div className="mt-2 flex gap-2"><Button actionId="enrollment.approve" size="sm" loading={action.busy === 'enrollment.approve'} onClick={() => action.submit('enrollment.approve', { member_id: textValue(member.member_id ?? member.id), selected_track_code: track, clinician_review_notes: notes }, 'Enrollment approved.', pending.reload)}>Approve</Button><Button actionId="enrollment.request_changes" size="sm" variant="secondary" onClick={() => action.submit('enrollment.request_changes', { member_id: textValue(member.member_id ?? member.id), clinician_review_notes: notes }, 'Changes requested.', pending.reload)}>Request changes</Button></div></article>} />}</PortalState>
      </Card>
      <Card title="Risk-flagged cohort" description="Prioritized by rising glucose, missed check-ins, severe symptoms, high stress and due labs.">
        <PortalState loading={cohort.loading} error={cohort.error} data={cohort.data} label="risk cohort" retry={cohort.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No risk flags currently" emptyDescription="Members requiring clinician attention will be prioritized here." renderRow={(member) => <button type="button" className="w-full rounded-md border border-border bg-surface p-3 text-left hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => { setSelectedMember(member); setTrack(textValue(member.selected_track_code, 'moderate')); }}><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{textValue(member.full_name ?? member.name)}</span><Badge tone={Number(member.urgent_triage_count) > 0 ? 'danger' : Number(member.highest_risk_count) > 0 ? 'warning' : 'neutral'}>{Number(member.urgent_triage_count) > 0 ? `${textValue(member.urgent_triage_count)} urgent` : `${textValue(member.highest_risk_count, '0')} high-risk marker(s)`}</Badge></div><p className="mt-1 text-xs text-ink-secondary">{textValue(member.days_since_last_log, '—')} day(s) since last log · track {textValue(member.selected_track_code)} · {textValue(member.email)}</p></button>} />}</PortalState>
      </Card>
    </div>
    <Feedback action={action} />
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Member wellness overlay" description="Longitudinal member measures with a selectable timeline.">
        {!selectedId ? <EmptyState title="Select a member" description="Choose a member in the risk cohort to view longitudinal wellness data." /> : <PortalState loading={wellness.loading} error={wellness.error} data={wellness.data} label="wellness overlay" retry={wellness.reload}>{(data) => {
          const points = rowsFrom(data);
          return points.length ? <><div className="mb-3 grid gap-3 sm:grid-cols-2">{[['weight_kg', 'Weight (kg)'], ['fasting_glucose_mmol', 'Fasting glucose'], ['homa_ir', 'HOMA-IR'], ['net_carbs_g', 'Carbohydrates'], ['fasting_hours', 'Fasting hours'], ['sleep_hours', 'Sleep hours'], ['whtr', 'WHtR']].map(([key, label]) => <TrendChart key={key ?? ''} rows={points} valueKey={key ?? ''} label={label ?? ''} />)}</div><DataTable caption="Member wellness longitudinal chart" columns={[{ key: 'date', label: 'Date' }, { key: 'whtr', label: 'WHtR' }, { key: 'weight_kg', label: 'Weight kg' }, { key: 'fasting_glucose_mmol', label: 'Fasting glucose' }, { key: 'homa_ir', label: 'HOMA-IR' }, { key: 'net_carbs_g', label: 'Carbs g' }, { key: 'fasting_hours', label: 'Fasting h' }, { key: 'sleep_hours', label: 'Sleep h' }]}>{points.map((point, index) => <tr key={textValue(point.date, String(index))}>{['date', 'whtr', 'weight_kg', 'fasting_glucose_mmol', 'homa_ir', 'net_carbs_g', 'fasting_hours', 'sleep_hours'].map((key) => <td className="px-3 py-2" key={key}>{textValue(point[key])}</td>)}</tr>)}</DataTable></> : <EmptyState title="No wellness measurements yet" description="Member logs will populate the overlay over time." />;
        }}</PortalState>}
      </Card>
      <Card title="Meal audit stream" description="Chronological confirmed meals and Afyattude food-group alignment.">
        {!selectedId ? <EmptyState title="Select a member" description="Choose a member to inspect meal history." /> : <PortalState loading={mealAudit.loading} error={mealAudit.error} data={mealAudit.data} label="meal audit stream" retry={mealAudit.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No logged meals" emptyDescription="Confirmed and manually logged meals appear here." renderRow={(entry) => <div className="rounded-md border border-border bg-surface p-3"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{textValue(entry.title ?? entry.meal_name)}</span><Badge tone={entry.afyattude_group === 'approved' ? 'success' : 'warning'}>{textValue(entry.afyattude_group, 'Unclassified')}</Badge></div><p className="mt-1 text-xs text-ink-secondary">{textValue(entry.logged_at ?? entry.log_date)} · {textValue(entry.meal_slot)} · {textValue(entry.logging_method)}</p></div>} />}</PortalState>}
      </Card>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Protocol & targets" description="Adjust the care track and individual nutrition targets.">
        {!selectedId ? <EmptyState title="Select a member" description="Choose a risk-cohort member first." /> : <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Meal track" htmlFor="protocol-track"><Select id="protocol-track" value={track} onChange={(e) => setTrack(e.target.value)}><option value="liberal">Liberal</option><option value="moderate">Moderate</option><option value="strict">Strict</option></Select></Field>
          <Field label="Custom carb target (g)" htmlFor="protocol-carbs"><TextInput id="protocol-carbs" type="number" value={customCarbs} onChange={(e) => setCustomCarbs(e.target.value)} /></Field>
          <Field label="Custom protein target (g)" htmlFor="protocol-protein"><TextInput id="protocol-protein" type="number" value={customProtein} onChange={(e) => setCustomProtein(e.target.value)} /></Field>
          <Field label="Fasting protocol" htmlFor="protocol-fasting"><Select id="protocol-fasting" value={fastingProtocol} onChange={(e) => setFastingProtocol(e.target.value)}><option value="14:10">14:10</option><option value="16:8">16:8</option><option value="18:6">18:6</option><option value="custom">Custom</option></Select></Field>
          <Button actionId="member.update_protocol" onClick={() => action.submit('member.update_protocol', { member_id: selectedId, selected_track_code: track, custom_carb_target_g: customCarbs ? Number(customCarbs) : null, custom_protein_target_g: customProtein ? Number(customProtein) : null, custom_fasting_protocol: fastingProtocol }, 'Member protocol updated.', cohort.reload)}>Save protocol</Button>
          <Button actionId="consultation.export_pdf" variant="secondary" onClick={() => action.submit('consultation.export_pdf', { member_id: selectedId }, 'Consultation PDF generated.')}>Generate consultation PDF</Button>
        </div>}
      </Card>
      <Card title="Lab follow-up" description="Schedule Day 30/60/90 and Month 6 retests with markers.">
        {!selectedId ? <EmptyState title="Select a member" description="Choose a member first to schedule labs." /> : <div className="space-y-3">
          <Field label="Milestone" htmlFor="lab-milestone"><Select id="lab-milestone" value={milestone} onChange={(e) => setMilestone(e.target.value)}>{['day_30', 'day_60', 'day_90', 'month_6', 'custom'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</Select></Field>
          <Field label="Due date" htmlFor="lab-date"><TextInput id="lab-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          <Field label="Ordered markers" htmlFor="lab-markers"><TextInput id="lab-markers" value={markers} onChange={(e) => setMarkers(e.target.value)} /></Field>
          <Button actionId="lab_followup.schedule" onClick={() => action.submit('lab_followup.schedule', { member_id: selectedId, milestone, due_date: dueDate, ordered_markers: markers.split(',').map((item) => item.trim()).filter(Boolean) }, 'Lab follow-up scheduled.')}>Schedule lab follow-up</Button>
        </div>}
      </Card>
    </div>
    <Feedback action={action} />
  </div>;
}

function TriagePanel() {
  const inbox = useResource<unknown>(() => readPortalData('/v1/ai/triage/clinician-inbox'));
  const action = useAction();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const items = rowsFrom(inbox.data);
  const urgentCount = items.filter((item) => item.is_urgent_red_flag === true).length;
  return <div className="space-y-5">
    {urgentCount ? <Alert tone="danger" title={`${urgentCount} urgent triage request(s)`} role="alert">Review urgent flags promptly. Deterministic red-flag screening runs before any AI draft.</Alert> : null}
    <Card title="Clinician triage inbox" description="AI assessment and recommendation drafts remain held until a clinician confirms, edits, or rejects them.">
      <PortalState loading={inbox.loading} error={inbox.error} data={inbox.data} label="triage inbox" retry={inbox.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="Triage inbox is clear" emptyDescription="New symptom requests will appear here." renderRow={(item) => {
        const id = textValue(item.id ?? item.triage_id, '');
        return <article className="rounded-md border border-border bg-surface p-4"><div className="flex flex-wrap items-center gap-2"><Badge tone={item.is_urgent_red_flag === true ? 'danger' : 'warning'}>{item.is_urgent_red_flag === true ? 'Urgent red flag' : 'Clinician review'}</Badge><Badge>{textValue(item.clinician_status, 'pending_clinician_review')}</Badge><span className="text-xs text-ink-muted">{textValue(item.created_at)}</span></div><p className="mt-3 text-sm"><strong>Member symptoms:</strong> {textValue(item.symptoms_text)}</p>{item.ai_draft_assessment ? <div className="mt-3 rounded-md border border-warning-border bg-warning-surface p-3"><p className="text-xs font-semibold uppercase text-warning">Held AI draft — clinician only</p><p className="mt-1 text-sm">{textValue(item.ai_draft_assessment)}</p><p className="mt-1 text-sm">{textValue(item.ai_draft_recommendations)}</p></div> : null}<Field label="Final response for member" htmlFor={`triage-response-${id}`}><TextArea id={`triage-response-${id}`} value={responses[id] ?? textValue(item.ai_draft_assessment, '')} onChange={(e) => setResponses({ ...responses, [id]: e.target.value })} /></Field><div className="mt-3 flex flex-wrap gap-2"><Button actionId="triage.clinician_review" size="sm" onClick={() => action.submit('triage.clinician_review', { triage_id: id, clinician_status: 'confirmed', final_member_response: responses[id] ?? textValue(item.ai_draft_assessment, '') }, 'Triage response confirmed and released.', inbox.reload)}>Confirm</Button><Button actionId="triage.clinician_review" size="sm" variant="secondary" onClick={() => action.submit('triage.clinician_review', { triage_id: id, clinician_status: 'edited_confirmed', final_member_response: responses[id] ?? '', clinician_internal_notes: 'Edited by clinician' }, 'Edited response released.', inbox.reload)}>Edit & confirm</Button><Button actionId="triage.clinician_review" size="sm" variant="danger" onClick={() => action.submit('triage.clinician_review', { triage_id: id, clinician_status: 'rejected', final_member_response: null }, 'Draft rejected.', inbox.reload)}>Reject</Button></div></article>;
      }} />}</PortalState>
    </Card>
    <Feedback action={action} />
  </div>;
}

function CoachingPanel() {
  const drafts = useResource<unknown>(() => readPortalData('/v1/ai/coaching/drafts'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [memberId, setMemberId] = useState('');
  const [draftType, setDraftType] = useState('weekly_feedback');
  const [finalText, setFinalText] = useState<Record<string, string>>({});
  return <div className="space-y-5">
    <Card title="Generate coaching draft" description="Drafts are clinician-held and linked to evidence before any message is sent.">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Member" htmlFor="coaching-member"><Select id="coaching-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}><option value="">Select member</option>{rowsFrom(cohort.data).map((member) => <option key={textValue(member.member_id ?? member.id)} value={textValue(member.member_id ?? member.id)}>{textValue(member.full_name ?? member.name)}</option>)}</Select></Field>
        <Field label="Draft type" htmlFor="coaching-type"><Select id="coaching-type" value={draftType} onChange={(e) => setDraftType(e.target.value)}><option value="weekly_feedback">Weekly feedback</option><option value="kenyan_meal_swap">Kenyan meal swap</option><option value="pre_visit_summary">Pre-visit summary</option></Select></Field>
        <Button className="self-end" actionId="coach_draft.generate" disabled={!memberId} onClick={() => action.submit('coach_draft.generate', { member_id: memberId, draft_type: draftType }, 'Coaching draft generated for verification.', drafts.reload)}>Generate draft</Button>
      </div>
      <PortalState loading={cohort.loading} error={cohort.error} data={cohort.data} label="member cohort" retry={cohort.reload}>{(data) => <p className="mt-2 text-xs text-ink-muted">{rowsFrom(data).length} members available.</p>}</PortalState>
    </Card>
    <Card title="Coaching drafts & verification diff" description="Compare claims with the cited member records; edit or discard before sending.">
      <PortalState loading={drafts.loading} error={drafts.error} data={drafts.data} label="coaching drafts" retry={drafts.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No coaching drafts pending" emptyDescription="Generate a draft for a member to begin a review." renderRow={(draft) => {
        const id = textValue(draft.id ?? draft.draft_id);
        const evidence = Array.isArray(draft.evidence_refs) ? draft.evidence_refs.filter(isRecord) : [];
        return <article className="rounded-md border border-border bg-surface p-4"><div className="flex flex-wrap items-center gap-2"><Badge tone="warning">{textValue(draft.status, 'pending_review')}</Badge><strong>{textValue(draft.draft_type)}</strong><span className="text-xs text-ink-muted">Member {textValue(draft.member_id)}</span></div><div className="mt-3 grid gap-3 md:grid-cols-2"><div><p className="mb-1 text-xs font-semibold uppercase text-ink-muted">AI draft</p><p className="rounded-md border border-border bg-card p-3 text-sm">{textValue(draft.ai_draft_text)}</p></div><div><p className="mb-1 text-xs font-semibold uppercase text-ink-muted">Evidence verification diff</p>{evidence.length ? evidence.map((ref, index) => <p key={index} className="mb-1 rounded-md border border-border bg-card p-2 text-xs">{textValue(ref.date)} · {textValue(ref.metric)} · source {textValue(ref.log_id)}</p>) : <p className="text-sm text-warning">No evidence references returned; verify all claims against member logs before approval.</p>}</div></div><Field label="Verified final message" htmlFor={`coach-final-${id}`}><TextArea id={`coach-final-${id}`} value={finalText[id] ?? textValue(draft.ai_draft_text, '')} onChange={(e) => setFinalText({ ...finalText, [id]: e.target.value })} /></Field><div className="mt-3 flex gap-2"><Button actionId="coach_draft.approve_send" size="sm" onClick={() => action.submit('coach_draft.approve_send', { draft_id: id, action: 'approve_send', final_sent_text: finalText[id] ?? textValue(draft.ai_draft_text, '') }, 'Verified coaching message sent.', drafts.reload)}>Verify & send</Button><Button actionId="coach_draft.approve_send" size="sm" variant="secondary" onClick={() => action.submit('coach_draft.approve_send', { draft_id: id, action: 'discard' }, 'Draft discarded.', drafts.reload)}>Reject draft</Button></div></article>;
      }} />}</PortalState>
    </Card>
    <Feedback action={action} />
  </div>;
}

function ReportsPanel() {
  const reports = useResource<unknown>(() => readPortalData('/v1/ai/reports/clinician-queue'));
  const cohort = useResource<unknown>(() => readPortalData('/v1/clinician/risk-flagged-cohort'));
  const action = useAction();
  const [memberId, setMemberId] = useState('');
  const [period, setPeriod] = useState('weekly');
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(todayIso());
  const [edits, setEdits] = useState<Record<string, string>>({});
  return <div className="space-y-5">
    <Card title="Generate progress report" description="Metrics are computed deterministically; the narrative remains held until clinician release.">
      <div className="grid gap-3 md:grid-cols-4"><Field label="Member" htmlFor="report-member"><Select id="report-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}><option value="">Select member</option>{rowsFrom(cohort.data).map((member) => <option key={textValue(member.member_id ?? member.id)} value={textValue(member.member_id ?? member.id)}>{textValue(member.full_name ?? member.name)}</option>)}</Select></Field><Field label="Period" htmlFor="report-period"><Select id="report-period" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="day_90">Day 90</option><option value="month_6">Month 6</option></Select></Field><Field label="Start" htmlFor="report-start"><TextInput id="report-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field><Field label="End" htmlFor="report-end"><TextInput id="report-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></Field></div>
      <Button className="mt-3" actionId={period === 'weekly' ? 'report.generate_weekly' : 'report.generate_monthly'} disabled={!memberId} onClick={() => action.submit(period === 'weekly' ? 'report.generate_weekly' : 'report.generate_monthly', { member_id: memberId, report_period: period, period_start: start, period_end: end }, 'Report generated and held for review.', reports.reload)}>Generate report</Button>
    </Card>
    <Card title="Report review & release" description="Approve a verified narrative or reject it. Unreleased reports remain invisible to members.">
      <PortalState loading={reports.loading} error={reports.error} data={reports.data} label="report review queue" retry={reports.reload}>{(data) => <RecordList rows={rowsFrom(data)} emptyTitle="No reports awaiting review" emptyDescription="New generated reports will appear here." renderRow={(report) => {
        const id = textValue(report.id ?? report.report_id);
        const metrics = isRecord(report.computed_metrics) ? report.computed_metrics : {};
        return <article className="rounded-md border border-border bg-surface p-4"><div className="flex flex-wrap items-center gap-2"><Badge tone="warning">Held · clinician review required</Badge><strong>{textValue(report.report_period)} report</strong><span className="text-xs text-ink-muted">{textValue(report.period_start)} – {textValue(report.period_end)}</span></div><div className="mt-3 rounded-md border border-border bg-card p-3"><p className="text-xs font-semibold uppercase text-ink-muted">Locked computed metrics</p><pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(metrics, null, 2)}</pre></div><Field label="Final narrative" htmlFor={`report-final-${id}`}><TextArea id={`report-final-${id}`} value={edits[id] ?? textValue(report.ai_narrative_draft, '')} onChange={(e) => setEdits({ ...edits, [id]: e.target.value })} /></Field><div className="mt-3 flex gap-2"><Button actionId="report.clinician_approve_release" onClick={() => action.submit('report.clinician_approve_release', { report_id: id, decision: 'approved_released', final_narrative: edits[id] ?? textValue(report.ai_narrative_draft, '') }, 'Report released to member.', reports.reload)}>Approve & release</Button><Button actionId="report.clinician_approve_release" variant="secondary" onClick={() => action.submit('report.clinician_approve_release', { report_id: id, decision: 'rejected' }, 'Report rejected.', reports.reload)}>Reject</Button></div></article>;
      }} />}</PortalState>
    </Card>
    <Feedback action={action} />
  </div>;
}
