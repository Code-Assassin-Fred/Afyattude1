import {
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  evaluate7MarkerScorecard,
  hdlMgDlToMmol,
  triglyceridesMgDlToMmol,
  type BiologicalSex,
  type ScorecardMarker,
} from '@afyattude/clinical-math';
import type { MealTrackCode, RiskBand } from '@afyattude/shared-types';
import { CURRENT_KENYA_DPA_POLICY_VERSION } from '@afyattude/shared-types';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import {
  ActionButton,
  Badge,
  Card,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
  UnitToggle,
  type ToneVariant,
} from '../../components/ThemeComponents';
import { useAuthSession } from '../../services/app-providers';
import {
  isAwaitingClinicianApproval,
} from '../../services/auth-session';
import { mobileApiClient } from '../../services/mobile-api';
import { convertDisplayGlucoseToMmol, getGlucoseUnitLabel } from '../../utils/glucose';

const MARKER_LABELS: Record<ScorecardMarker, string> = {
  waist_circumference: 'Waist Circumference',
  blood_pressure: 'Blood Pressure',
  fasting_blood_sugar: 'Fasting Blood Sugar',
  hba1c: 'HbA1c (%)',
  fasting_insulin: 'Fasting Insulin (uIU/mL)',
  triglycerides: 'Triglycerides',
  hdl: 'HDL Cholesterol',
};

const WIZARD_STEPS = [
  { key: 'account', title: 'Account & consent' },
  { key: 'baseline', title: 'About you' },
  { key: 'scorecard', title: 'Health markers' },
  { key: 'plan', title: 'Your plan' },
  { key: 'letter', title: 'Future-self note' },
] as const;

function riskBandTone(band: RiskBand | null): ToneVariant {
  if (band === 'highest') return 'danger';
  if (band === 'moderate') return 'warning';
  if (band === 'low') return 'success';
  return 'muted';
}

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: authLoading,
    sessionError,
    enrollmentStatus,
    profile,
    user,
    glucoseUnit,
    setGlucoseUnit,
    refreshSession,
    applyEnrollmentStatus,
    logout,
  } = useAuthSession();

  const [step, setStep] = useState<
    'account' | 'baseline' | 'scorecard' | 'plan' | 'letter' | 'awaiting'
  >(() =>
    isAwaitingClinicianApproval(enrollmentStatus) || enrollmentStatus === 'changes_requested'
      ? 'awaiting'
      : 'account',
  );

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(false);
  const [termsConsent, setTermsConsent] = useState(false);
  const [fertilityConsent, setFertilityConsent] = useState(
    Boolean(profile?.fertility_module_enabled),
  );
  // Step 1: Baseline & Track
  const [age, setAge] = useState('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [conditions, setConditions] = useState('');
  const [medications, setMedications] = useState('');
  const [supportSystem, setSupportSystem] = useState('');
  const [fertilityEnabled, setFertilityEnabled] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState<MealTrackCode | null>(null);
  const [smartGoals, setSmartGoals] = useState('');

  // Step 2: 7-Marker Scorecard
  const [systolicBp, setSystolicBp] = useState('');
  const [diastolicBp, setDiastolicBp] = useState('');
  const [fastingGlucoseInput, setFastingGlucoseInput] = useState('');
  const [hba1c, setHba1c] = useState('');
  const [fastingInsulin, setFastingInsulin] = useState('');
  const [triglyceridesInput, setTriglyceridesInput] = useState('');
  const [hdlInput, setHdlInput] = useState('');

  // Step 3: Day-90 Future Self Letter
  const [letterText, setLetterText] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [progressLoadFailed, setProgressLoadFailed] = useState(false);
  const [progressRetry, setProgressRetry] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const currentStepIndex = WIZARD_STEPS.findIndex((item) => item.key === step);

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
    setFertilityEnabled(Boolean(profile.fertility_module_enabled));
    setSelectedTrack(profile.selected_track_code);
    setSmartGoals(profile.weekly_smart_goals?.join('\n') ?? '');
  }, [profile, profileCompleted]);

  useEffect(() => {
    if (authLoading || sessionError || !isAuthenticated) return;
    let active = true;
    Promise.all([mobileApiClient.onboarding.getProgress(), mobileApiClient.consent.list()])
      .then(([progress, consentResponse]) => {
        if (!active) return;
        const granted = new Set(
          consentResponse.records
            .filter(
              (record) =>
                record.policy_version === CURRENT_KENYA_DPA_POLICY_VERSION && record.granted,
            )
            .map((record) => record.consent_type),
        );
        setFertilityConsent(granted.has('fertility_tracking'));
        setProfileCompleted(progress.profile_completed);
        if (progress.enrollment_status === 'approved_active') {
          router.replace('/(tabs)/today');
        } else if (
          progress.account_completed &&
          progress.profile_completed &&
          progress.scorecard_completed &&
          progress.plan_completed &&
          progress.letter_completed &&
          progress.enrollment_status === 'pending_clinician_approval'
        ) {
          setStep('awaiting');
        } else if (!progress.account_completed) {
          setStep('account');
        } else if (progress.enrollment_status === 'changes_requested') {
          setStep('baseline');
        } else if (!progress.profile_completed) {
          setStep('baseline');
        } else if (!progress.scorecard_completed) {
          setStep('scorecard');
        } else if (!progress.plan_completed) {
          setStep('plan');
        } else {
          setStep('letter');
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
  }, [authLoading, isAuthenticated, progressRetry, router, sessionError]);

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
        preferred_glucose_unit: glucoseUnit,
      });
      await Promise.all(
        [
          { consent_type: 'dpa_health_data' as const, granted: dpaHealthConsent },
          { consent_type: 'ai_draft_processing' as const, granted: aiDraftConsent },
          { consent_type: 'terms_of_service' as const, granted: termsConsent },
          { consent_type: 'fertility_tracking' as const, granted: fertilityConsent },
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

  const liveScorecard = useMemo(() => {
    try {
      const w = Number(weightKg);
      const h = Number(heightCm);
      const waist = Number(waistCm);
      const fbgRaw = Number(fastingGlucoseInput);
      const tgRaw = Number(triglyceridesInput);
      const hdlRaw = Number(hdlInput);
      const ins = Number(fastingInsulin);
      const a1c = Number(hba1c);
      const sbp = Number(systolicBp);
      const dbp = Number(diastolicBp);

      if (!biologicalSex) return null;

      const fbgMmol =
        Number.isFinite(fbgRaw) && fbgRaw > 0
          ? convertDisplayGlucoseToMmol(fbgRaw, glucoseUnit)
          : null;
      const tgMmol =
        Number.isFinite(tgRaw) && tgRaw > 0
          ? glucoseUnit === 'mg_dl'
            ? triglyceridesMgDlToMmol(tgRaw)
            : tgRaw
          : null;
      const hdlMmol =
        Number.isFinite(hdlRaw) && hdlRaw > 0
          ? glucoseUnit === 'mg_dl'
            ? hdlMgDlToMmol(hdlRaw)
            : hdlRaw
          : null;

      const evaluation = evaluate7MarkerScorecard(
        {
          waistCm: Number.isFinite(waist) && waist > 0 ? waist : null,
          systolicBp: Number.isFinite(sbp) && sbp > 0 ? sbp : null,
          diastolicBp: Number.isFinite(dbp) && dbp > 0 ? dbp : null,
          fastingGlucoseMmol: fbgMmol,
          hba1cPercent: Number.isFinite(a1c) && a1c > 0 ? a1c : null,
          fastingInsulinUiuMl: Number.isFinite(ins) && ins >= 0 ? ins : null,
          triglyceridesMmol: tgMmol,
          hdlMmol,
        },
        biologicalSex,
      );

      const bmi = w > 0 && h > 0 ? computeBmi(w, h) : null;
      const whtr = waist > 0 && h > 0 ? computeWhtr(waist, h) : null;
      const homaIr =
        fbgMmol !== null && Number.isFinite(ins) && ins >= 0
          ? computeHomaIrFromMmol(fbgMmol, ins)
          : null;

      return { evaluation, bmi, whtr, homaIr };
    } catch {
      return null;
    }
  }, [
    weightKg,
    heightCm,
    waistCm,
    fastingGlucoseInput,
    triglyceridesInput,
    hdlInput,
    fastingInsulin,
    hba1c,
    systolicBp,
    diastolicBp,
    glucoseUnit,
    biologicalSex,
  ]);

  const handleSaveBaselineAndPlan = async () => {
    setErrorMsg(null);
    const baselineValues = [Number(age), Number(heightCm), Number(weightKg), Number(waistCm)];
    if (
      !biologicalSex ||
      baselineValues.some((value) => !Number.isFinite(value) || value <= 0)
    ) {
      setErrorMsg('Complete your age, biological sex, height, weight, and waist measurements.');
      return;
    }
    if (!selectedTrack) {
      setErrorMsg('Choose a meal track to continue.');
      return;
    }
    if (!smartGoals.trim()) {
      setErrorMsg('Add at least one weekly goal to continue.');
      return;
    }
    const profileSex = biologicalSex;
    const profileTrack = selectedTrack;
    setLoading(true);
    try {
      const updated = await mobileApiClient.onboarding.submitBaseline({
        age: Number(age),
        biological_sex: profileSex,
        height_cm: Number(heightCm),
        baseline_weight_kg: Number(weightKg),
        baseline_waist_cm: Number(waistCm),
        medical_conditions: conditions
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        medications_supplements: medications
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
        support_system: supportSystem.trim() || null,
        fertility_module_enabled: fertilityEnabled,
        selected_track_code: profileTrack,
        weekly_smart_goals: smartGoals
          .split(/\r?\n/)
          .map((g) => g.trim())
          .filter(Boolean),
      });
      applyEnrollmentStatus(updated.enrollment_status, updated);
      setProfileCompleted(true);
      const progress = await mobileApiClient.onboarding.getProgress();
      const session = await refreshSession();
      setStep(
        progress.letter_completed &&
          session.enrollmentStatus === 'pending_clinician_approval'
          ? 'awaiting'
          : 'letter',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save baseline.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitScorecard = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await mobileApiClient.onboarding.recordScorecard({
        assessment_type: 'baseline',
        input_unit: glucoseUnit,
        weight_kg: Number(weightKg) || undefined,
        waist_cm: Number(waistCm) || undefined,
        systolic_bp: Number(systolicBp) || undefined,
        diastolic_bp: Number(diastolicBp) || undefined,
        fasting_glucose: Number(fastingGlucoseInput) || undefined,
        hba1c_percent: Number(hba1c) || undefined,
        fasting_insulin_uiu_ml: Number(fastingInsulin) || undefined,
        triglycerides: Number(triglyceridesInput) || undefined,
        hdl: Number(hdlInput) || undefined,
      });
      setStep('plan');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record 7-marker scorecard.');
    } finally {
      setLoading(false);
    }
  };

  const handleLockLetter = async () => {
    setErrorMsg(null);
    if (!letterText.trim()) {
      setErrorMsg('Write a short note to your future self before continuing.');
      return;
    }
    setLoading(true);
    try {
      await mobileApiClient.onboarding.lockFutureSelfLetter({
        letter_text: letterText.trim(),
      });
      const next = await refreshSession();
      if (next.enrollmentStatus === 'approved_active') {
        router.replace('/(tabs)/today');
      } else {
        setStep('awaiting');
        setInfoMsg('Your completed onboarding is now waiting for clinician review.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to lock Future Self Letter.');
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
        fertility_module_enabled: fertilityEnabled,
      });
      applyEnrollmentStatus(updated.enrollment_status, updated);
      setProfileCompleted(true);
      setStep('scorecard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save your baseline.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckApprovalStatus = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const next = await refreshSession();
      if (next.enrollmentStatus === 'approved_active') {
        router.replace('/(tabs)/today');
      } else {
        setInfoMsg(`Current enrollment status: ${next.enrollmentStatus ?? 'pending'}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh status.');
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
      <ScreenContainer>
        <StatusBanner title="Session check unavailable" message={errorMsg ?? sessionError} tone="danger" />
        <ActionButton
          actionId="auth.login"
          label="Retry session check"
          onPress={handleRetrySession}
        />
      </ScreenContainer>
    );
  }

  if (progressLoadFailed) {
    return (
      <ScreenContainer>
        <StatusBanner
          title="Onboarding progress unavailable"
          message={errorMsg ?? 'Unable to load your saved steps.'}
          tone="danger"
        />
        <ActionButton
          actionId="auth.login"
          label="Retry onboarding progress"
          onPress={handleRetryProgress}
        />
      </ScreenContainer>
    );
  }

  if (authLoading || loadingProgress) {
    return (
      <ScreenContainer>
        <View style={styles.progressLoading}>
          <ActivityIndicator size="large" color={afyattudeColors.primary} />
          <Text style={styles.progressLoadingText}>Checking your saved onboarding steps…</Text>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <View style={styles.wizardHeader}>
        <Text style={styles.brandName}>Afyattude</Text>
        <Text style={styles.wizardTitle}>Your profile, one step at a time</Text>
        <Text style={styles.wizardSubtitle}>This helps your care team personalise your plan.</Text>
      </View>
      {errorMsg ? <StatusBanner title="Onboarding error" message={errorMsg} tone="danger" /> : null}
      {infoMsg ? <StatusBanner title="Status update" message={infoMsg} tone="info" /> : null}

      {currentStepIndex >= 0 ? (
        <View style={styles.progressCard}>
          <View style={styles.progressHeading}>
            <Text style={styles.progressLabel}>
              STEP {currentStepIndex + 1} OF {WIZARD_STEPS.length}
            </Text>
            <Text style={styles.progressTitle}>{WIZARD_STEPS[currentStepIndex]?.title}</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${((currentStepIndex + 1) / WIZARD_STEPS.length) * 100}%` },
              ]}
            />
          </View>
          <View style={styles.progressDots}>
            {WIZARD_STEPS.map((item, index) => (
              <View
                key={item.key}
                style={[
                  styles.progressDot,
                  index <= currentStepIndex ? styles.progressDotActive : styles.progressDotIdle,
                ]}
              />
            ))}
          </View>
        </View>
      ) : null}

      {step === 'account' ? (
        <Card>
          <SectionTitle
            title="A few details before we begin"
            subtitle="Your account is ready. Review your details and choose your consent preferences."
          />
          <TextField label="Full name" value={fullName} onChangeText={setFullName} placeholder="Your name" />
          <TextField
            label="Phone number (optional)"
            value={phone}
            onChangeText={setPhone}
            placeholder="+254712345678"
            keyboardType="phone-pad"
          />
          <UnitToggle unit={glucoseUnit} onChange={setGlucoseUnit} />
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchLabel}>Health data processing (Required)</Text>
              <Text style={styles.switchHint}>I consent to processing my sensitive metabolic health and lab data under the Kenya Data Protection Act (2019).</Text>
            </View>
            <Switch value={dpaHealthConsent} onValueChange={setDpaHealthConsent} />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchLabel}>Clinician-gated AI drafting (Required)</Text>
              <Text style={styles.switchHint}>AI drafts support clinician triage and reports; clinical outputs require clinician sign-off.</Text>
            </View>
            <Switch value={aiDraftConsent} onValueChange={setAiDraftConsent} />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchLabel}>Terms of Service (Required)</Text>
              <Text style={styles.switchHint}>I accept the Afyattude Terms of Service and Clinical Safety Notice.</Text>
            </View>
            <Switch value={termsConsent} onValueChange={setTermsConsent} />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchLabel}>PCOS & fertility tracking (Optional)</Text>
              <Text style={styles.switchHint}>Enable optional cycle tracking and PCOS symptom correlation.</Text>
            </View>
            <Switch value={fertilityConsent} onValueChange={setFertilityConsent} />
          </View>
          <ActionButton
            actionId="consent.record"
            label="Save & continue to health onboarding"
            onPress={handleSaveAccountAndConsents}
            loading={loading}
          />
        </Card>
      ) : null}

      {step === 'baseline' ? (
        <Card>
          <SectionTitle
            title="Tell us about you"
            subtitle="These details help your care team understand your starting point."
          />
          <TextField label="Age" value={age} onChangeText={setAge} keyboardType="numeric" />
          <Text style={styles.subLabel}>Biological sex</Text>
          <View style={styles.optionRow}>
            {(['female', 'male', 'other'] as const).map((sex) => (
              <TouchableOpacity
                key={sex}
                style={[
                  styles.optionPill,
                  biologicalSex === sex ? styles.optionPillActive : styles.optionPillInactive,
                ]}
                onPress={() => setBiologicalSex(sex)}
              >
                <Text
                  style={[
                    styles.optionPillText,
                    biologicalSex === sex
                      ? styles.optionPillTextActive
                      : styles.optionPillTextInactive,
                  ]}
                >
                  {sex.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextField
            label="Height (cm)"
            value={heightCm}
            onChangeText={setHeightCm}
            keyboardType="decimal-pad"
          />
          <TextField
            label="Baseline weight (kg)"
            value={weightKg}
            onChangeText={setWeightKg}
            keyboardType="decimal-pad"
          />
          <TextField
            label="Baseline waist (cm)"
            value={waistCm}
            onChangeText={setWaistCm}
            keyboardType="decimal-pad"
          />
          <TextField
            label="Medical conditions (comma-separated)"
            value={conditions}
            onChangeText={setConditions}
            placeholder="Prediabetes, Hypertension"
          />
          <TextField
            label="Medications and supplements (comma-separated)"
            value={medications}
            onChangeText={setMedications}
            placeholder="Include dose if you know it"
          />
          <TextField
            label="Support system"
            value={supportSystem}
            onChangeText={setSupportSystem}
            placeholder="Spouse or family"
          />
          <View style={styles.navigationRow}>
            <ActionButton
              actionId="consent.record"
              label="Back"
              onPress={() => setStep('account')}
              variant="secondary"
            />
            <ActionButton
              actionId="onboarding.submit_baseline"
              label="Continue"
              onPress={continueFromBaseline}
            />
          </View>
        </Card>
      ) : null}

      {step === 'scorecard' ? (
        <Card>
          <SectionTitle
            title="Your health markers"
            subtitle="Add any recent results you have. Leave a field blank if you do not know it."
          />
          <UnitToggle unit={glucoseUnit} onChange={setGlucoseUnit} />

          <TextField
            label="Systolic BP (mmHg)"
            value={systolicBp}
            onChangeText={setSystolicBp}
            keyboardType="numeric"
          />
          <TextField
            label="Diastolic BP (mmHg)"
            value={diastolicBp}
            onChangeText={setDiastolicBp}
            keyboardType="numeric"
          />
          <TextField
            label={`Fasting Glucose (${getGlucoseUnitLabel(glucoseUnit)})`}
            value={fastingGlucoseInput}
            onChangeText={setFastingGlucoseInput}
            keyboardType="decimal-pad"
          />
          <TextField
            label="HbA1c (%)"
            value={hba1c}
            onChangeText={setHba1c}
            keyboardType="decimal-pad"
          />
          <TextField
            label="Fasting insulin (uIU/mL)"
            value={fastingInsulin}
            onChangeText={setFastingInsulin}
            keyboardType="decimal-pad"
          />
          <TextField
            label={`Triglycerides (${getGlucoseUnitLabel(glucoseUnit)})`}
            value={triglyceridesInput}
            onChangeText={setTriglyceridesInput}
            keyboardType="decimal-pad"
          />
          <TextField
            label={`HDL Cholesterol (${getGlucoseUnitLabel(glucoseUnit)})`}
            value={hdlInput}
            onChangeText={setHdlInput}
            keyboardType="decimal-pad"
          />

          {liveScorecard ? (
            <View style={styles.previewBox}>
              <Text style={styles.previewHeading}>Deterministic Clinical Preview</Text>
              <Text style={styles.previewMetric}>
                BMI: {liveScorecard.bmi ?? '—'} kg/m² • WHtR: {liveScorecard.whtr ?? '—'} (Target
                &lt; 0.50) • HOMA-IR: {liveScorecard.homaIr ?? '—'}
              </Text>
              <Badge
                label={`Overall Risk: ${liveScorecard.evaluation.summary.overallRisk.toUpperCase()}`}
                tone={riskBandTone(liveScorecard.evaluation.summary.overallRisk)}
              />
              {(Object.keys(MARKER_LABELS) as ScorecardMarker[]).map((marker) => (
                <View key={marker} style={styles.markerRow}>
                  <Text style={styles.markerName}>{MARKER_LABELS[marker]}</Text>
                  <Badge
                    label={(liveScorecard.evaluation.markers[marker] ?? 'unassessed').toUpperCase()}
                    tone={riskBandTone(liveScorecard.evaluation.markers[marker])}
                  />
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.navigationRow}>
            <ActionButton
              actionId="onboarding.submit_baseline"
              label="Back"
              onPress={() => setStep('baseline')}
              variant="secondary"
            />
            <ActionButton
              actionId="scorecard.record_baseline"
              label="Continue"
              onPress={handleSubmitScorecard}
              loading={loading}
            />
          </View>
        </Card>
      ) : null}

      {step === 'plan' ? (
        <Card>
          <SectionTitle
            title="Choose a starting plan"
            subtitle="Your clinician will review this choice alongside your health profile."
          />
          <Text style={styles.subLabel}>Preferred Afyattude meal track</Text>
          <View style={styles.optionRow}>
            {(['liberal', 'moderate', 'strict'] as const).map((track) => (
              <TouchableOpacity
                key={track}
                style={[
                  styles.optionPill,
                  selectedTrack === track ? styles.optionPillActive : styles.optionPillInactive,
                ]}
                onPress={() => setSelectedTrack(track)}
              >
                <Text
                  style={[
                    styles.optionPillText,
                    selectedTrack === track
                      ? styles.optionPillTextActive
                      : styles.optionPillTextInactive,
                  ]}
                >
                  {track.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextField
            label="One or more weekly goals (separate each with a new line)"
            value={smartGoals}
            onChangeText={setSmartGoals}
            placeholder="For example: take a 20-minute walk after dinner"
            multiline
          />
          <View style={styles.switchRow}>
            <Text style={styles.subLabel}>Enable PCOS & fertility tracking</Text>
            <Switch
              value={fertilityEnabled}
              onValueChange={setFertilityEnabled}
              trackColor={{ false: afyattudeColors.mutedBorder, true: afyattudeColors.primary }}
              thumbColor={afyattudeColors.card}
            />
          </View>
          <ActionButton
            actionId="scorecard.record_baseline"
            label="Back"
            onPress={() => setStep('scorecard')}
            variant="secondary"
          />
          <ActionButton
            actionId="onboarding.submit_baseline"
            label="Save and continue"
            onPress={handleSaveBaselineAndPlan}
            loading={loading}
          />
        </Card>
      ) : null}

      {step === 'letter' ? (
        <Card>
          <SectionTitle
            title="A note for your future self"
            subtitle="Write a few words to revisit on Day 90 of your Afyattude journey."
          />
          <TextField
            label="Your message to Day-90 future you"
            value={letterText}
            onChangeText={setLetterText}
            placeholder="What are you hoping to feel or achieve?"
            multiline
          />
          <ActionButton
            actionId="onboarding.submit_baseline"
            label="Back"
            onPress={() => setStep('plan')}
            variant="secondary"
          />
          <ActionButton
            actionId="letter.lock_future_self"
            label="Lock letter and submit for clinician review"
            onPress={handleLockLetter}
            loading={loading}
          />
        </Card>
      ) : null}

      {step === 'awaiting' ? (
        <Card elevated>
          <SectionTitle
            title="Awaiting clinician approval"
            subtitle="Your safety gate protects your metabolic protocol"
          />
          <Badge
            label={`Status: ${(enrollmentStatus ?? 'pending_clinician_approval').replace(/_/g, ' ').toUpperCase()}`}
            tone={enrollmentStatus === 'changes_requested' ? 'danger' : 'warning'}
          />
          <StatusBanner
            title={
              enrollmentStatus === 'changes_requested'
                ? 'Clinician Requested Updates'
                : 'Clinician Review In Progress'
            }
            message={
              profile?.clinician_review_notes ??
              'Dr. Joseph or your assigned Afyattude clinician is reviewing your baseline biomarkers and meal track. Daily logging, fasting timer, and AI triage unlock automatically once approved.'
            }
            tone={enrollmentStatus === 'changes_requested' ? 'warning' : 'info'}
          />
          <ActionButton
            actionId="onboarding.submit_baseline"
            label="Update baseline details"
            onPress={() => setStep('baseline')}
            variant="secondary"
          />
          <ActionButton
            actionId="auth.login"
            label="Check approval status now"
            onPress={handleCheckApprovalStatus}
            loading={loading}
          />
          <ActionButton
            actionId="auth.logout"
            label="Sign out"
            onPress={async () => {
              await logout();
              router.replace('/(auth)/login');
            }}
            variant="secondary"
          />
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  progressLoading: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
  },
  progressLoadingText: {
    color: afyattudeColors.inkSecondary,
    fontSize: 13,
  },
  wizardHeader: {
    gap: 3,
    paddingVertical: 8,
  },
  brandName: {
    color: afyattudeColors.primary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  wizardTitle: {
    color: afyattudeColors.inkPrimary,
    fontSize: 23,
    fontWeight: '700',
  },
  wizardSubtitle: {
    color: afyattudeColors.inkSecondary,
    fontSize: 13,
  },
  progressCard: {
    backgroundColor: afyattudeColors.card,
    borderColor: afyattudeColors.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  progressHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  progressLabel: {
    color: afyattudeColors.primary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  progressTitle: {
    color: afyattudeColors.inkPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 5,
    overflow: 'hidden',
    borderRadius: 99,
    backgroundColor: afyattudeColors.mutedSurface,
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: afyattudeColors.primary,
  },
  progressDots: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  navigationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  progressDotActive: {
    backgroundColor: afyattudeColors.primary,
  },
  progressDotIdle: {
    backgroundColor: afyattudeColors.mutedBorder,
  },
  subLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: afyattudeColors.inkSecondary,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionPill: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
  },
  optionPillActive: {
    backgroundColor: afyattudeColors.primarySoft,
    borderColor: afyattudeColors.primary,
  },
  optionPillInactive: {
    backgroundColor: afyattudeColors.surfaceSubtle,
    borderColor: afyattudeColors.border,
  },
  optionPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionPillTextActive: {
    color: afyattudeColors.primaryTextOnSoft,
  },
  optionPillTextInactive: {
    color: afyattudeColors.inkSecondary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchTextWrap: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: afyattudeColors.inkPrimary,
  },
  switchHint: {
    fontSize: 11,
    color: afyattudeColors.inkSecondary,
    lineHeight: 15,
  },
  previewBox: {
    backgroundColor: afyattudeColors.surfaceSubtle,
    borderColor: afyattudeColors.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  previewHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: afyattudeColors.inkPrimary,
  },
  previewMetric: {
    fontSize: 13,
    color: afyattudeColors.inkSecondary,
  },
  markerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  markerName: {
    fontSize: 13,
    color: afyattudeColors.inkPrimary,
  },
});
