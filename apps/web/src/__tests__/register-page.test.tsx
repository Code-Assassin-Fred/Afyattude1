import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RegisterPage from '@/app/register/page';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  me: vi.fn(),
  exchangeFirebase: vi.fn(),
  registerWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  consumeGoogleRedirect: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock('@/lib/api', () => ({
  bffAuth: {
    me: mocks.me,
    exchangeFirebase: mocks.exchangeFirebase,
  },
  extractErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : 'request failed',
  homeRouteFor: (me: { enrollment_status: string }) =>
    me.enrollment_status === 'onboarding_incomplete' ? '/onboarding' : '/member',
  isApiError: (error: { status?: number }, status: number) => error.status === status,
}));

vi.mock('@/lib/firebase', () => ({
  firebaseAuthErrorMessage: () => '',
  consumeGoogleRedirect: mocks.consumeGoogleRedirect,
  registerWithEmail: mocks.registerWithEmail,
  signInWithGoogle: mocks.signInWithGoogle,
}));

describe('registration redirect', () => {
  let firebaseUser: {
    displayName: string;
    getIdToken: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.consumeGoogleRedirect.mockResolvedValue(null);
    mocks.me.mockRejectedValueOnce({ status: 401 }).mockResolvedValue({
      user: { role: 'member' },
      enrollment_status: 'onboarding_incomplete',
    });
    mocks.exchangeFirebase.mockResolvedValue({});
    firebaseUser = {
      displayName: 'New Member',
      getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
    };
    mocks.registerWithEmail.mockResolvedValue(firebaseUser);
    mocks.signInWithGoogle.mockResolvedValue(firebaseUser);
  });

  it('takes a successfully registered email member directly to onboarding', async () => {
    render(<RegisterPage />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /create account & continue/i })).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'New Member' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'new.member@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password (minimum 8 characters)'), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account & continue/i }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/onboarding'));
    expect(mocks.exchangeFirebase).toHaveBeenCalledWith({
      id_token: 'firebase-id-token',
      full_name: 'New Member',
      create_account: true,
    });
  });

  it('exchanges a restored Google redirect and routes to onboarding', async () => {
    mocks.consumeGoogleRedirect.mockResolvedValue(firebaseUser);
    render(<RegisterPage />);

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/onboarding'));
    expect(mocks.exchangeFirebase).toHaveBeenCalledWith({
      id_token: 'firebase-id-token',
      full_name: 'New Member',
      create_account: true,
    });
  });

  it('exchanges a Google popup sign-in and routes to onboarding', async () => {
    render(<RegisterPage />);

    const googleButton = await screen.findByRole('button', { name: /continue with google/i });
    await waitFor(() => expect(googleButton).toBeEnabled());
    fireEvent.click(googleButton);

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/onboarding'));
    expect(mocks.exchangeFirebase).toHaveBeenCalledWith({
      id_token: 'firebase-id-token',
      full_name: 'New Member',
      create_account: true,
    });
  });
});
