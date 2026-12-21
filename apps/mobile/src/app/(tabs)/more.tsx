import type { AiSchemas } from '@afyattude/api-client';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Badge, Card, ScreenContainer, SectionTitle, StatusBanner, TextField } from '../../components/ThemeComponents';
import { useActionMutation } from '../../hooks/useActionMutation';
import { useAuthSession, useOfflineSync } from '../../services/app-providers';
import { mobileApiClient } from '../../services/mobile-api';

type Triage = AiSchemas['TriageMemberView'];
type Report = AiSchemas['ProgressReport'];

export default function MoreScreen() {
  const { profile, user, logout } = useAuthSession();
  const { lastSyncResult } = useOfflineSync();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();
  const [symptoms, setSymptoms] = useState('');
  const [triageItems, setTriageItems] = useState<Triage[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportStatus, setExportStatus] = useState('');
  const [exportUrl, setExportUrl] = useState('');
  const [reportDownloadUrl, setReportDownloadUrl] = useState('');

  const applyExportResponse = useCallback((response: unknown) => {
    const root = asRecord(response);
    const data = asRecord(root?.data);
    const request = asRecord(data?.request) ?? data;
    if (typeof request?.status === 'string') setExportStatus(request.status);
    if (typeof request?.download_url === 'string') setExportUrl(request.download_url);
  }, []);

  const applyReportResponse = useCallback((response: unknown) => {
    const root = asRecord(response);
    const data = asRecord(root?.data);
    const report = asRecord(data?.report) ?? data;
    if (typeof report?.download_url === 'string') setReportDownloadUrl(report.download_url);
  }, []);

  useEffect(() => {
    const exportResult = lastSyncResult?.syncedMutations.find((item) => item.actionId === 'privacy.export_my_data');
    const reportResult = lastSyncResult?.syncedMutations.find((item) => item.actionId === 'report.export_pdf');
    if (exportResult) applyExportResponse(exportResult.response);
    if (reportResult) applyReportResponse(reportResult.response);
  }, [applyExportResponse, applyReportResponse, lastSyncResult]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [triage, released] = await Promise.all([
        mobileApiClient.triage.listMy(),
        mobileApiClient.reports.listMyReleased(),
      ]);
      setTriageItems(triage.items);
      setReports(released.items.filter((report) => report.review_status === 'approved_released'));
    } catch {
      setMessage('Unable to refresh your care updates. Please try again when connected.');
    } finally {
      setLoading(false);
    }
  }, [setMessage]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  const submitTriage = async () => {
    if (!symptoms.trim()) {
      setMessage('Describe what you are experiencing first.');
      return;
    }
    const ok = await submit('triage.submit_request', { symptoms_text: symptoms.trim() }, refresh);
    if (ok) setSymptoms('');
  };

  const requestDeletion = () => {
    Alert.alert(
      'Request account deletion?',
      'Your account will enter the verified deletion workflow. Anonymized legal audit records may be retained as required.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Request deletion', style: 'destructive', onPress: () => submit('privacy.request_account_deletion', { reason: 'Member requested account deletion' }) },
      ],
    );
  };

  return (
    <ScreenContainer>
      <SectionTitle title="Care, reports & privacy" subtitle="Your care team controls clinical guidance and report release." />

      <Card>
        <SectionTitle title="Symptom triage" subtitle="Your request goes to the care team. AI drafts are never shown here." />
        <TextField label="What are you experiencing?" value={symptoms} onChangeText={setSymptoms} multiline placeholder="Include when it started and anything that makes it better or worse." />
        <ActionButton actionId="triage.submit_request" label="Send to my care team" onPress={submitTriage} loading={isSubmitting} />
        <ActionButton actionId="triage.submit_request" label="Refresh triage status" onPress={refresh} variant="secondary" loading={loading} />
        {triageItems.map((item) => (
          <View key={item.id} style={styles.item}>
            {item.is_urgent_red_flag ? (
              <StatusBanner
                title="Urgent warning signs detected"
                message={item.emergency_notice || 'Please seek immediate emergency medical attention.'}
                tone="danger"
              />
            ) : null}
            <Badge label={item.clinician_status.replace(/_/g, ' ')} tone={item.is_urgent_red_flag ? 'danger' : 'info'} />
            <Text style={styles.body}>{item.symptoms_text}</Text>
            {item.clinician_status === 'confirmed' || item.clinician_status === 'edited_confirmed' ? (
              item.final_member_response ? <Text style={styles.response}>{item.final_member_response}</Text> : null
            ) : (
              <Text style={styles.body}>Your clinician is reviewing this request. No draft advice is available.</Text>
            )}
          </View>
        ))}
        {!loading && triageItems.length === 0 ? <Text style={styles.body}>No symptom requests yet.</Text> : null}
      </Card>

      <Card>
        <SectionTitle title="Released progress reports" subtitle="Only reports explicitly released by your clinician appear here." />
        {reports.map((report) => (
          <View key={report.id} style={styles.item}>
            <Text style={styles.heading}>{report.report_period.replace(/_/g, ' ')} · {report.period_start} – {report.period_end}</Text>
            {report.final_narrative ? <Text style={styles.body}>{report.final_narrative}</Text> : null}
            <ActionButton
              actionId="report.export_pdf"
              label="Request report PDF"
              onPress={() => submit('report.export_pdf', { report_id: report.id }, applyReportResponse)}
              variant="secondary"
              loading={isSubmitting}
            />
          </View>
        ))}
        {!loading && reports.length === 0 ? <Text style={styles.body}>Your clinician-released reports will appear here when available.</Text> : null}
        {reportDownloadUrl ? (
          <Text accessibilityRole="link" onPress={() => Linking.openURL(reportDownloadUrl)} style={styles.link}>Open released report PDF</Text>
        ) : null}
        <ActionButton actionId="report.export_pdf" label="Refresh released reports" onPress={refresh} variant="secondary" loading={loading} />
      </Card>

      <Card>
        <SectionTitle title="Kenya Data Protection Act rights" subtitle="Request an export or begin the account deletion workflow." />
        <Text style={styles.body}>Account: {user?.email ?? 'Signed in'}</Text>
        <ActionButton actionId="privacy.export_my_data" label="Request my data export" onPress={() => submit('privacy.export_my_data', {}, applyExportResponse)} loading={isSubmitting} />
        {exportStatus ? <Text style={styles.body}>Export request status: {exportStatus}</Text> : null}
        {exportUrl ? (
          <Text accessibilityRole="link" onPress={() => Linking.openURL(exportUrl)} style={styles.link}>Download my data export</Text>
        ) : null}
        <ActionButton actionId="privacy.request_account_deletion" label="Request account deletion" onPress={requestDeletion} variant="danger" loading={isSubmitting} />
      </Card>

      <Card>
        <SectionTitle title="Program access" />
        <Text style={styles.body}>Enrollment: {profile?.enrollment_status?.replace(/_/g, ' ') ?? 'active'}</Text>
        <ActionButton actionId="auth.logout" label="Sign out" onPress={() => logout()} variant="secondary" />
      </Card>
      {message ? <StatusBanner title="Account update" message={message} tone="info" /> : null}
    </ScreenContainer>
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

const styles = StyleSheet.create({
  body: { color: '#3F5149', fontSize: 14, lineHeight: 20 },
  heading: { color: '#18372C', fontWeight: '700' },
  response: { color: '#18372C', fontSize: 15, lineHeight: 22, borderLeftWidth: 3, borderLeftColor: '#144D36', paddingLeft: 10 },
  item: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#D5DED8' },
  link: { color: '#144D36', fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 8 },
});
