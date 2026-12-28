'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import { firebaseAuthErrorMessage } from '@/lib/firebase';
import { requestFirebasePasswordReset } from '@/lib/firebase';

export default function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await requestFirebasePasswordReset(email.trim());
      setStatusMessage('Password reset link sent. Check your email and follow the Firebase reset instructions.');
    } catch (err) {
      setError(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F5F4] text-[#17211C] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[4px] bg-[#FFFFFF] border border-[#D2D6D4] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <Link href="/login" className="text-xs font-semibold text-[#144D36]">
            &larr; Back to Sign In
          </Link>
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-[#144D36] text-[#FFFFFF]">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-[#17211C]">Password Recovery</h1>
              <p className="text-xs text-[#47544D]">Request or apply a password reset token</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleRequestReset} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Account Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-[4px] border border-[#B5BBB8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            data-action="auth.request_password_reset"
            className="w-full px-4 py-2.5 rounded-[4px] bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:cursor-not-allowed disabled:bg-[#DFE2E0] disabled:text-[#68756E]"
          >
            {loading ? 'Sending...' : 'Send Password Reset Link'}
          </button>
        </form>

        {statusMessage ? (
          <p className="text-xs font-medium text-[#176B3E]">
            {statusMessage}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs font-medium text-[#B3261E]">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
