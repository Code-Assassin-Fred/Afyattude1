import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeGoogleRedirect, signInWithGoogle } from '@/lib/firebase';

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  getRedirectResult: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
}));

vi.mock('firebase/app', () => ({
  getApp: vi.fn(() => ({})),
  getApps: vi.fn(() => [{}]),
  initializeApp: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: vi.fn(),
  getAuth: mocks.getAuth,
  GoogleAuthProvider: class {
    setCustomParameters = vi.fn();
  },
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  getRedirectResult: mocks.getRedirectResult,
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: mocks.signInWithPopup,
  signInWithRedirect: mocks.signInWithRedirect,
  updateProfile: vi.fn(),
}));

describe('Google redirect restoration', () => {
  const redirectPendingKey = 'afyattude.googleRedirectPending';
  const firebaseUser = { uid: 'google-member' };
  const auth = {
    currentUser: firebaseUser,
    authStateReady: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test-api-key');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'example.firebaseapp.com');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'example');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', 'example.appspot.com');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', '123');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'test-app-id');
    sessionStorage.clear();
    vi.clearAllMocks();
    mocks.getAuth.mockReturnValue(auth);
    mocks.getRedirectResult.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('restores the Firebase user when redirect result is empty after a Google redirect', async () => {
    sessionStorage.setItem(redirectPendingKey, 'true');

    await expect(consumeGoogleRedirect()).resolves.toBe(firebaseUser);

    expect(auth.authStateReady).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(redirectPendingKey)).toBeNull();
  });

  it('returns null when there was no Google redirect to restore', async () => {
    await expect(consumeGoogleRedirect()).resolves.toBeNull();
    expect(auth.authStateReady).not.toHaveBeenCalled();
  });

  it('uses popup sign-in when available and returns the Firebase user', async () => {
    mocks.signInWithPopup.mockResolvedValue({ user: firebaseUser });

    await expect(signInWithGoogle()).resolves.toBe(firebaseUser);
    expect(mocks.signInWithRedirect).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(redirectPendingKey)).toBeNull();
  });

  it('falls back to redirect sign-in when the browser blocks popups', async () => {
    mocks.signInWithPopup.mockRejectedValue({ code: 'auth/popup-blocked' });
    mocks.signInWithRedirect.mockResolvedValue(undefined);

    await expect(signInWithGoogle()).resolves.toBeNull();
    expect(mocks.signInWithRedirect).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(redirectPendingKey)).toBe('true');
  });
});
