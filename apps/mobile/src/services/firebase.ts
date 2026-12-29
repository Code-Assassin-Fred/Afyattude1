import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseError, getApp, getApps, initializeApp } from 'firebase/app';
import * as firebaseAuthModule from 'firebase/auth';
import type { Auth } from 'firebase/auth';

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      storageBucket: config.storageBucket,
      messagingSenderId: config.messagingSenderId,
      appId: config.appId,
    });

function createFirebaseAuth(): Auth {
  try {
    const getRnPersistence = (
      firebaseAuthModule as unknown as {
        getReactNativePersistence?: (storage: typeof AsyncStorage) => unknown;
      }
    ).getReactNativePersistence;
    if (typeof getRnPersistence === 'function') {
      return firebaseAuthModule.initializeAuth(app, {
        persistence: getRnPersistence(AsyncStorage) as never,
      });
    }
    return firebaseAuthModule.getAuth(app);
  } catch (error) {
    if (error instanceof FirebaseError && error.code === 'auth/already-initialized') {
      return firebaseAuthModule.getAuth(app);
    }
    try {
      return firebaseAuthModule.getAuth(app);
    } catch {
      return firebaseAuthModule.initializeAuth(app);
    }
  }
}

export const firebaseAuth = createFirebaseAuth();
export const firebaseGoogleWebClientId =
  process.env.EXPO_PUBLIC_FIREBASE_GOOGLE_WEB_CLIENT_ID ?? '';
export const firebaseGoogleAndroidClientId =
  process.env.EXPO_PUBLIC_FIREBASE_GOOGLE_ANDROID_CLIENT_ID ?? '';

export function firebaseAuthErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String(error.code);
    if (code === 'auth/email-already-in-use') return 'An account already uses this email. Sign in instead.';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'The email or password is incorrect.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Enable this sign-in method in Firebase Authentication settings.';
    }
    if (code === 'auth/network-request-failed') return 'Could not reach Firebase. Check your internet connection.';
  }
  return error instanceof Error ? error.message : 'Firebase authentication failed.';
}
