import type { BiologicalSex } from '@afyattude/clinical-math';
import { CURRENT_KENYA_DPA_POLICY_VERSION } from '@afyattude/shared-types';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ActionButton, StatusBanner } from '../../components/ThemeComponents';
import { useAuthSession } from '../../services/app-providers';
import { mobileApiClient } from '../../services/mobile-api';

const WELLNESS_ILLUSTRATION = require('../../../assets/wellness-onboarding.jpg');

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: authLoading,
    sessionError,
    profile,
    user,
    refreshSession,
    applyEnrollmentStatus,
    logout,
  } = useAuthSession();

  const [step, setStep] = useState<'account' | 'baseline'>('account');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(false);
  const [termsConsent, setTermsConsent] = useState(false);

  const [age, setAge] = useState('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [conditions, setConditions] = useState('');
  const [medications, setMedications] = useState('');
  const [supportSystem, setSupportSystem] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [progressLoadFailed, setProgressLoadFailed] = useState(false);
  const [progressRetry, setProgressRetry] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !sessionError && !isAuthenticated) {
      router.replace('/(auth)/login');
    }
  }, [authLoading, isAuthenticated, router, sessionError]);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  useEffect(() => {
    if (!profile || !profileCompleted) return;
    if (profile.age != null) setAge(String(profile.age));
    if (profile.biological_sex) setBiologicalSex(profile.biological_sex);
    setHeightCm(String(profile.height_cm));
    setWeightKg(String(profile.baseline_weight_kg));
    setWaistCm(String(profile.baseline_waist_cm));
    setConditions(profile.medical_conditions?.join(', ') ?? '');
    setMedications(
      profile.medications_supplements?.map((item) => item.name ?? '').filter(Boolean).join(', ') ?? '',
    );
    setSupportSystem(profile.support_system ?? '');
  }, [profile, profileCompleted]);

  useEffect(() => {
    if (authLoading || sessionError || !isAuthenticated) return;
    let active = true;
    mobileApiClient.onboarding
      .getProgress()
      .then(async (progress) => {
        if (!active) return;
        setProfileCompleted(progress.profile_completed);
        if (
          progress.enrollment_status === 'approved_active' ||
          progress.enrollment_status === 'paused'
        ) {
          router.replace('/(tabs)/today');
        } else if (progress.account_completed && progress.profile_completed) {
          const activated = await mobileApiClient.onboarding.complete();
          if (
            activated.enrollment_status === 'approved_active' ||
            activated.enrollment_status === 'paused'
          ) {
            await refreshSession();
            router.replace('/(tabs)/today');
          } else {
            setErrorMsg('Your profile is complete, but your account could not be activated.');
          }
          return;
        } else if (!progress.account_completed) {
          setStep('account');
        } else if (progress.enrollment_status === 'changes_requested' || !progress.profile_completed) {
          setStep('baseline');
        }
      })
      .catch((err) => {
        if (active) {
          setProgressLoadFailed(true);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load onboarding progress.');
        }
      })
      .finally(() => {
        if (active) setLoadingProgress(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, progressRetry, refreshSession, router, sessionError]);

  const handleSaveAccountAndConsents = async () => {
    setErrorMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to continue.');
      return;
    }
    if (!dpaHealthConsent || !aiDraftConsent || !termsConsent) {
      setErrorMsg('Accept the required health data, AI processing, and Terms consents to continue.');
      return;
    }
    setLoading(true);
    try {
      await mobileApiClient.auth.updateMe({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        preferred_glucose_unit: 'mmol_l',
      });
      await Promise.all(
        [
          { consent_type: 'dpa_health_data' as const, granted: dpaHealthConsent },
          { consent_type: 'ai_draft_processing' as const, granted: aiDraftConsent },
          { consent_type: 'terms_of_service' as const, granted: termsConsent },
        ].map((consent) =>
          mobileApiClient.consent.record({
            ...consent,
            policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
          }),
        ),
      );
      await refreshSession();
      setStep('baseline');
      setInfoMsg('Account details and consent preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save account details and consent.');
    } finally {
      setLoading(false);
    }
  };

  const continueFromBaseline = async () => {
    const baselineValues = [Number(age), Number(heightCm), Number(weightKg), Number(waistCm)];
    if (
      !biologicalSex ||
      baselineValues.some((value) => !Number.isFinite(value) || value <= 0)
    ) {
      setErrorMsg('Complete your age, biological sex, height, weight, and waist measurements.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const updated = await mobileApiClient.onboarding.submitBaseline({
        age: Number(age),
        biological_sex: biologicalSex,
        height_cm: Number(heightCm),
        baseline_weight_kg: Number(weightKg),
        baseline_waist_cm: Number(waistCm),
        medical_conditions: conditions
          .split(',')
          .map((condition) => condition.trim())
          .filter(Boolean),
        medications_supplements: medications
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
        support_system: supportSystem.trim() || null,
      });
      applyEnrollmentStatus(updated.enrollment_status, updated);
      setProfileCompleted(true);
      const activated = await mobileApiClient.onboarding.complete();
      if (
        activated.enrollment_status === 'approved_active' ||
        activated.enrollment_status === 'paused'
      ) {
        await refreshSession();
        router.replace('/(tabs)/today');
      } else {
        setErrorMsg('Your profile was saved, but your account could not be activated.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save your profile and complete onboarding.');
    } finally {
      setLoading(false);
    }
  };

  const handleRetrySession = async () => {
    setErrorMsg(null);
    try {
      await refreshSession();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify your session.');
    }
  };

  const handleRetryProgress = () => {
    setErrorMsg(null);
    setProgressLoadFailed(false);
    setLoadingProgress(true);
    setProgressRetry((current) => current + 1);
  };

  if (sessionError) {
    return (
      <View style={styles.centerPage}>
        <StatusBanner title="Session check unavailable" message={errorMsg ?? sessionError} tone="danger" />
        <ActionButton actionId="auth.login" label="Retry session check" onPress={handleRetrySession} />
      </View>
    );
  }

  if (progressLoadFailed) {
    return (
      <View style={styles.centerPage}>
        <StatusBanner title="Onboarding progress unavailable" message={errorMsg ?? 'Unable to load your saved steps.'} tone="danger" />
        <ActionButton actionId="auth.login" label="Retry onboarding progress" onPress={handleRetryProgress} />
      </View>
    );
  }

  if (authLoading || loadingProgress) {
    return (
      <View style={styles.centerPage}>
        <ActivityIndicator size="large" color="#0D6E4A" />
        <Text style={styles.loadingText}>Checking your saved onboarding steps…</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <Text style={styles.brandName}>Afyattude</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={async () => {
              await logout();
              router.replace('/(auth)/login');
            }}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.illustrationWrap}>
          <Image source={WELLNESS_ILLUSTRATION} style={styles.illustration} resizeMode="contain" />
        </View>

        {errorMsg ? <StatusBanner title="Onboarding error" message={errorMsg} tone="danger" /> : null}
        {infoMsg ? <StatusBanner title="Status update" message={infoMsg} tone="info" /> : null}

        {step === 'account' ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Set up your account &amp; consents</Text>
            <Text style={styles.subheading}>
              Step 1 of 2 · Review your details and required Kenya DPA (2019) consents.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Full name</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Phone number (optional)</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="+254712345678"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.cardList}>
              {[
                {
                  checked: dpaHealthConsent,
                  toggle: () => setDpaHealthConsent((v) => !v),
                  title: 'Health Data Processing',
                  desc: 'Consent to processing metabolic health and lab data under Kenya DPA (2019).',
                },
                {
                  checked: aiDraftConsent,
                  toggle: () => setAiDraftConsent((v) => !v),
                  title: 'Clinician-Gated AI Drafting',
                  desc: 'Zero-retention AI drafting for triage and reports; clinicians sign off all outputs.',
                },
                {
                  checked: termsConsent,
                  toggle: () => setTermsConsent((v) => !v),
                  title: 'Terms & Clinical Safety',
                  desc: 'Accept the Afyattude Terms of Service and Clinical Safety Notice.',
                },
              ].map((item) => (
                <TouchableOpacity
                  key={item.title}
                  onPress={item.toggle}
                  style={[
                    styles.selectCard,
                    item.checked ? styles.selectCardActive : styles.selectCardInactive,
                  ]}
                >
                  <View style={styles.selectCardHeader}>
                    <Text style={styles.selectCardTitle}>{item.title}</Text>
                    <View
                      style={[
                        styles.pill,
                        item.checked ? styles.pillActive : styles.pillInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          item.checked ? styles.pillTextActive : styles.pillTextInactive,
                        ]}
                      >
                        {item.checked ? 'Accepted' : 'Required'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.selectCardDesc}>{item.desc}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.disabledBtn]}
              onPress={handleSaveAccountAndConsents}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Next  ›</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.heading}>Tell us about yourself to get started</Text>
            <Text style={styles.subheading}>
              Step 2 of 2 · Baseline measurements help your care team personalise your plan.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Biological sex</Text>
              <View style={styles.sexRow}>
                {(['female', 'male', 'other'] as const).map((sexOption) => {
                  const active = biologicalSex === sexOption;
                  return (
                    <TouchableOpacity
                      key={sexOption}
                      onPress={() => setBiologicalSex(sexOption)}
                      style={[
                        styles.sexCard,
                        active ? styles.selectCardActive : styles.selectCardInactive,
                      ]}
                    >
                      <Text style={[styles.sexText, active && styles.sexTextActive]}>
                        {sexOption.charAt(0).toUpperCase() + sexOption.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.gridRow}>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <Text style={styles.label}>Age</Text>
                <TextInput
                  style={styles.input}
                  value={age}
                  onChangeText={setAge}
                  placeholder="35"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                />
              </View>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <Text style={styles.label}>Height (cm)</Text>
                <TextInput
                  style={styles.input}
                  value={heightCm}
                  onChangeText={setHeightCm}
                  placeholder="170"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.gridRow}>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <Text style={styles.label}>Weight (kg)</Text>
                <TextInput
                  style={styles.input}
                  value={weightKg}
                  onChangeText={setWeightKg}
                  placeholder="75"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <Text style={styles.label}>Waist (cm)</Text>
                <TextInput
                  style={styles.input}
                  value={waistCm}
                  onChangeText={setWaistCm}
                  placeholder="85"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Medical conditions (optional)</Text>
              <TextInput
                style={styles.input}
                value={conditions}
                onChangeText={setConditions}
                placeholder="Prediabetes, Hypertension"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Medications &amp; supplements (optional)</Text>
              <TextInput
                style={styles.input}
                value={medications}
                onChangeText={setMedications}
                placeholder="Comma-separated"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Support system (optional)</Text>
              <TextInput
                style={styles.input}
                value={supportSystem}
                onChangeText={setSupportSystem}
                placeholder="Family or spouse"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.disabledBtn]}
                onPress={continueFromBaseline}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Get Started  ›</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep('account')} style={styles.backLinkBtn}>
                <Text style={styles.backLinkText}>Back to Account &amp; Consent</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  centerPage: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 13,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 16,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D6E4A',
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  illustration: {
    width: '100%',
    height: 170,
  },
  section: {
    gap: 14,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  subheading: {
    fontSize: 12,
    color: '#64748B',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  cardList: {
    gap: 10,
  },
  selectCard: {
    borderRadius: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  selectCardActive: {
    borderWidth: 1.5,
    borderColor: '#0D6E4A',
  },
  selectCardInactive: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  selectCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectCardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  selectCardDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  pill: {
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillActive: {
    backgroundColor: '#0D6E4A',
  },
  pillInactive: {
    backgroundColor: '#F1F5F9',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  pillTextInactive: {
    color: '#475569',
  },
  sexRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sexCard: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  sexText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  sexTextActive: {
    color: '#0D6E4A',
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfField: {
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 4,
  },
  primaryBtn: {
    backgroundColor: '#0D6E4A',
    borderRadius: 10,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  backLinkBtn: {
    paddingVertical: 10,
  },
  backLinkText: {
    color: '#0D6E4A',
    fontSize: 13,
    fontWeight: '600',
  },
});
