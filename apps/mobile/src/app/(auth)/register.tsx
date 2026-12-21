import type { GlucoseUnit } from '@afyattude/shared-types';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import {
  ActionButton,
  Card,
  NavButton,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
  UnitToggle,
} from '../../components/ThemeComponents';
import { useAuthSession } from '../../services/app-providers';
import { getPostAuthRoute } from '../../services/auth-session';

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuthSession();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [preferredUnit, setPreferredUnit] = useState<GlucoseUnit>('mmol_l');

  // Kenya DPA (2019) explicit consent switches
  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(true);
  const [fertilityConsent, setFertilityConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMsg(null);
    if (!dpaHealthConsent) {
      setErrorMsg(
        'Please accept the Kenya Data Protection Act (2019) health data processing consent to proceed.',
      );
      return;
    }
    setLoading(true);
    try {
      const next = await register(
        {
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() ? phone.trim() : null,
          password,
          preferred_glucose_unit: preferredUnit,
        },
        {
          dpaHealthData: dpaHealthConsent,
          aiDraftProcessing: aiDraftConsent,
          fertilityTracking: fertilityConsent,
        },
      );
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      {errorMsg ? <StatusBanner title="Registration Error" message={errorMsg} tone="danger" /> : null}

      <Card>
        <SectionTitle
          title="Member Account Details"
          subtitle="Kenya-first metabolic wellness enrollment"
        />
        <TextField
          label="Full Name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Amina Wanjiku"
        />
        <TextField
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          placeholder="amina@example.co.ke"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label="Phone Number (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="+254712345678"
          keyboardType="phone-pad"
        />
        <TextField
          label="Password (8+ characters)"
          value={password}
          onChangeText={setPassword}
          placeholder="Create strong password"
          secureTextEntry
          autoCapitalize="none"
        />
        <UnitToggle unit={preferredUnit} onChange={setPreferredUnit} />
      </Card>

      <Card>
        <SectionTitle
          title="Kenya Data Protection Act (2019) Consents"
          subtitle="Explicit consent recorded immutably with policy version 2025.1"
        />
        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchLabel}>Health & Metabolic Data Processing (Required)</Text>
            <Text style={styles.switchHint}>
              Allows clinicians and the Afyattude care team to review your biomarkers, meals, and daily logs.
            </Text>
          </View>
          <Switch
            value={dpaHealthConsent}
            onValueChange={setDpaHealthConsent}
            trackColor={{ false: afyattudeColors.mutedBorder, true: afyattudeColors.primary }}
            thumbColor={afyattudeColors.card}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchLabel}>Clinician-Gated AI Draft Assistance</Text>
            <Text style={styles.switchHint}>
              AI drafts for triage and reports are never shown without clinician confirmation.
            </Text>
          </View>
          <Switch
            value={aiDraftConsent}
            onValueChange={setAiDraftConsent}
            trackColor={{ false: afyattudeColors.mutedBorder, true: afyattudeColors.primary }}
            thumbColor={afyattudeColors.card}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchLabel}>Optional PCOS & Fertility Module</Text>
            <Text style={styles.switchHint}>
              Enable optional cycle tracking and PCOS symptom correlation.
            </Text>
          </View>
          <Switch
            value={fertilityConsent}
            onValueChange={setFertilityConsent}
            trackColor={{ false: afyattudeColors.mutedBorder, true: afyattudeColors.primary }}
            thumbColor={afyattudeColors.card}
          />
        </View>

        <ActionButton
          actionId="auth.register"
          label="Register & Record DPA Consent"
          onPress={handleRegister}
          loading={loading}
        />
        <ActionButton
          actionId="consent.record"
          label="Already have an account? Sign In"
          onPress={() => router.replace('/(auth)/login')}
          variant="secondary"
        />
        <NavButton label="Back to Login" onPress={() => router.replace('/(auth)/login')} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: afyattudeColors.border,
  },
  switchTextWrap: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: afyattudeColors.inkPrimary,
  },
  switchHint: {
    fontSize: 12,
    color: afyattudeColors.inkSecondary,
    lineHeight: 16,
  },
});
