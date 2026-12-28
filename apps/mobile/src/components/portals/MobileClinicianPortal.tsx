import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useActionMutation } from '../../hooks/useActionMutation';
import { useAuthSession } from '../../services/app-providers';
import { mobileApiClient } from '../../services/mobile-api';
import {
  ActionButton,
  Badge,
  Card,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
} from '../ThemeComponents';
import type { MobileNavItem } from '../PortalDrawerShell';

export const MOBILE_CLINICIAN_NAV: MobileNavItem[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'triage', label: 'Triage Inbox' },
  { id: 'messages', label: 'Messages' },
  { id: 'members', label: 'Members' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'labs', label: 'Lab Follow-ups' },
  { id: 'settings', label: 'Settings' },
];

type AnyRow = Record<string, unknown>;
const str = (v: unknown, fallback = '—') => (v == null || v === '' ? fallback : String(v));
const rows = (v: unknown): AnyRow[] => {
  if (Array.isArray(v)) return v as AnyRow[];
  if (v && typeof v === 'object') {
    const obj = v as AnyRow;
    for (const key of ['items', 'records', 'reports', 'drafts', 'members', 'data']) {
      if (Array.isArray(obj[key])) return obj[key] as AnyRow[];
    }
  }
  return [];
};

export function MobileClinicianPortal({ section }: { section: string }) {
  const { user } = useAuthSession();
  const { submit, isSubmitting, message } = useActionMutation();
  const [cohort, setCohort] = useState<AnyRow[]>([]);
  const [pending, setPending] = useState<AnyRow[]>([]);
  const [triage, setTriage] = useState<AnyRow[]>([]);
  const [reports, setReports] = useState<AnyRow[]>([]);
  const [drafts, setDrafts] = useState<AnyRow[]>([]);
  const [dashboardTab, setDashboardTab] = useState<'flagged' | 'queue'>('flagged');
  const [approvalsTab, setApprovalsTab] = useState<'reports' | 'drafts'>('reports');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedMemberWellness, setSelectedMemberWellness] = useState<AnyRow[]>([]);
  const [triageResponse, setTriageResponse] = useState<Record<string, string>>({});
  const [audience, setAudience] = useState<'one' | 'group' | 'everyone'>('one');
  const [msgBody, setMsgBody] = useState('');
  const [labDate, setLabDate] = useState(new Date().toISOString().slice(0, 10));
  const [labMarkers, setLabMarkers] = useState('HbA1c, fasting glucose, lipids');
  const [availability, setAvailability] = useState('Mon–Fri, 08:00–17:00 EAT');

  const refresh = useCallback(async () => {
    try {
      const [c, p, t, r, d] = await Promise.all([
        mobileApiClient.request('GET', '/v1/clinician/risk-flagged-cohort'),
        mobileApiClient.request('GET', '/v1/enrollment/pending'),
        mobileApiClient.request('GET', '/v1/ai/triage/clinician-inbox'),
        mobileApiClient.request('GET', '/v1/ai/reports/clinician-queue'),
        mobileApiClient.request('GET', '/v1/ai/coaching/drafts'),
      ]);
      setCohort(rows(c));
      setPending(rows(p));
      setTriage(rows(t));
      setReports(rows(r));
      setDrafts(rows(d));
    } catch {
      // Handled via empty states
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  return (
    <ScreenContainer>
      {message ? <StatusBanner title="Clinician action" message={message} tone="info" /> : null}

      {section === 'dashboard' ? (
        <>
          <SectionTitle title="Dashboard" subtitle="Flagged members and upcoming lab re-tests." />
          {(() => {
            const flagged = cohort.filter(
              (m) =>
                Number(m.urgent_triage_count) > 0 ||
                Number(m.highest_risk_count) > 0 ||
                (m.days_since_last_log !== null && m.days_since_last_log !== undefined && Number(m.days_since_last_log) >= 3),
            );
            return (
              <>
                <Card elevated>
                  <View style={styles.row}>
                    <Badge label={`Flagged: ${flagged.length}`} tone="danger" />
                    <Badge label={`Pending enrollment: ${pending.length}`} tone="warning" />
                    <Badge label={`Triage open: ${triage.length}`} tone="info" />
                  </View>
                </Card>

                <View style={styles.underlineTabBar}>
                  {[
                    { id: 'flagged' as const, label: 'Flagged members' },
                    { id: 'queue' as const, label: 'Enrollment queue' },
                  ].map((tabItem) => {
                    const active = dashboardTab === tabItem.id;
                    return (
                      <TouchableOpacity
                        key={tabItem.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => setDashboardTab(tabItem.id)}
                        style={[styles.underlineTab, active && styles.underlineTabActive]}
                      >
                        <Text style={[styles.underlineTabText, active && styles.underlineTabTextActive]}>
                          {tabItem.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {dashboardTab === 'flagged' ? (
                <Card>
                  <SectionTitle title="Flagged members" />
                  {flagged.length === 0 ? <Text style={styles.body}>No flagged members right now.</Text> : null}
                  {flagged.map((m, idx) => (
                    <View key={str(m.member_id ?? m.id, String(idx))} style={styles.item}>
                      <Text style={styles.heading}>{str(m.full_name ?? m.name, 'Member')}</Text>
                      <Text style={styles.body}>
                        {m.days_since_last_log != null ? `${m.days_since_last_log}d since last log` : 'No logs yet'}
                        {m.email ? ` · ${str(m.email)}` : ''}
                      </Text>
                    </View>
                  ))}
                </Card>
                ) : (
                <Card>
                  <SectionTitle title="Enrollment queue" />
                  {pending.length === 0 ? <Text style={styles.body}>Enrollment queue is clear.</Text> : null}
                  {pending.map((m, idx) => {
                    const id = str(m.member_id ?? m.id, String(idx));
                    return (
                      <View key={id} style={styles.item}>
                        <Text style={styles.heading}>{str(m.full_name ?? m.name, 'Member')}</Text>
                        <ActionButton
                          actionId="enrollment.approve"
                          label="Approve enrollment"
                          loading={isSubmitting}
                          onPress={() => submit('enrollment.approve', { member_id: id, selected_track_code: 'moderate' }, refresh)}
                        />
                      </View>
                    );
                  })}
                </Card>
                )}
              </>
            );
          })()}
        </>
      ) : null}

      {section === 'triage' ? (
        <Card>
          <SectionTitle title="Triage Inbox" subtitle="Confirm, edit or reject AI recommendations." />
          {triage.length === 0 ? <Text style={styles.body}>Triage inbox is clear.</Text> : null}
          {triage.map((item, idx) => {
            const id = str(item.id ?? item.triage_id, String(idx));
            const draft = str(item.ai_draft_assessment, '');
            const value = triageResponse[id] ?? draft;
            return (
              <View key={id} style={styles.item}>
                <Badge label={item.is_urgent_red_flag ? 'Urgent red flag' : 'Review'} tone={item.is_urgent_red_flag ? 'danger' : 'warning'} />
                <Text style={styles.body}>Symptoms: {str(item.symptoms_text)}</Text>
                <TextField label="Final response" value={value} onChangeText={(t) => setTriageResponse({ ...triageResponse, [id]: t })} multiline />
                <View style={styles.row}>
                  <ActionButton
                    actionId="triage.clinician_review"
                    label="Confirm"
                    onPress={() => submit('triage.clinician_review', { triage_id: id, clinician_status: 'confirmed', final_member_response: value }, refresh)}
                  />
                  <ActionButton
                    actionId="triage.clinician_review"
                    label="Edit & confirm"
                    variant="secondary"
                    onPress={() => submit('triage.clinician_review', { triage_id: id, clinician_status: 'edited_confirmed', final_member_response: value }, refresh)}
                  />
                  <ActionButton
                    actionId="triage.clinician_review"
                    label="Reject"
                    variant="danger"
                    onPress={() => submit('triage.clinician_review', { triage_id: id, clinician_status: 'rejected', final_member_response: null }, refresh)}
                  />
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

      {section === 'messages' ? (
        <Card>
          <SectionTitle title="Messages" subtitle="Message one member, a selected group or everyone." />
          <View style={styles.row}>
            {(['one', 'group', 'everyone'] as const).map((a) => (
              <ActionButton
                key={a}
                actionId="coach_draft.generate"
                label={a === 'one' ? 'One member' : a === 'group' ? 'Selected group' : 'Everyone'}
                variant={audience === a ? 'primary' : 'secondary'}
                onPress={() => setAudience(a)}
              />
            ))}
          </View>
          {audience === 'one' ? (
            <TextField label="Member ID" value={selectedMemberId} onChangeText={setSelectedMemberId} placeholder="Enter or select member ID" />
          ) : null}
          <TextField label="Message" value={msgBody} onChangeText={setMsgBody} multiline />
          <ActionButton
            actionId="coach_draft.generate"
            label="Send message"
            loading={isSubmitting}
            onPress={() =>
              submit('coach_draft.generate', { member_id: selectedMemberId || str(cohort[0]?.member_id, ''), draft_type: 'weekly_feedback' }, () => {
                setMsgBody('');
                refresh();
              })
            }
          />
        </Card>
      ) : null}

      {section === 'members' ? (
        <Card>
          <SectionTitle title="Members" subtitle="Tap a member to view baseline, progress, logs, and export PDF." />
          {cohort.map((m, idx) => {
            const id = str(m.member_id ?? m.id, String(idx));
            const isSelected = selectedMemberId === id;
            return (
              <View key={id} style={styles.item}>
                <TouchableOpacity
                  onPress={async () => {
                    setSelectedMemberId(id);
                    try {
                      const res = await mobileApiClient.request('GET', `/v1/clinician/members/${encodeURIComponent(id)}/wellness-overlay?days=365`);
                      setSelectedMemberWellness(rows(res));
                    } catch {
                      setSelectedMemberWellness([]);
                    }
                  }}
                >
                  <Text style={styles.heading}>{str(m.full_name ?? m.name, 'Member')}</Text>
                  {m.email ? <Text style={styles.body}>{str(m.email)}</Text> : null}
                </TouchableOpacity>
                {isSelected ? (
                  <View style={{ gap: 4, paddingVertical: 6 }}>
                    <Text style={styles.body}>
                      Sex: {str(m.biological_sex)} · Age: {str(m.age)} · Height: {str(m.height_cm)} cm
                    </Text>
                    <Text style={styles.body}>
                      Baseline weight: {str(m.baseline_weight_kg)} kg · Waist: {str(m.baseline_waist_cm)} cm
                    </Text>
                    <Text style={styles.body}>
                      Track: {str(m.selected_track_code)} · Support: {str(m.support_system, 'None')}
                    </Text>
                    <Text style={styles.body}>
                      Conditions: {Array.isArray(m.medical_conditions) && m.medical_conditions.length ? m.medical_conditions.join(', ') : 'None'}
                    </Text>
                    <Text style={styles.body}>
                      Logged days ({selectedMemberWellness.length}): {selectedMemberWellness.slice(-5).map((pt) => `${str(pt.date)} (${str(pt.weight_kg)}kg)`).join(' · ') || 'No logs yet'}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.row}>
                  <ActionButton
                    actionId="consultation.export_pdf"
                    label="Export PDF"
                    onPress={() => submit('consultation.export_pdf', { member_id: id })}
                  />
                  <ActionButton
                    actionId="member.remove"
                    label="Remove member"
                    variant="danger"
                    loading={isSubmitting}
                    onPress={() => submit('member.remove', { member_id: id }, refresh)}
                  />
                </View>
              </View>
            );
          })}
          {cohort.length === 0 ? <Text style={styles.body}>No active members found.</Text> : null}
        </Card>
      ) : null}

      {section === 'approvals' ? (
        <>
          <View style={styles.underlineTabBar}>
            {[
              { id: 'reports' as const, label: 'Report approvals' },
              { id: 'drafts' as const, label: 'AI coaching drafts' },
            ].map((tabItem) => {
              const active = approvalsTab === tabItem.id;
              return (
                <TouchableOpacity
                  key={tabItem.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setApprovalsTab(tabItem.id)}
                  style={[styles.underlineTab, active && styles.underlineTabActive]}
                >
                  <Text style={[styles.underlineTabText, active && styles.underlineTabTextActive]}>
                    {tabItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {approvalsTab === 'reports' ? (
          <Card>
            <SectionTitle title="Report approvals" subtitle="Review and release weekly/monthly reports." />
            {reports.length === 0 ? <Text style={styles.body}>No reports awaiting review.</Text> : null}
            {reports.map((r, idx) => {
              const id = str(r.id ?? r.report_id, String(idx));
              return (
                <View key={id} style={styles.item}>
                  <Text style={styles.heading}>{str(r.report_period)} report</Text>
                  <Text style={styles.body}>{str(r.ai_narrative_draft)}</Text>
                  <ActionButton
                    actionId="report.clinician_approve_release"
                    label="Approve & release"
                    onPress={() => submit('report.clinician_approve_release', { report_id: id, decision: 'approved_released', final_narrative: str(r.ai_narrative_draft) }, refresh)}
                  />
                </View>
              );
            })}
          </Card>
          ) : (
          <Card>
            <SectionTitle title="AI coaching drafts" />
            {drafts.length === 0 ? <Text style={styles.body}>No coaching drafts pending.</Text> : null}
            {drafts.map((d, idx) => {
              const id = str(d.id ?? d.draft_id, String(idx));
              return (
                <View key={id} style={styles.item}>
                  <Text style={styles.body}>{str(d.ai_draft_text)}</Text>
                  <ActionButton
                    actionId="coach_draft.approve_send"
                    label="Verify & send"
                    onPress={() => submit('coach_draft.approve_send', { draft_id: id, action: 'approve_send', final_sent_text: str(d.ai_draft_text) }, refresh)}
                  />
                </View>
              );
            })}
          </Card>
          )}
        </>
      ) : null}

      {section === 'labs' ? (
        <Card>
          <SectionTitle title="Lab Follow-ups" subtitle="Schedule and track Day 30/60/90 and Month 6 re-tests." />
          <TextField label="Member ID" value={selectedMemberId} onChangeText={setSelectedMemberId} />
          <TextField label="Due date (YYYY-MM-DD)" value={labDate} onChangeText={setLabDate} />
          <TextField label="Ordered markers" value={labMarkers} onChangeText={setLabMarkers} />
          <ActionButton
            actionId="lab_followup.schedule"
            label="Schedule lab follow-up"
            loading={isSubmitting}
            onPress={() =>
              submit('lab_followup.schedule', {
                member_id: selectedMemberId,
                milestone: 'day_30',
                due_date: labDate,
                ordered_markers: labMarkers.split(',').map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </Card>
      ) : null}

      {section === 'settings' ? (
        <Card>
          <SectionTitle title="Clinician Settings" subtitle="Profile, password, notifications and availability hours." />
          <Text style={styles.body}>Name: {user?.full_name ?? 'Clinician'}</Text>
          <Text style={styles.body}>Email: {user?.email ?? '—'}</Text>
          <TextField label="Availability hours" value={availability} onChangeText={setAvailability} />
          {user?.email ? (
            <ActionButton
              actionId="auth.request_password_reset"
              label="Send password reset email"
              variant="secondary"
              onPress={() => submit('auth.request_password_reset', { email: user.email })}
            />
          ) : null}
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  underlineTabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#D2D6D4',
    gap: 16,
    marginBottom: 4,
  },
  underlineTab: {
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: '#F4F5F4',
  },
  underlineTabActive: {
    borderBottomColor: '#144D36',
  },
  underlineTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#47544D',
  },
  underlineTabTextActive: {
    color: '#144D36',
    fontWeight: '700',
  },
  body: { color: '#3F5149', fontSize: 14, lineHeight: 20 },
  heading: { color: '#18372C', fontWeight: '700', fontSize: 14 },
  item: { gap: 6, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#D5DED8' },
});
