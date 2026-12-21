'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { bffAuth, extractErrorMessage } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await bffAuth.login({ email, password });
      if (res.user.role === 'admin') {
        router.push('/admin');
      } else if (res.user.role === 'clinician' || res.user.role === 'coach') {
        router.push('/clinician');
      } else {
        router.push('/member');
      }
    } catch (err) {
      setError(extractErrorMessage(err));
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
              <LockKeyhole className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-[#17211C]">Sign in to Afyattude</h1>
              <p className="text-xs text-[#47544D]">Protected BFF session with httpOnly cookies</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Email Address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>

          {error ? (
            <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-3.5 py-2.5 text-xs text-[#B3261E]">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            data-action="auth.login"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
          >
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-[#47544D] border-t border-[#DFD6C7] pt-4">
          <Link href="/reset-password" className="font-semibold text-[#9A4A1E] hover:underline">
            Forgot password?
          </Link>
          <Link href="/register" className="font-semibold text-[#144D36] hover:underline">
            Create member account
          </Link>
        </div>
      </div>
    </div>
  );
}
