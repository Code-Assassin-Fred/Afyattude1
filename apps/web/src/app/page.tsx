'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ClipboardCheck,
  HeartPulse,
  LockKeyhole,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
} from 'lucide-react';
import { bffAuth, extractErrorMessage, homeRouteFor, isApiError } from '@/lib/api';

const QUICK_ROLES = [
  {
    role: 'member',
    title: 'Member Workspace',
    subtitle: 'Fasting timer, daily <60s check-in, Kenyan meal grid, AI triage & Day-90 vault.',
    href: '/member',
    defaultEmail: 'amina.member@afyattude.org',
    icon: HeartPulse,
    badgeBg: 'bg-[#E3EFEA]',
    badgeText: 'text-[#0E3928]',
  },
  {
    role: 'clinician',
    title: 'Clinician Console',
    subtitle: 'Enrollment gatekeeper, risk cohort, meal audit, AI triage & curated report release.',
    href: '/clinician',
    defaultEmail: 'dr.wanjiku@afyattude.org',
    icon: Stethoscope,
    badgeBg: 'bg-[#F8EAE1]',
    badgeText: 'text-[#9A4A1E]',
  },
  {
    role: 'admin',
    title: 'Admin Console',
    subtitle: '4-scope AI provider routing, user lifecycle, KFCT foods, audit log & Kenya DPA.',
    href: '/admin',
    defaultEmail: 'admin@afyattude.org',
    icon: SlidersHorizontal,
    badgeBg: 'bg-[#E4EFF9]',
    badgeText: 'text-[#18538A]',
  },
] as const;

export default function HomePage() {
  const router = useRouter();
  const [email, setEmail] = useState('amina.member@afyattude.org');
  const [password, setPassword] = useState('AfyattudeDemo123!');
  const [targetRoute, setTargetRoute] = useState('/member');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    bffAuth
      .me()
      .then((me) => {
        if (active) router.replace(homeRouteFor(me));
      })
      .catch((cause: unknown) => {
        if (active && !isApiError(cause, 401)) {
          setError(extractErrorMessage(cause));
        }
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleQuickSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await bffAuth.login({ email, password });
      router.push(homeRouteFor(await bffAuth.me()));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#17211C]">
      <header className="bg-[#FFFFFF] border-b border-[#DFD6C7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#144D36] text-[#FFFFFF] font-bold text-lg">
              A
            </span>
            <div>
              <p className="text-lg font-bold text-[#17211C]">Afyattude</p>
              <p className="text-xs text-[#47544D]">
                Kenyan Metabolic Wellness &amp; Insulin Resistance Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#FAF7F2] text-[#17211C] border border-[#DFD6C7] hover:bg-[#F3EDE3]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#144D36] text-[#FFFFFF] hover:bg-[#0E3928]"
            >
              Register Member
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Hero Banner */}
        <section className="rounded-2xl bg-[#144D36] text-[#FFFFFF] p-6 sm:p-10 border border-[#0E3928] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0E3928] border border-[#176B3E] text-xs font-semibold text-[#E3EFEA]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#9FD3B6]" />
              <span>Kenya DPA 2019 · Clinician-Governed AI · KFCT 2018 Grounded</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Clinical metabolic care built for Kenyan plates and family tables.
            </h1>
            <p className="text-sm sm:text-base text-[#E3EFEA] leading-relaxed">
              From deterministic 7-marker risk scorecards and 12-week fasting protocols to
              clinician-approved AI triage and multi-provider routing—every high-risk clinical
              action is governed by a licensed clinician.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#9A4A1E] text-[#FFFFFF] text-sm font-semibold hover:bg-[#7D3A16]"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Start Onboarding &amp; Scorecard</span>
              </Link>
              <Link
                href="/member"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFFFF] text-[#144D36] text-sm font-semibold hover:bg-[#E3EFEA]"
              >
                <span>Open Member Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Quick Demo Sign-In Launcher */}
          <div className="lg:col-span-5 rounded-2xl bg-[#FFFFFF] text-[#17211C] p-6 border border-[#DFD6C7] space-y-4">
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-[#144D36]" />
              <h2 className="text-base font-bold">Quick Role Launcher &amp; BFF Sign-In</h2>
            </div>
            <p className="text-xs text-[#47544D]">
              Select a workspace preset or enter credentials. Sessions use{' '}
              <code className="bg-[#F3EDE3] px-1 rounded">httpOnly</code> BFF cookies.
            </p>

            <div className="grid grid-cols-3 gap-2">
              {QUICK_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => {
                    setEmail(item.defaultEmail);
                    setTargetRoute(item.href);
                  }}
                  className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    targetRoute === item.href
                      ? 'bg-[#144D36] text-[#FFFFFF] border-[#144D36]'
                      : 'bg-[#FAF7F2] text-[#17211C] border-[#DFD6C7] hover:bg-[#F3EDE3]'
                  }`}
                >
                  {item.role.toUpperCase()}
                </button>
              ))}
            </div>

            <form onSubmit={handleQuickSignIn} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#17211C]">Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
                />
              </label>

              {error ? (
                <div className="rounded-lg bg-[#FCE8E6] border border-[#F2B2AD] px-3 py-2 text-xs text-[#B3261E]">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                data-action="auth.login"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:cursor-not-allowed disabled:bg-[#EAE2D6] disabled:text-[#68756E]"
              >
                <span>{loading ? 'Signing in...' : 'Sign In & Launch Workspace'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>

        {/* Role Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {QUICK_ROLES.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 space-y-3 hover:border-[#144D36] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${card.badgeBg} ${card.badgeText}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="capitalize">{card.role}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#68756E] group-hover:text-[#144D36]" />
                </div>
                <h3 className="text-lg font-bold text-[#17211C]">{card.title}</h3>
                <p className="text-sm text-[#47544D] leading-relaxed">{card.subtitle}</p>
              </Link>
            );
          })}
        </section>
      </main>
    </div>
  );
}
