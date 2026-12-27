'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import type { BiologicalSex } from '@afyattude/clinical-math';
import type { CoreSchemas } from '@afyattude/api-client';
import {
  CURRENT_KENYA_DPA_POLICY_VERSION,
  type EnrollmentStatus,
  type GlucoseUnit,
} from '@afyattude/shared-types';
import {
  bffAuth,
  extractErrorMessage,
  homeRouteFor,
  isApiError,
  webApiClient,
} from '@/lib/api';

function getFirstIncompleteStep(progress: CoreSchemas['OnboardingProgress']): 0 | 1 {
  if (!progress.account_completed) return 0;
  return 1;
}

function hasCompletedOnboarding(progress: CoreSchemas['OnboardingProgress']): boolean {
  return progress.account_completed && progress.profile_completed;
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1>(0);
  const [me, setMe] = useState<CoreSchemas['UserMeResponse'] | null>(null);
  const [enrollmentStatus, setEnrollmentStatus] = useState<EnrollmentStatus>('onboarding_incomplete');
  const [, setUnit] = useState<GlucoseUnit>('mmol_l');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(false);
  const [tosConsent, setTosConsent] = useState(false);

  const [age, setAge] = useState('');
  const [sex, setSex] = useState<BiologicalSex | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [conditionsRaw, setConditionsRaw] = useState('');
  const [medicationsRaw, setMedicationsRaw] = useState('');
  const [supportSystem, setSupportSystem] = useState('');

  const [saving, setSaving] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    setLoadingSession(true);
    setError(null);
    setMe(null);
    try {
      let res = await bffAuth.me();
      if (res.user.role !== 'member') {
        router.replace(homeRouteFor(res));
        return;
      }
      let savedProgress = await webApiClient.onboarding.getProgress();
      if (
        hasCompletedOnboarding(savedProgress) &&
        savedProgress.enrollment_status !== 'approved_active' &&
        savedProgress.enrollment_status !== 'paused'
      ) {
        savedProgress = await webApiClient.onboarding.complete();
        res = await bffAuth.me();
      }
      if (
        savedProgress.enrollment_status === 'approved_active' ||
        savedProgress.enrollment_status === 'paused'
      ) {
        router.replace('/member');
        return;
      }
      setMe(res);
      setEnrollmentStatus(savedProgress.enrollment_status);
      setUnit(res.user.preferred_glucose_unit);
      setFullName(res.user.full_name);
      setPhone(res.user.phone ?? '');
      setStep(getFirstIncompleteStep(savedProgress));
      const profile = res.profile;
      if (profile && savedProgress.profile_completed) {
        if (profile.age != null) setAge(String(profile.age));
        if (profile.biological_sex) setSex(profile.biological_sex);
        setHeightCm(String(profile.height_cm));
        setWeightKg(String(profile.baseline_weight_kg));
        setWaistCm(String(profile.baseline_waist_cm));
        setConditionsRaw((profile.medical_conditions ?? []).join(', '));
        setMedicationsRaw(
          (profile.medications_supplements ?? [])
            .map((item: unknown) => {
              if (typeof item !== 'object' || item === null || !('name' in item)) return '';
              return typeof item.name === 'string' ? item.name : '';
            })
            .filter(Boolean)
            .join(', '),
        );
        setSupportSystem(profile.support_system ?? '');
      }
    } catch (err) {
      setMe(null);
      if (isApiError(err, 401)) {
        router.replace('/login');
      } else {
        setError(extractErrorMessage(err));
      }
    } finally {
      setLoadingSession(false);
    }
  }, [router]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  async function continueFromProfile() {
    if (
      !sex ||
      !Number.isFinite(Number(age)) ||
      Number(age) <= 0 ||
      !Number.isFinite(Number(heightCm)) ||
      Number(heightCm) <= 0 ||
      !Number.isFinite(Number(weightKg)) ||
      Number(weightKg) <= 0 ||
      !Number.isFinite(Number(waistCm)) ||
      Number(waistCm) <= 0
    ) {
      setError('Complete your age, biological sex, height, weight, and waist measurements.');
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.onboarding.submitBaseline({
        age: Number(age),
        biological_sex: sex,
        height_cm: Number(heightCm),
        baseline_weight_kg: Number(weightKg),
        baseline_waist_cm: Number(waistCm),
        medical_conditions: conditionsRaw.split(',').map((item) => item.trim()).filter(Boolean),
        medications_supplements: medicationsRaw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
        support_system: supportSystem.trim() || null,
      });
      await webApiClient.onboarding.complete();
      const updated = await bffAuth.me();
      setMe(updated);
      setEnrollmentStatus(updated.enrollment_status);
      if (
        updated.enrollment_status === 'approved_active' ||
        updated.enrollment_status === 'paused'
      ) {
        router.replace(homeRouteFor(updated));
        return;
      }
      setError('Your profile was saved, but your account could not be activated. Please try again.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    try {
      await bffAuth.logout();
      router.replace('/login');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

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
        preferred_glucose_unit: 'mmol_l',
      });
      await Promise.all(
        [
          { consent_type: 'dpa_health_data' as const, granted: dpaHealthConsent },
          { consent_type: 'ai_draft_processing' as const, granted: aiDraftConsent },
          { consent_type: 'terms_of_service' as const, granted: tosConsent },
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

  if (loadingSession) {
    return (
      <main className="min-h-screen bg-white px-4 py-12 text-slate-900 flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading your secure onboarding session…</p>
      </main>
    );
  }

  if (!me && error) {
    return (
      <main className="min-h-screen bg-white px-4 py-12 text-slate-900 flex items-center justify-center">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div>
            <p className="text-sm font-bold text-[#0D6E4A]">Afyattude</p>
            <h1 className="mt-2 text-xl font-bold">We couldn’t load your session</h1>
          </div>
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void loadSession()}
              className="rounded-lg bg-[#0D6E4A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A583B]"
            >
              Retry
            </button>
            <Link href="/login" className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700">
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white text-slate-900 flex flex-col">
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between px-6 py-5">
        <Link href="/" className="text-base font-bold tracking-tight text-[#0D6E4A]">
          Afyattude
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          Sign out
        </button>
      </header>

      <div className="flex-1 flex items-center">
        <div className="w-full max-w-6xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            {enrollmentStatus === 'changes_requested' && me?.profile?.clinician_review_notes ? (
              <div role="status" className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                <strong>Clinician Requested Changes:</strong> {me.profile.clinician_review_notes}
              </div>
            ) : null}

            {statusMessage ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D6E4A]" />
                <span>{statusMessage}</span>
              </div>
            ) : null}

            {error ? (
              <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
                {error}
              </div>
            ) : null}

            {step === 0 ? (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">
                    Set up your account &amp; consents
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Step 1 of 2 · Review your details and required Kenya DPA (2019) consents.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Full name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none focus:ring-2 focus:ring-[#0D6E4A]/15"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Phone (optional)</span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 712 345 678"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none focus:ring-2 focus:ring-[#0D6E4A]/15"
                    />
                  </label>
                </div>

                <div className="space-y-2.5">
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
                      checked: tosConsent,
                      toggle: () => setTosConsent((v) => !v),
                      title: 'Terms & Clinical Safety',
                      desc: 'Accept the Afyattude Terms of Service and Clinical Safety Notice.',
                    },
                  ].map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={item.toggle}
                      className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${
                        item.checked
                          ? 'border-[1.5px] border-[#0D6E4A] bg-white'
                          : 'border border-dashed border-slate-300 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.checked
                              ? 'bg-[#0D6E4A] text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.checked ? 'Accepted' : 'Required'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
                    </button>
                  ))}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSaveAccountAndConsents}
                    disabled={saving}
                    data-action="consent.record"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D6E4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0A583B] transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <span>{saving ? 'Saving...' : 'Next'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">
                    Tell us about yourself to get started
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Step 2 of 2 · Baseline measurements help your care team personalise your plan.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">Biological sex</span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['female', 'male', 'other'] as const).map((option) => {
                      const active = sex === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setSex(option)}
                          className={`rounded-lg px-3 py-2.5 text-sm font-medium capitalize transition-colors ${
                            active
                              ? 'border-[1.5px] border-[#0D6E4A] bg-emerald-50/40 text-[#0D6E4A]'
                              : 'border border-dashed border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Age</span>
                    <input
                      type="number"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="35"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Height (cm)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="170"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Weight (kg)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="75"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Waist (cm)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={waistCm}
                      onChange={(e) => setWaistCm(e.target.value)}
                      placeholder="85"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Medical conditions (optional)</span>
                    <input
                      type="text"
                      value={conditionsRaw}
                      onChange={(e) => setConditionsRaw(e.target.value)}
                      placeholder="Prediabetes, Hypertension"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Support system (optional)</span>
                    <input
                      type="text"
                      value={supportSystem}
                      onChange={(e) => setSupportSystem(e.target.value)}
                      placeholder="Family or spouse"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Medications / supplements (optional)</span>
                  <input
                    type="text"
                    value={medicationsRaw}
                    onChange={(e) => setMedicationsRaw(e.target.value)}
                    placeholder="Comma-separated"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D6E4A] focus:outline-none"
                  />
                </label>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={continueFromProfile}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D6E4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0A583B] transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <span>{saving ? 'Saving...' : 'Get Started'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    className="text-sm font-medium text-[#0D6E4A] hover:underline"
                  >
                    Back to Account &amp; Consent
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-6 flex items-center justify-center">
            <img
              src="/wellness-onboarding.jpg"
              alt="Afyattude wellness onboarding illustration"
              className="w-full max-w-md object-contain"
            />
          </div>
        </div>
      </div>
    </main>
  );
}
