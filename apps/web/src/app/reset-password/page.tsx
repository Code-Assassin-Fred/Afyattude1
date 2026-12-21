'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import { extractErrorMessage, webApiClient } from '@/lib/api';

export default function ResetPasswordPage() {
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.auth.requestPasswordReset({ email: email.trim() });
      setStatusMessage('If the email exists, a recovery token has been sent. Enter it below.');
      setStep('confirm');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await webApiClient.auth.resetPassword({
        token: token.trim(),
        new_password: newPassword,
      });
      setStatusMessage('Password updated successfully. You may now sign in.');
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
          <Link href="/login" className="text-xs font-semibold text-[#144D36]">
            &larr; Back to Sign In
          </Link>
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#9A4A1E] text-[#FFFFFF]">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-[#17211C]">Password Recovery</h1>
              <p className="text-xs text-[#47544D]">Request or apply a password reset token</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F3EDE3] p-1 border border-[#DFD6C7]">
          <button
            type="button"
            onClick={() => setStep('request')}
            className={`py-2 rounded-lg text-xs font-semibold ${
              step === 'request' ? 'bg-[#144D36] text-[#FFFFFF]' : 'bg-[#F3EDE3] text-[#47544D]'
            }`}
          >
            1. Request Token
          </button>
          <button
            type="button"
            onClick={() => setStep('confirm')}
            className={`py-2 rounded-lg text-xs font-semibold ${
              step === 'confirm' ? 'bg-[#144D36] text-[#FFFFFF]' : 'bg-[#F3EDE3] text-[#47544D]'
            }`}
          >
            2. Reset Password
          </button>
        </div>

        {step === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Account Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              data-action="auth.request_password_reset"
              className="w-full px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
            >
              {loading ? 'Sending...' : 'Send Recovery Link'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">Reset Token</span>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste recovery token"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17211C]">New Password</span>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl border border-[#C6BAA6] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#17211C]"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              data-action="auth.reset_password"
              className="w-full px-4 py-2.5 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Confirm New Password'}
            </button>
          </form>
        )}

        {statusMessage ? (
          <div className="rounded-xl bg-[#E3F3EA] border border-[#9FD3B6] px-3.5 py-2.5 text-xs text-[#176B3E]">
            {statusMessage}
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-3.5 py-2.5 text-xs text-[#B3261E]">
            {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
