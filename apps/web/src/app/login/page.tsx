'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { bffAuth, extractErrorMessage, homeRouteFor, isApiError } from '@/lib/api';
import {
  consumeGoogleRedirect,
  firebaseAuthErrorMessage,
  reloadCurrentFirebaseUser,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
} from '@/lib/firebase';

function GoogleGIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const redirectResult = useRef<ReturnType<typeof consumeGoogleRedirect> | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function exchangeFirebaseOrProvision(firebaseUser: {
    getIdToken: (forceRefresh?: boolean) => Promise<string>;
    displayName?: string | null;
  }) {
    const idToken = await firebaseUser.getIdToken(true);
    try {
      await bffAuth.exchangeFirebase({
        id_token: idToken,
        create_account: false,
      });
    } catch (err) {
      if (!isApiError(err, 404)) {
        throw err;
      }
      await bffAuth.exchangeFirebase({
        id_token: idToken,
        full_name: firebaseUser.displayName?.trim() || undefined,
        create_account: true,
      });
    }
  }

  useEffect(() => {
    let active = true;
    redirectResult.current ??= consumeGoogleRedirect();
    redirectResult.current
      .then(async (firebaseUser) => {
        if (firebaseUser) {
          await exchangeFirebaseOrProvision(firebaseUser);
        }
        if (active) router.replace(homeRouteFor(await bffAuth.me()));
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
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (checkingSession) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    setNeedsVerification(false);
    try {
      const firebaseUser = await signInWithEmail(email.trim(), password);
      if (!firebaseUser.emailVerified) {
        setNeedsVerification(true);
        setInfo(
          `Verify ${firebaseUser.email ?? 'your email'} using the link we sent to your inbox before continuing.`,
        );
        return;
      }
      await exchangeFirebaseOrProvision(firebaseUser);
      const me = await bffAuth.me();
      setRedirecting(true);
      router.replace(homeRouteFor(me));
    } catch (err) {
      setRedirecting(false);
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
      await exchangeFirebaseOrProvision(firebaseUser);
      const me = await bffAuth.me();
      setRedirecting(true);
      router.replace(homeRouteFor(me));
    } catch (err) {
      setRedirecting(false);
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

  async function handleGoogleSignIn() {
    if (checkingSession) return;
    setLoading(true);
    setError(null);
    try {
      const firebaseUser = await signInWithGoogle();
      if (firebaseUser) {
        await exchangeFirebaseOrProvision(firebaseUser);
        const me = await bffAuth.me();
        setRedirecting(true);
        router.replace(homeRouteFor(me));
      }
    } catch (err) {
      setRedirecting(false);
      setError(firebaseAuthErrorMessage(err) || extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (redirecting) {
    return (
      <main className="min-h-screen bg-[#F4F5F4] flex items-center justify-center p-6" role="status" aria-label="Opening workspace">
        <Loader2 className="h-6 w-6 animate-spin text-[#144D36]" aria-hidden="true" />
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F4] text-[#17211C] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[4px] bg-white border border-[#D2D6D4] p-7 sm:p-8 space-y-5">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || checkingSession}
          data-action="auth.login"
          aria-label="Continue with Google"
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-[4px] border border-[#B5BBB8] bg-white px-4 py-2.5 text-sm font-medium text-[#17211C] hover:bg-[#F4F5F4] transition-colors disabled:cursor-not-allowed disabled:bg-[#DFE2E0] disabled:text-[#68756E]"
        >
          <GoogleGIcon />
          <span>Sign in with Google</span>
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 shrink-0 text-xs text-slate-500">Or continue with email</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#17211C]">Email address</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-[4px] border border-[#B5BBB8] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#68756E] focus:border-[#144D36] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#17211C]">Password</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-[4px] border border-[#B5BBB8] bg-white px-3.5 py-2.5 pr-10 text-sm text-[#17211C] placeholder:text-[#68756E] focus:border-[#144D36] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {info ? (
            <p className="text-xs font-medium text-[#176B3E]">
              {info}
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="text-xs font-medium text-[#B3261E]">
              {error}
            </p>
          ) : null}

          {needsVerification ? (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={handleCheckVerification}
                disabled={loading}
                className="w-full rounded-[4px] bg-[#144D36] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3928] disabled:bg-[#5E6B64]"
              >
                I&apos;ve verified — Continue
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="w-full rounded-[4px] border border-[#B5BBB8] bg-white px-4 py-2 text-xs font-semibold text-[#17211C] hover:bg-[#F4F5F4] disabled:bg-[#DFE2E0]"
              >
                Resend verification email
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading || checkingSession}
            data-action="auth.login"
            className="w-full rounded-[4px] bg-[#144D36] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3928] transition-colors disabled:cursor-not-allowed disabled:bg-[#DFE2E0] disabled:text-[#68756E]"
          >
            {checkingSession ? 'Checking session...' : loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="space-y-2.5 pt-1 text-center text-xs text-slate-500">
          <p>
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-semibold text-[#0D6E4A] hover:underline">
              Sign up
            </Link>
          </p>
          <p>
            <Link href="/reset-password" className="font-medium text-[#0D6E4A] hover:underline">
              Forgot your password?
            </Link>
          </p>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        By continuing, you agree to Afyattude&apos;s{' '}
        <Link href="/onboarding" className="underline hover:text-slate-700">
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link href="/onboarding" className="underline hover:text-slate-700">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}
