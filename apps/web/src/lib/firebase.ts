'use client';

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  type User,
} from 'firebase/auth';

const GOOGLE_REDIRECT_PENDING_KEY = 'afyattude.googleRedirectPending';

function getClientAuth() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (Object.values(config).some((value) => !value)) {
    throw new Error('Firebase web configuration is missing. Check apps/web/.env.local.');
  }

  const app = getApps().length ? getApp() : initializeApp(config);
  return getAuth(app);
}

export async function registerWithEmail(
  email: string,
  password: string,
  fullName: string,
): Promise<User> {
  const auth = getClientAuth();
  const user = (await createUserWithEmailAndPassword(auth, email, password)).user;
  await updateProfile(user, { displayName: fullName.trim() });
  await sendEmailVerification(user);
  return user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(getClientAuth(), email, password);
  return credential.user;
}

export async function signInWithGoogle(): Promise<User | null> {
  const auth = getClientAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const credential = await signInWithPopup(auth, provider);
    return credential.user;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      sessionStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, 'true');
      try {
        await signInWithRedirect(auth, provider);
        return null;
      } catch (redirectError) {
        sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
        throw redirectError;
      }
    }
    throw error;
  }
}

export async function consumeGoogleRedirect(): Promise<User | null> {
  const auth = getClientAuth();
  const redirectPending = sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY) === 'true';
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
      return result.user;
    }
    if (!redirectPending) return null;

    sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
    await auth.authStateReady();
    if (auth.currentUser) return auth.currentUser;
    throw new Error('Google sign-in completed, but Firebase did not restore the signed-in user.');
  } catch (error) {
    if (redirectPending) sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
    throw error;
  }
}

export async function signOutFirebase(): Promise<void> {
  await getClientAuth().signOut();
}

export async function resendVerificationEmail(): Promise<void> {
  const user = getClientAuth().currentUser;
  if (!user) {
    throw new Error('Sign in with your email and password first to resend the verification email.');
  }
  await sendEmailVerification(user);
}

export async function reloadCurrentFirebaseUser(): Promise<User | null> {
  const auth = getClientAuth();
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function requestFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getClientAuth(), email, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: false,
  });
}

export function firebaseAuthErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String(error.code);
    if (code === 'auth/email-already-in-use') return 'An account already uses this email. Sign in instead.';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'The email or password is incorrect.';
    }
    if (code === 'auth/popup-closed-by-user') return 'Google sign-in was cancelled.';
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized in Firebase Authentication settings.';
    }
    if (code.startsWith('auth/api-key-not-valid') || code === 'auth/invalid-api-key') {
      return 'Firebase rejected the web API key. Check that apps/web/.env.local uses the key for this Firebase project and that its API restrictions allow Firebase Authentication, then restart the web server.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Enable this sign-in method in Firebase Authentication settings.';
    }
  }
  return error instanceof Error ? error.message : 'Firebase authentication failed.';
}

