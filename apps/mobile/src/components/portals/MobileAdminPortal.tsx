import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

export const MOBILE_ADMIN_NAV: MobileNavItem[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'meal-plans', label: 'Meal Plans' },
  { id: 'consent', label: 'Consent Records' },
  { id: 'audit', label: 'Audit Log' },
  { id: 'settings', label: 'Settings' },
];

type AnyRow = Record<string, unknown>;
const str = (v: unknown, fallback = '—') => (v == null || v === '' ? fallback : String(v));
const rows = (v: unknown): AnyRow[] => {
  if (Array.isArray(v)) return v as AnyRow[];
  if (v && typeof v === 'object') {
    const obj = v as AnyRow;
    for (const key of ['items', 'records', 'configs', 'data']) {
      if (Array.isArray(obj[key])) return obj[key] as AnyRow[];
    }
  }
  return [];
};

export function MobileAdminPortal({ section }: { section: string }) {
  const { user } = useAuthSession();
  const { submit, isSubmitting, message } = useActionMutation();
  const [overview, setOverview] = useState<AnyRow>({});
  const [consents, setConsents] = useState<AnyRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AnyRow[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [templateName, setTemplateName] = useState('');
  const [trackCode, setTrackCode] = useState('moderate');
  const [platformName, setPlatformName] = useState('Afyattude Metabolic Wellness');

  const refresh = useCallback(async () => {
    try {
      const [ov, c, a] = await Promise.all([
        mobileApiClient.request('GET', '/v1/admin/platform-overview'),
        mobileApiClient.request('GET', '/v1/admin/consent-records'),
        mobileApiClient.request('GET', '/v1/admin/audit-logs?limit=50'),
      ]);
      if (ov && typeof ov === 'object') setOverview(ov as AnyRow);
      setConsents(rows(c));
      setAuditLogs(rows(a));
    } catch {
      // Handled via empty states
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  return (
    <ScreenContainer>
      {message ? <StatusBanner title="Admin action" message={message} tone="info" /> : null}

      {section === 'overview' ? (
        <Card elevated>
          <SectionTitle title="Overview" subtitle="Member numbers, active users and check-in completion." />
          <View style={styles.row}>
            <Badge label={`Total members: ${str(overview.total_members, '0')}`} tone="primary" />
            <Badge label={`Active users: ${str(overview.active_members, '0')}`} tone="success" />
            <Badge label={`Pending approvals: ${str(overview.pending_approvals, '0')}`} tone="warning" />
            <Badge label={`Urgent triage: ${str(overview.urgent_triage_open, '0')}`} tone="danger" />
          </View>
        </Card>
      ) : null}

      {section === 'users' ? (
        <Card>
          <SectionTitle title="Users" subtitle="Manage accounts and access." />
          <TextField label="Full name" value={fullName} onChangeText={setFullName} />
          <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <View style={styles.row}>
            {(['member', 'clinician', 'admin'] as const).map((r) => (
              <ActionButton
                key={r}
                actionId="admin.user_upsert"
                label={r}
                variant={role === r ? 'primary' : 'secondary'}
                onPress={() => setRole(r)}
              />
            ))}
          </View>
          <ActionButton
            actionId="admin.user_upsert"
            label="Save account"
            loading={isSubmitting}
            onPress={() => submit('admin.user_upsert', { id: null, email, full_name: fullName, role })}
          />
        </Card>
      ) : null}

      {section === 'meal-plans' ? (
        <Card>
          <SectionTitle title="Meal Plans" subtitle="Manage meal tracks and templates." />
          <TextField label="Template name" value={templateName} onChangeText={setTemplateName} />
          <View style={styles.row}>
            {(['liberal', 'moderate', 'strict'] as const).map((t) => (
              <ActionButton
                key={t}
                actionId="admin.template_upsert"
                label={t}
                variant={trackCode === t ? 'primary' : 'secondary'}
                onPress={() => setTrackCode(t)}
              />
            ))}
          </View>
          <ActionButton
            actionId="admin.template_upsert"
            label="Publish template"
            loading={isSubmitting}
            onPress={() =>
              submit('admin.template_upsert', {
                name: templateName,
                track_code: trackCode,
                slots: [],
                is_active: true,
                is_admin_template: true,
              })
            }
          />
        </Card>
      ) : null}

      {section === 'consent' ? (
        <Card>
          <SectionTitle title="Consent Records" subtitle="View member consents (Kenya DPA 2019)." />
          {consents.length === 0 ? <Text style={styles.body}>No consent records found.</Text> : null}
          {consents.map((c, idx) => (
            <View key={str(c.id, String(idx))} style={styles.item}>
              <Badge label={c.granted ? 'Granted' : 'Not granted'} tone={c.granted ? 'success' : 'warning'} />
              <Text style={styles.heading}>{str(c.consent_type)}</Text>
              <Text style={styles.body}>Policy {str(c.policy_version)} · User {str(c.user_id)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {section === 'audit' ? (
        <Card>
          <SectionTitle title="Audit Log" subtitle="Track record access, changes and approvals." />
          {auditLogs.length === 0 ? <Text style={styles.body}>No audit records found.</Text> : null}
          {auditLogs.map((a, idx) => (
            <View key={str(a.id, String(idx))} style={styles.item}>
              <Badge label={str(a.decision, 'allow')} tone={a.decision === 'allow' ? 'success' : 'warning'} />
              <Text style={styles.heading}>{str(a.action_id)}</Text>
              <Text style={styles.body}>{str(a.actor_role)} · {str(a.created_at)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {section === 'settings' ? (
        <Card>
          <SectionTitle title="Settings" subtitle="Profile, password, platform details, notifications and security." />
          <Text style={styles.body}>Admin: {user?.full_name ?? 'Platform Admin'}</Text>
          <Text style={styles.body}>Email: {user?.email ?? '—'}</Text>
          <TextField label="Platform name" value={platformName} onChangeText={setPlatformName} />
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
  body: { color: '#3F5149', fontSize: 14, lineHeight: 20 },
  heading: { color: '#18372C', fontWeight: '700', fontSize: 14 },
  item: { gap: 6, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#D5DED8' },
});
