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
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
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
  CURRENT_KENYA_DPA_POLICY_VERSION,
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

function riskBandTone(band: RiskBand | null): ToneVariant {
  if (band === 'highest') return 'danger';
  if (band === 'moderate') return 'warning';
  if (band === 'low') return 'success';
  return 'muted';
}

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    enrollmentStatus,
    profile,
    user,
    glucoseUnit,
    setGlucoseUnit,
    refreshSession,
    applyEnrollmentStatus,
    logout,
  } = useAuthSession();

  const [step, setStep] = useState<'account' | 'baseline' | 'scorecard' | 'letter' | 'awaiting'>(() =>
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
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '34');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex>(
    profile?.biological_sex ?? 'female',
  );
  const [heightCm, setHeightCm] = useState(profile?.height_cm ? String(profile.height_cm) : '165');
  const [weightKg, setWeightKg] = useState(
    profile?.baseline_weight_kg ? String(profile.baseline_weight_kg) : '78',
  );
  const [waistCm, setWaistCm] = useState(
    profile?.baseline_waist_cm ? String(profile.baseline_waist_cm) : '92',
  );
  const [conditions, setConditions] = useState('');
  const [supportSystem, setSupportSystem] = useState('Family household');
  const [fertilityEnabled, setFertilityEnabled] = useState(
    Boolean(profile?.fertility_module_enabled),
  );
  const [selectedTrack, setSelectedTrack] = useState<MealTrackCode>(
    profile?.selected_track_code ?? 'moderate',
  );
  const [smartGoals, setSmartGoals] = useState(
    'Walk 30 mins daily after dinner, swap white ugali for millet or cauliflower rice',
  );

  // Step 2: 7-Marker Scorecard
  const [systolicBp, setSystolicBp] = useState('126');
  const [diastolicBp, setDiastolicBp] = useState('82');
  const [fastingGlucoseInput, setFastingGlucoseInput] = useState(
    glucoseUnit === 'mg_dl' ? '108' : '6.0',
  );
  const [hba1c, setHba1c] = useState('5.9');
  const [fastingInsulin, setFastingInsulin] = useState('11.2');
  const [triglyceridesInput, setTriglyceridesInput] = useState(
    glucoseUnit === 'mg_dl' ? '155' : '1.75',
  );
  const [hdlInput, setHdlInput] = useState(glucoseUnit === 'mg_dl' ? '44' : '1.14');

  // Step 3: Day-90 Future Self Letter
  const [letterText, setLetterText] = useState(
    'Dear Future Self, I committed to 90 days of steady energy, lower fasting glucose, and nourishing Kenyan whole foods.',
  );

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    mobileApiClient.consent
      .list()
      .then(({ records }) => {
        if (!active) return;
        const granted = new Set(
          records
            .filter(
              (record) =>
                record.policy_version === CURRENT_KENYA_DPA_POLICY_VERSION && record.granted,
            )
            .map((record) => record.consent_type),
        );
        if (
          granted.has('dpa_health_data') &&
          granted.has('ai_draft_processing') &&
          granted.has('terms_of_service')
        ) {
          setStep('baseline');
        }
        setFertilityConsent(granted.has('fertility_tracking'));
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load consent history.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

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

  const handleSubmitBaseline = async () => {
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
          .map((c) => c.trim())
          .filter(Boolean),
        support_system: supportSystem.trim() || null,
        fertility_module_enabled: fertilityEnabled,
        selected_track_code: selectedTrack,
        weekly_smart_goals: smartGoals
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
      });
      applyEnrollmentStatus(updated.enrollment_status, updated);
      setStep('scorecard');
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
      setStep('letter');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record 7-marker scorecard.');
    } finally {
      setLoading(false);
    }
  };

  const handleLockLetter = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await mobileApiClient.onboarding.lockFutureSelfLetter({
        letter_text: letterText.trim(),
      });
      await refreshSession();
      setStep('awaiting');
      setInfoMsg('Your baseline, 7-marker scorecard, and Day-90 Letter are queued for clinician review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to lock Future Self Letter.');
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

  return (
    <ScreenContainer>
      {errorMsg ? <StatusBanner title="Onboarding error" message={errorMsg} tone="danger" /> : null}
      {infoMsg ? <StatusBanner title="Status update" message={infoMsg} tone="info" /> : null}

      <View style={styles.stepBar}>
        {(['account', 'baseline', 'scorecard', 'letter', 'awaiting'] as const).map((s, idx) => (
          <TouchableOpacity
            key={s}
            style={[styles.stepChip, step === s ? styles.stepChipActive : styles.stepChipInactive]}
            onPress={() => setStep(s)}
            disabled={step === 'account' && s !== 'account'}
          >
            <Text
              style={[
                styles.stepChipText,
                step === s ? styles.stepChipTextActive : styles.stepChipTextInactive,
              ]}
            >
              {`${idx + 1}. ${s === 'account' ? 'Profile & Consents' : s === 'awaiting' ? 'Review' : s.charAt(0).toUpperCase() + s.slice(1)}`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {step === 'account' ? (
        <Card>
          <SectionTitle
            title="Step 1: Account details & consent"
            subtitle="Your account is ready. Set your profile and review these choices before health onboarding."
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
            title="Step 2: Baseline & Meal Track"
            subtitle="Used for deterministic BMI, WHtR, and clinician-approved targets"
          />
          <TextField label="Age" value={age} onChangeText={setAge} keyboardType="numeric" />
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
            label="Support system"
            value={supportSystem}
            onChangeText={setSupportSystem}
            placeholder="Spouse or family"
          />

          <Text style={styles.subLabel}>Preferred Afyattude Meal Track</Text>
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
            label="Weekly SMART goals"
            value={smartGoals}
            onChangeText={setSmartGoals}
            multiline
          />

          <View style={styles.switchRow}>
            <Text style={styles.subLabel}>Enable PCOS & Fertility Tracking</Text>
            <Switch
              value={fertilityEnabled}
              onValueChange={setFertilityEnabled}
              trackColor={{ false: afyattudeColors.mutedBorder, true: afyattudeColors.primary }}
              thumbColor={afyattudeColors.card}
            />
          </View>

          <ActionButton
            actionId="onboarding.submit_baseline"
            label="Save baseline and continue"
            onPress={handleSubmitBaseline}
            loading={loading}
          />
        </Card>
      ) : null}

      {step === 'scorecard' ? (
        <Card>
          <SectionTitle
            title="Step 2: 7-Marker Risk Scorecard"
            subtitle="Toggle between mmol/L and mg/dL — all calculations remain 100% deterministic"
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

          <ActionButton
            actionId="scorecard.record_baseline"
            label="Submit 7-marker scorecard"
            onPress={handleSubmitScorecard}
            loading={loading}
          />
        </Card>
      ) : null}

      {step === 'letter' ? (
        <Card>
          <SectionTitle
            title="Step 3: Day-90 Letter to Future Self"
            subtitle="Locked securely in your vault until Day 90 of your Afyattude journey"
          />
          <TextField
            label="Your message to Day-90 future you"
            value={letterText}
            onChangeText={setLetterText}
            multiline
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
  stepBar: {
    flexDirection: 'row',
    gap: 6,
  },
  stepChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  stepChipActive: {
    backgroundColor: afyattudeColors.primary,
    borderColor: afyattudeColors.primary,
  },
  stepChipInactive: {
    backgroundColor: afyattudeColors.card,
    borderColor: afyattudeColors.border,
  },
  stepChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stepChipTextActive: {
    color: afyattudeColors.onPrimary,
  },
  stepChipTextInactive: {
    color: afyattudeColors.inkSecondary,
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
