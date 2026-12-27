'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, UserPlus } from 'lucide-react';
import { bffAuth, extractErrorMessage, homeRouteFor, isApiError } from '@/lib/api';
import {
  firebaseAuthErrorMessage,
  consumeGoogleRedirect,
  registerWithEmail,
  reloadCurrentFirebaseUser,
  resendVerificationEmail,
  signInWithGoogle,
} from '@/lib/firebase';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const redirectResult = useRef<ReturnType<typeof consumeGoogleRedirect> | null>(null);

  async function completeRegistration(
    firebaseUser: Awaited<ReturnType<typeof registerWithEmail>>,
    name = firebaseUser.displayName ?? '',
  ) {
    await bffAuth.exchangeFirebase({
      id_token: await firebaseUser.getIdToken(),
      full_name: name.trim() || undefined,
      create_account: true,
    });
    router.replace('/onboarding');
  }

  useEffect(() => {
    let active = true;
    redirectResult.current ??= consumeGoogleRedirect();
    redirectResult.current
      .then(async (firebaseUser) => {
        if (firebaseUser) {
          await completeRegistration(firebaseUser);
        } else if (active) {
          router.replace(homeRouteFor(await bffAuth.me()));
        }
      })
      .catch((err: unknown) => {
        if (active && !isApiError(err, 401)) {
          setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (checkingSession) return;
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    setNeedsVerification(false);
    try {
      const firebaseUser = await registerWithEmail(email.trim(), password, fullName);
      if (!firebaseUser.emailVerified) {
        setNeedsVerification(true);
        setInfo(
          `Account created! We sent a verification link to ${firebaseUser.email ?? 'your email'}. Verify your email first, then click Continue.`,
        );
        return;
      }
      await completeRegistration(firebaseUser, fullName);
    } catch (err) {
      setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckVerification() {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const firebaseUser = await reloadCurrentFirebaseUser();
      if (!firebaseUser || !firebaseUser.emailVerified) {
        setInfo('Email is not verified yet. Open the link in your inbox, then click Continue.');
        return;
      }
      await completeRegistration(firebaseUser, fullName);
    } catch (err) {
      setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await resendVerificationEmail();
      setInfo('Verification email resent. Check your inbox (and spam folder).');
    } catch (err) {
      setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleRegister() {
    if (checkingSession) return;
    setLoading(true);
    setError(null);
    try {
      const firebaseUser = await signInWithGoogle();
      if (firebaseUser) {
        await completeRegistration(firebaseUser);
      }
    } catch (err) {
      setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#17211C] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] border border-[#DFD6C7] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#144D36]">
            <span>&larr; Back to Afyattude Hub</span>
          </Link>
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#144D36] text-[#FFFFFF]">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
                  <h1 className="text-xl font-bold text-[#17211C]">Create your account</h1>
                  <p className="text-xs text-[#47544D]">
                    A few steps now, then you can begin your Afyattude journey.
                  </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleRegister}
          disabled={loading || checkingSession}
          data-action="auth.register"
          aria-label="Continue with Google"
          className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#17211C] hover:bg-[#F3EDE3] disabled:cursor-not-allowed disabled:bg-[#EAE2D6] disabled:text-[#68756E] disabled:border-[#DFD6C7]"
        >
          <span className="mr-2 font-bold text-[#4285F4]">G</span>
          Continue with Google
        </button>
        <div className="text-center text-xs text-[#47544D]">or sign up with email</div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Full name</span>
            <input
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Email address</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Password (minimum 8 characters)</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Confirm password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your password"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>

          {info ? (
            <div className="rounded-xl bg-[#E3EFEA] border border-[#176B3E]/30 px-3.5 py-2.5 text-xs text-[#0E3928]">
              {info}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-3.5 py-2.5 text-xs text-[#B3261E]">
              {error}
            </div>
          ) : null}

          {needsVerification ? (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={handleCheckVerification}
                disabled={loading}
                className="w-full rounded-xl bg-[#9A4A1E] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:opacity-95 disabled:opacity-60"
              >
                I&apos;ve verified — Continue
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#17211C] hover:bg-[#F3EDE3] disabled:opacity-60"
              >
                Resend verification email
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading || checkingSession}
            data-action="auth.register"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:cursor-not-allowed disabled:bg-[#EAE2D6] disabled:text-[#68756E]"
          >
            <span>
              {checkingSession ? 'Checking session...' : loading ? 'Creating account...' : 'Create account & continue'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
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
