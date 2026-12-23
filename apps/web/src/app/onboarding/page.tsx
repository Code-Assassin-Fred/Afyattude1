'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import type { BiologicalSex } from '@afyattude/clinical-math';
import type { CoreSchemas } from '@afyattude/api-client';
import type { EnrollmentStatus, GlucoseUnit, MealTrackCode } from '@afyattude/shared-types';
import { AppShell } from '@/components/AppShell';
import { ScorecardFormValues, ScorecardWidget } from '@/components/ScorecardWidget';
import { bffAuth, extractErrorMessage, webApiClient } from '@/lib/api';

const CURRENT_KENYA_DPA_POLICY_VERSION = '2026-ke-dpa-v1';
const REQUIRED_ONBOARDING_CONSENTS = [
  'dpa_health_data',
  'ai_draft_processing',
  'terms_of_service',
] as const;

const TRACK_DETAILS: Array<{
  code: MealTrackCode;
  name: string;
  carbRange: string;
  description: string;
}> = [
  {
    code: 'liberal',
    name: 'Liberal Low-Carb (50–100g net carbs)',
    carbRange: 'Gentle Transition',
    description: 'Ideal for gradual Kenyan staple swaps (portion-controlled ugali, ndengu, sukuma).',
  },
  {
    code: 'moderate',
    name: 'Moderate Low-Carb (20–50g net carbs)',
    carbRange: 'Insulin Reversal Core',
    description: 'Afyattude flagship metabolic reset pairing Kenyan greens, fish/eggs, & avocado.',
  },
  {
    code: 'strict',
    name: 'Strict Therapeutic (< 20g net carbs)',
    carbRange: 'Clinician Supervised',
    description: 'Intensive insulin lowering for elevated HbA1c or clinician-guided targets.',
  },
];

export default function OnboardingPage() {
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [me, setMe] = useState<CoreSchemas['UserMeResponse'] | null>(null);
  const [enrollmentStatus, setEnrollmentStatus] = useState<EnrollmentStatus>('onboarding_incomplete');
  const [unit, setUnit] = useState<GlucoseUnit>('mmol_l');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(false);
  const [tosConsent, setTosConsent] = useState(false);
  const [fertilityConsent, setFertilityConsent] = useState(false);

  // Step 1: Baseline Profile
  const [age, setAge] = useState('38');
  const [sex, setSex] = useState<BiologicalSex>('female');
  const [heightCm, setHeightCm] = useState('165');
  const [weightKg, setWeightKg] = useState('84');
  const [waistCm, setWaistCm] = useState('94');
  const [conditionsRaw, setConditionsRaw] = useState('Prediabetes, Mild Hypertension');
  const [medicationsRaw, setMedicationsRaw] = useState('Metformin 500mg');
  const [supportSystem, setSupportSystem] = useState('Spouse & Nairobi walking group');
  const [fertilityOptIn, setFertilityOptIn] = useState(false);

  // Step 2: 7-Marker Scorecard
  const [scorecardValues, setScorecardValues] = useState<ScorecardFormValues>({
    waistCm: '94',
    systolicBp: '128',
    diastolicBp: '82',
    fastingGlucoseMmol: '6.1',
    hba1cPercent: '6.0',
    fastingInsulinUiuMl: '14.5',
    triglyceridesMmol: '1.9',
    hdlMmol: '1.15',
  });

  // Step 3: Track & SMART Goals
  const [trackCode, setTrackCode] = useState<MealTrackCode>('moderate');
  const [smartGoalsText, setSmartGoalsText] = useState(
    'Walk 20 minutes after supper 5 days/week\nSwap evening soda for sparkling water with lime',
  );

  // Step 4: Day-90 Future Self Letter
  const [letterText, setLetterText] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    bffAuth
      .me()
      .then(async (res) => {
        if (!active) return;
        setMe(res);
        setEnrollmentStatus(res.enrollment_status);
        setUnit(res.user.preferred_glucose_unit);
        setFullName(res.user.full_name);
        setPhone(res.user.phone ?? '');
        const consentResponse = await webApiClient.consent.list();
        const granted = new Set(
          consentResponse.records
            .filter(
              (record) =>
                record.policy_version === CURRENT_KENYA_DPA_POLICY_VERSION && record.granted,
            )
            .map((record) => record.consent_type),
        );
        if (REQUIRED_ONBOARDING_CONSENTS.every((consentType) => granted.has(consentType))) {
          setStep(1);
        }
        setFertilityConsent(granted.has('fertility_tracking'));
        if (res.profile) {
          if (res.profile.age) setAge(String(res.profile.age));
          if (res.profile.biological_sex) setSex(res.profile.biological_sex);
          setHeightCm(String(res.profile.height_cm));
          setWeightKg(String(res.profile.baseline_weight_kg));
          setWaistCm(String(res.profile.baseline_waist_cm));
          setScorecardValues((prev) => ({
            ...prev,
            waistCm: String(res.profile!.baseline_waist_cm),
          }));
          setTrackCode(res.profile.selected_track_code);
          setFertilityOptIn(Boolean(res.profile.fertility_module_enabled));
        }
      })
      .catch((err) => {
        if (active) {
          setError(extractErrorMessage(err));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveAccountAndConsents() {
    if (fullName.trim().length < 2) {
      setError('Enter your full name to continue.');
      return;
    }
    if (!dpaHealthConsent || !aiDraftConsent || !tosConsent) {
      setError('Please accept all required health data, AI processing, and Terms consents.');
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.auth.updateMe({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        preferred_glucose_unit: unit,
      });
      await Promise.all(
        [
          { consent_type: 'dpa_health_data' as const, granted: dpaHealthConsent },
          { consent_type: 'ai_draft_processing' as const, granted: aiDraftConsent },
          { consent_type: 'terms_of_service' as const, granted: tosConsent },
          { consent_type: 'fertility_tracking' as const, granted: fertilityConsent },
        ].map((consent) =>
          webApiClient.consent.record({
            ...consent,
            policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
          }),
        ),
      );
      setMe(await bffAuth.me());
      setStatusMessage('Account details and consent preferences saved.');
      setStep(1);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBaselineAndGoals() {
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const goals = smartGoalsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const conditions = conditionsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const medications = medicationsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name }));

      const profile = await webApiClient.onboarding.submitBaseline({
        age: Number(age),
        biological_sex: sex,
        height_cm: Number(heightCm),
        baseline_weight_kg: Number(weightKg),
        baseline_waist_cm: Number(waistCm),
        medical_conditions: conditions,
        medications_supplements: medications,
        support_system: supportSystem.trim() || null,
        fertility_module_enabled: fertilityOptIn,
        selected_track_code: trackCode,
        weekly_smart_goals: goals,
      });

      setEnrollmentStatus(profile.enrollment_status);
      setStatusMessage('Baseline profile & meal track saved.');
      setStep(4);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordScorecard() {
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.onboarding.recordScorecard({
        assessment_type: 'baseline',
        input_unit: 'mmol_l',
        weight_kg: Number(weightKg) || undefined,
        waist_cm: Number(scorecardValues.waistCm) || undefined,
        systolic_bp: Number(scorecardValues.systolicBp) || undefined,
        diastolic_bp: Number(scorecardValues.diastolicBp) || undefined,
        fasting_glucose: Number(scorecardValues.fastingGlucoseMmol) || undefined,
        hba1c_percent: Number(scorecardValues.hba1cPercent) || undefined,
        fasting_insulin_uiu_ml: Number(scorecardValues.fastingInsulinUiuMl) || undefined,
        triglycerides: Number(scorecardValues.triglyceridesMmol) || undefined,
        hdl: Number(scorecardValues.hdlMmol) || undefined,
      });
      setStatusMessage('Baseline 7-marker scorecard recorded cleanly.');
      setStep(3);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleLockFutureSelfLetter(e: React.FormEvent) {
    e.preventDefault();
    if (!letterText.trim()) {
      setError('Write a brief encouragement note to your Day-90 future self before locking.');
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.onboarding.lockFutureSelfLetter({
        letter_text: letterText.trim(),
      });
      setEnrollmentStatus('pending_clinician_approval');
      setStatusMessage('Day-90 Letter sealed! Your onboarding is now awaiting clinician review.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (enrollmentStatus === 'pending_clinician_approval') {
    return (
      <AppShell
        title="Onboarding & Baseline Scorecard"
        subtitle="Clinician-governed enrollment approval gate"
        userName={me?.user.full_name}
        userRole={me?.user.role}
        enrollmentStatus={enrollmentStatus}
        activeUnit={unit}
        onToggleUnit={() => setUnit((u) => (u === 'mmol_l' ? 'mg_dl' : 'mmol_l'))}
      >
        <div className="max-w-2xl mx-auto rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-8 text-center space-y-5">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF0DB] border border-[#F2C57C] text-[#A65107]">
            <Clock className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#FDF0DB] text-[#A65107] border border-[#F2C57C]">
              STATUS: AWAITING CLINICIAN REVIEW
            </span>
            <h2 className="text-2xl font-bold text-[#17211C]">Awaiting Clinician Review</h2>
            <p className="text-sm text-[#47544D] leading-relaxed">
              Thank you for completing your metabolic baseline, 7-marker scorecard, and Day-90
              Future Self letter. A licensed Afyattude clinician is reviewing your biomarkers to
              confirm your meal track and safety protocol before unlocking active journaling &amp; AI
              triage.
            </p>
          </div>
          <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4 text-left text-xs text-[#47544D] space-y-1.5">
            <p className="font-bold text-[#17211C]">What happens next?</p>
            <p>1. Your clinician reviews waist, BP, fasting glucose, HbA1c, insulin, lipids.</p>
            <p>2. They approve your Liberal / Moderate / Strict track (or request clarifications).</p>
            <p>3. You receive immediate access to Daily Check-Ins, Fasting Timer, and Meal Grid.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/member"
              className="px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928]"
            >
              Preview Member Workspace
            </Link>
            <button
              type="button"
              onClick={() => setEnrollmentStatus('onboarding_incomplete')}
              className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] text-[#17211C] border border-[#DFD6C7] text-sm font-semibold hover:bg-[#F3EDE3]"
            >
              Edit Onboarding Details
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Member onboarding and 7-marker scorecard"
      subtitle="Step-by-step metabolic intake before clinician enrollment sign-off"
      userName={me?.user.full_name}
      userRole={me?.user.role}
      enrollmentStatus={enrollmentStatus}
      activeUnit={unit}
      onToggleUnit={() => setUnit((u) => (u === 'mmol_l' ? 'mg_dl' : 'mmol_l'))}
    >
      <div className="space-y-6">
        {enrollmentStatus === 'changes_requested' && me?.profile?.clinician_review_notes ? (
          <div className="rounded-2xl bg-[#FDF0DB] border border-[#F2C57C] p-4 text-sm text-[#A65107]">
            <strong>Clinician Requested Changes:</strong> {me.profile.clinician_review_notes}
          </div>
        ) : null}

        {/* Stepper Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { num: 0 as const, label: '1. Account & Consents' },
            { num: 1 as const, label: '2. Baseline Profile' },
            { num: 2 as const, label: '3. 7-Marker Scorecard' },
            { num: 3 as const, label: '4. Track & SMART Goals' },
            { num: 4 as const, label: '5. Day-90 Letter Lock' },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              disabled={step === 0 && item.num !== 0}
              className={`px-4 py-3 rounded-xl text-left text-xs sm:text-sm font-semibold border transition-colors ${
                step === item.num
                  ? 'bg-[#144D36] text-[#FFFFFF] border-[#144D36]'
                  : 'bg-[#FFFFFF] text-[#17211C] border-[#DFD6C7] hover:bg-[#F3EDE3]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMessage ? (
          <div className="rounded-xl bg-[#E3F3EA] border border-[#9FD3B6] px-4 py-3 text-sm text-[#176B3E] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-4 py-3 text-sm text-[#B3261E]">
            {error}
          </div>
        ) : null}

        {step === 0 ? (
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#144D36]" />
              <h2 className="text-lg font-bold text-[#17211C]">Step 1: Account details &amp; consent</h2>
            </div>
            <p className="text-sm text-[#47544D]">
              Your account is ready. Set your profile and review these choices before starting health onboarding.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Full name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Phone (optional)</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 712 345 678"
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Preferred glucose unit</span>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as GlucoseUnit)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                >
                  <option value="mmol_l">mmol/L (Kenya Standard)</option>
                  <option value="mg_dl">mg/dL</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4 space-y-3">
              <p className="text-xs font-bold text-[#144D36] uppercase tracking-wide">
                Kenya DPA (2019) and Terms consents
              </p>
              <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
                <input type="checkbox" checked={dpaHealthConsent} onChange={(e) => setDpaHealthConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#144D36]" />
                <span><strong>Required:</strong> I consent to processing my sensitive metabolic health and lab data under the Kenya Data Protection Act (2019).</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
                <input type="checkbox" checked={aiDraftConsent} onChange={(e) => setAiDraftConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#144D36]" />
                <span><strong>Required:</strong> I consent to zero-retention AI drafting for clinician triage and curated reports; clinical outputs require clinician sign-off.</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
                <input type="checkbox" checked={tosConsent} onChange={(e) => setTosConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#144D36]" />
                <span><strong>Required:</strong> I accept the Afyattude Terms of Service and Clinical Safety Notice.</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#47544D]">
                <input type="checkbox" checked={fertilityConsent} onChange={(e) => setFertilityConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#144D36]" />
                <span><strong>Optional:</strong> Enable PCOS and fertility cycle tracking.</span>
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveAccountAndConsents}
                disabled={saving}
                data-action="consent.record"
                className="px-5 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save & continue to health onboarding'}
              </button>
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 space-y-5">
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-5 w-5 text-[#144D36]" />
              <h2 className="text-lg font-bold text-[#17211C]">Step 2: Clinical &amp; Anthropometric Baseline</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Age (years)</span>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Biological Sex</span>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as BiologicalSex)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Height (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Baseline Weight (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Baseline Waist (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={waistCm}
                  onChange={(e) => {
                    setWaistCm(e.target.value);
                    setScorecardValues((prev) => ({ ...prev, waistCm: e.target.value }));
                  }}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Support System</span>
                <input
                  type="text"
                  value={supportSystem}
                  onChange={(e) => setSupportSystem(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-[#17211C]">
                  Medical Conditions (comma-separated)
                </span>
                <input
                  type="text"
                  value={conditionsRaw}
                  onChange={(e) => setConditionsRaw(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-[#17211C]">
                  Current Medications / Supplements (comma-separated)
                </span>
                <input
                  type="text"
                  value={medicationsRaw}
                  onChange={(e) => setMedicationsRaw(e.target.value)}
                  className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#17211C]">
              <input
                type="checkbox"
                checked={fertilityOptIn}
                onChange={(e) => setFertilityOptIn(e.target.checked)}
                className="h-4 w-4 accent-[#144D36]"
              />
              <span>Enable optional PCOS &amp; Fertility Cycle tracking module</span>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-5 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928]"
              >
                Continue to 7-Marker Scorecard &rarr;
              </button>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <ScorecardWidget
            biologicalSex={sex}
            heightCm={Number(heightCm) || 165}
            weightKg={Number(weightKg) || 80}
            unit={unit}
            onToggleUnit={setUnit}
            values={scorecardValues}
            onChangeValues={setScorecardValues}
            onSubmitScorecard={handleRecordScorecard}
            submitting={saving}
          />
        ) : null}

        {step === 3 ? (
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-[#9A4A1E]" />
              <h2 className="text-lg font-bold text-[#17211C]">
                Step 3: Select Meal Track &amp; Weekly SMART Goals
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TRACK_DETAILS.map((track) => (
                <button
                  key={track.code}
                  type="button"
                  onClick={() => setTrackCode(track.code)}
                  className={`rounded-xl p-4 text-left border transition-colors space-y-2 ${
                    trackCode === track.code
                      ? 'bg-[#E3EFEA] border-[#144D36] text-[#0E3928]'
                      : 'bg-[#FAF7F2] border-[#DFD6C7] text-[#17211C] hover:bg-[#F3EDE3]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#9A4A1E]">
                      {track.carbRange}
                    </span>
                    {trackCode === track.code ? (
                      <CheckCircle2 className="h-4 w-4 text-[#144D36]" />
                    ) : null}
                  </div>
                  <p className="text-sm font-bold">{track.name}</p>
                  <p className="text-xs text-[#47544D] leading-relaxed">{track.description}</p>
                </button>
              ))}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#17211C]">
                Weekly SMART Goals (one per line)
              </span>
              <textarea
                rows={4}
                value={smartGoalsText}
                onChange={(e) => setSmartGoalsText(e.target.value)}
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>

            <div className="flex justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] text-sm font-semibold"
              >
                &larr; Back
              </button>
              <button
                type="button"
                onClick={handleSaveBaselineAndGoals}
                disabled={saving}
                data-action="onboarding.submit_baseline"
                className="px-5 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
              >
                {saving ? 'Saving Profile...' : 'Save Baseline & Continue to Day-90 Letter'}
              </button>
            </div>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#144D36]" />
              <h2 className="text-lg font-bold text-[#17211C]">
                Step 4: Day-90 Letter to Your Future Self
              </h2>
            </div>
            <p className="text-sm text-[#47544D]">
              This sealed reflection locks immediately and unlocks on Day 90 of your Afyattude
              metabolic reset. Write why your health and energy matter to you and your family.
            </p>

            <form onSubmit={handleLockFutureSelfLetter} className="space-y-4">
              <textarea
                rows={6}
                required
                value={letterText}
                onChange={(e) => setLetterText(e.target.value)}
                placeholder="Dear Day-90 Me, I started Afyattude today because..."
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-4 py-3 text-sm text-[#17211C]"
              />

              <div className="flex justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] text-sm font-semibold"
                >
                  &larr; Back
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  data-action="letter.lock_future_self"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9A4A1E] text-[#FFFFFF] text-sm font-semibold hover:bg-[#7D3A16] disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{saving ? 'Sealing Letter...' : 'Seal Day-90 Letter & Submit for Review'}</span>
                </button>
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
