'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, UserPlus } from 'lucide-react';
import type { GlucoseUnit } from '@afyattude/shared-types';
import { bffAuth, extractErrorMessage, webApiClient } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [unit, setUnit] = useState<GlucoseUnit>('mmol_l');

  const [dpaHealthConsent, setDpaHealthConsent] = useState(false);
  const [aiDraftConsent, setAiDraftConsent] = useState(false);
  const [tosConsent, setTosConsent] = useState(false);
  const [fertilityConsent, setFertilityConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dpaHealthConsent || !aiDraftConsent || !tosConsent) {
      setError('Please accept all required Kenya Data Protection Act (2019) & Terms consents.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await bffAuth.register({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        password,
        preferred_glucose_unit: unit,
      });

      const consents: Array<{
        consent_type: 'dpa_health_data' | 'ai_draft_processing' | 'fertility_tracking' | 'terms_of_service';
        granted: boolean;
      }> = [
        { consent_type: 'dpa_health_data', granted: dpaHealthConsent },
        { consent_type: 'ai_draft_processing', granted: aiDraftConsent },
        { consent_type: 'terms_of_service', granted: tosConsent },
        { consent_type: 'fertility_tracking', granted: fertilityConsent },
      ];

      await Promise.all(
        consents.map((item) =>
          webApiClient.consent.record({
            consent_type: item.consent_type,
            policy_version: '2026-ke-dpa-v1',
            granted: item.granted,
          }),
        ),
      );

      router.push('/onboarding');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#17211C] flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#144D36]">
            <span>&larr; Back to Afyattude Hub</span>
          </Link>
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#144D36] text-[#FFFFFF]">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-[#17211C]">Create Afyattude Account</h1>
              <p className="text-xs text-[#47544D]">
                Includes Kenya Data Protection Act (2019) explicit consent registry
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-[#17211C]">Full Name</span>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Amina Wanjiru"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="amina@example.co.ke"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Phone (Optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 712 345 678"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Password (min 8 chars)</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Preferred Glucose Unit</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as GlucoseUnit)}
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              >
                <option value="mmol_l">mmol/L (Kenya Standard)</option>
                <option value="mg_dl">mg/dL</option>
              </select>
            </label>
          </div>

          <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#144D36] uppercase tracking-wide">
              <ShieldCheck className="h-4 w-4" />
              <span>Kenya DPA (2019) Explicit Consents</span>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
              <input
                type="checkbox"
                checked={dpaHealthConsent}
                onChange={(e) => setDpaHealthConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#144D36]"
              />
              <span>
                <strong>Required:</strong> I consent to Afyattude processing my sensitive metabolic
                health &amp; lab data under the Kenya Data Protection Act (2019).
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
              <input
                type="checkbox"
                checked={aiDraftConsent}
                onChange={(e) => setAiDraftConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#144D36]"
              />
              <span>
                <strong>Required:</strong> I consent to zero-retention AI drafting for clinician
                triage and curated progress reports (all clinical outputs require clinician sign-off).
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#17211C]">
              <input
                type="checkbox"
                checked={tosConsent}
                onChange={(e) => setTosConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#144D36]"
              />
              <span>
                <strong>Required:</strong> I accept the Afyattude Terms of Service &amp; Clinical
                Safety Notice.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#47544D]">
              <input
                type="checkbox"
                checked={fertilityConsent}
                onChange={(e) => setFertilityConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#144D36]"
              />
              <span>
                <strong>Optional:</strong> Enable PCOS &amp; Fertility cycle tracking module.
              </span>
            </label>
          </div>

          {error ? (
            <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-3.5 py-2.5 text-xs text-[#B3261E]">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            data-action="auth.register"
            data-consent-action="consent.record"
            className="w-full px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
          >
            {loading ? 'Creating Account & Recording Consents...' : 'Register & Continue to Onboarding'}
          </button>
          <span className="sr-only" data-action="consent.record" />
        </form>

        <div className="text-center text-xs text-[#47544D] border-t border-[#DFD6C7] pt-4">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[#144D36] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
