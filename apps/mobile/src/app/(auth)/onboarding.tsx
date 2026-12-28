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
  StatusBar,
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

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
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
          setStep(1);
        } else if (progress.enrollment_status === 'changes_requested' || !progress.profile_completed) {
          setStep(3);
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

  const handleSaveAccountDetails = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to continue.');
      return;
    }
    setLoading(true);
    try {
      await mobileApiClient.auth.updateMe({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        preferred_glucose_unit: 'mmol_l',
      });
      await refreshSession();
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save account details.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConsents = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!dpaHealthConsent || !aiDraftConsent || !termsConsent) {
      setErrorMsg('Accept the required health data, AI processing, and Terms consents to continue.');
      return;
    }
    setLoading(true);
    try {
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
      setStep(3);
      setInfoMsg('Account details and consent preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save consent preferences.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinueFromSex = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!biologicalSex) {
      setErrorMsg('Select your biological sex to continue.');
      return;
    }
    setStep(4);
  };

  const handleContinueFromMeasurements = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const baselineValues = [Number(age), Number(heightCm), Number(weightKg), Number(waistCm)];
    if (baselineValues.some((value) => !Number.isFinite(value) || value <= 0)) {
      setErrorMsg('Enter valid values for age, height, weight, and waist measurements.');
      return;
    }
    setStep(5);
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
        <View style={styles.illustrationWrap}>
          <Image source={WELLNESS_ILLUSTRATION} style={styles.illustration} resizeMode="contain" />
        </View>

        {errorMsg ? (
          <Text style={styles.errorText}>{errorMsg}</Text>
        ) : null}
        {infoMsg ? (
          <Text style={styles.infoText}>{infoMsg}</Text>
        ) : null}

        {step === 1 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Set up your account</Text>
            <Text style={styles.subheading}>
              Step 1 of 5 · Enter your contact details to get started.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Full name</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor="#68756E"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Phone number (optional)</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="+254712345678"
                placeholderTextColor="#68756E"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.disabledBtn]}
                onPress={handleSaveAccountDetails}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Next ›</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Review your consents</Text>
            <Text style={styles.subheading}>
              Step 2 of 5 · Accept the required Kenya DPA (2019) consents.
            </Text>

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
                  title: 'Specialist-Gated AI Drafting',
                  desc: 'Zero-retention AI drafting for triage and reports; your specialist signs off all outputs.',
                },
                {
                  checked: termsConsent,
                  toggle: () => setTermsConsent((v) => !v),
                  title: 'Terms & Safety',
                  desc: 'Accept the Afyattude Terms of Service and Safety Notice.',
                },
              ].map((item) => (
                <TouchableOpacity
                  key={item.title}
                  onPress={item.toggle}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: item.checked }}
                  style={[
                    styles.selectCard,
                    item.checked ? styles.selectCardActive : styles.selectCardInactive,
                  ]}
                >
                  <View style={styles.checkboxRow}>
                    <View
                      style={[
                        styles.checkboxBox,
                        item.checked ? styles.checkboxBoxChecked : styles.checkboxBoxUnchecked,
                      ]}
                    >
                      {item.checked ? <Text style={styles.checkboxTick}>✓</Text> : null}
                    </View>
                    <View style={styles.checkboxBody}>
                      <View style={styles.selectCardHeader}>
                        <Text style={styles.selectCardTitle}>{item.title}</Text>
                        <Text
                          style={[
                            styles.consentStatusText,
                            item.checked ? styles.consentAcceptedText : styles.consentRequiredText,
                          ]}
                        >
                          {item.checked ? 'Accepted' : 'Required'}
                        </Text>
                      </View>
                      <Text style={styles.selectCardDesc}>{item.desc}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.disabledBtn]}
                onPress={handleSaveConsents}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Next ›</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep(1)} style={styles.backLinkBtn}>
                <Text style={styles.backLinkText}>Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Tell us about yourself</Text>
            <Text style={styles.subheading}>
              Step 3 of 5 · Biological sex helps your specialist tailor reference ranges.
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

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.disabledBtn]}
                onPress={handleContinueFromSex}
                disabled={loading}
              >
                <Text style={styles.primaryBtnText}>Next ›</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep(2)} style={styles.backLinkBtn}>
                <Text style={styles.backLinkText}>Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Baseline measurements</Text>
            <Text style={styles.subheading}>
              Step 4 of 5 · Baseline measurements help your specialist personalise your plan.
            </Text>

            <View style={styles.gridRow}>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <Text style={styles.label}>Age</Text>
                <TextInput
                  style={styles.input}
                  value={age}
                  onChangeText={setAge}
                  placeholder="35"
                  placeholderTextColor="#68756E"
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
                  placeholderTextColor="#68756E"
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
                  placeholderTextColor="#68756E"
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
                  placeholderTextColor="#68756E"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.disabledBtn]}
                onPress={handleContinueFromMeasurements}
                disabled={loading}
              >
                <Text style={styles.primaryBtnText}>Next ›</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep(3)} style={styles.backLinkBtn}>
                <Text style={styles.backLinkText}>Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {step === 5 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Medical context &amp; support</Text>
            <Text style={styles.subheading}>
              Step 5 of 5 · Optional details to help your specialist support you better.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Medical conditions (optional)</Text>
              <TextInput
                style={styles.input}
                value={conditions}
                onChangeText={setConditions}
                placeholder="Prediabetes, Hypertension"
                placeholderTextColor="#68756E"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Medications &amp; supplements (optional)</Text>
              <TextInput
                style={styles.input}
                value={medications}
                onChangeText={setMedications}
                placeholder="Comma-separated"
                placeholderTextColor="#68756E"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Support system (optional)</Text>
              <TextInput
                style={styles.input}
                value={supportSystem}
                onChangeText={setSupportSystem}
                placeholder="Family or spouse"
                placeholderTextColor="#68756E"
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
                  <Text style={styles.primaryBtnText}>Get Started ›</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep(4)} style={styles.backLinkBtn}>
                <Text style={styles.backLinkText}>Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={styles.bottomSignOutWrap}>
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 28) + 8 : 44,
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
    color: '#47544D',
    fontSize: 13,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 16,
    backgroundColor: '#FFFFFF',
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  illustration: {
    width: '100%',
    height: 150,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B3261E',
  },
  infoText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#176B3E',
  },
  section: {
    gap: 14,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#17211C',
  },
  subheading: {
    fontSize: 13,
    fontWeight: '500',
    color: '#17211C',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#17211C',
  },
  input: {
    borderWidth: 1,
    borderColor: '#B5BBB8',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#17211C',
    backgroundColor: '#FFFFFF',
  },
  cardList: {
    gap: 10,
  },
  selectCard: {
    borderRadius: 4,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  selectCardActive: {
    borderWidth: 1.5,
    borderColor: '#144D36',
  },
  selectCardInactive: {
    borderWidth: 1,
    borderColor: '#D2D6D4',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 3,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxBoxChecked: {
    backgroundColor: '#144D36',
    borderColor: '#144D36',
  },
  checkboxBoxUnchecked: {
    backgroundColor: '#FFFFFF',
    borderColor: '#68756E',
  },
  checkboxTick: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  checkboxBody: {
    flex: 1,
    gap: 4,
  },
  selectCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectCardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#17211C',
  },
  selectCardDesc: {
    fontSize: 12,
    color: '#47544D',
    lineHeight: 17,
  },
  consentStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  consentAcceptedText: {
    color: '#176B3E',
  },
  consentRequiredText: {
    color: '#47544D',
  },
  sexRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sexCard: {
    flex: 1,
    borderRadius: 4,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  sexText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#17211C',
  },
  sexTextActive: {
    color: '#144D36',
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
    backgroundColor: '#144D36',
    borderRadius: 4,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  disabledBtn: {
    backgroundColor: '#5E6B64',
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
    color: '#144D36',
    fontSize: 13,
    fontWeight: '600',
  },
  bottomSignOutWrap: {
    paddingTop: 12,
    alignItems: 'flex-start',
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#47544D',
  },
});
