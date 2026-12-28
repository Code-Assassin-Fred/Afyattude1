import {
  AfyattudeApiError,
  type AfyattudeApiClient,
  type CoreSchemas,
} from '@afyattude/api-client';
import {
  CURRENT_KENYA_DPA_POLICY_VERSION,
  type EnrollmentStatus,
  type GlucoseUnit,
} from '@afyattude/shared-types';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  expoSecureTokenStorage,
  mobileApiClient,
  resolveMobileApiBaseUrl,
  type TokenStorage,
} from './mobile-api';
import { firebaseAuth } from './firebase';

export class EmailVerificationRequiredError extends Error {
  constructor(
    public readonly email: string,
    public readonly createAccount: boolean,
  ) {
    super(
      email
        ? `Verify ${email} using the link we sent to your inbox before continuing.`
        : 'Verify your email address using the link we sent to your inbox before continuing.',
    );
    this.name = 'EmailVerificationRequiredError';
  }
}

export interface AuthSessionState {
  isAuthenticated: boolean;
  user: CoreSchemas['UserSummary'] | null;
  enrollmentStatus: EnrollmentStatus | null;
  profile: CoreSchemas['MemberProfile'] | null;
  glucoseUnit: GlucoseUnit;
}

interface FirebaseRegistrationProfile {
  full_name: string;
  phone?: string | null;
  preferred_glucose_unit?: GlucoseUnit;
}

export function isEnrollmentApproved(status: EnrollmentStatus | null | undefined): boolean {
  return status === 'approved_active';
}

export function isAwaitingClinicianApproval(status: EnrollmentStatus | null | undefined): boolean {
  return status === 'pending_clinician_approval';
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof AfyattudeApiError && error.status === 401;
}

function unauthenticatedState(): AuthSessionState {
  return {
    isAuthenticated: false,
    user: null,
    enrollmentStatus: null,
    profile: null,
    glucoseUnit: 'mmol_l',
  };
}

function sessionFromMe(me: CoreSchemas['UserMeResponse']): AuthSessionState {
  return {
    isAuthenticated: true,
    user: me.user,
    enrollmentStatus: me.enrollment_status,
    profile: me.profile ?? null,
    glucoseUnit: me.user.preferred_glucose_unit ?? 'mmol_l',
  };
}

export function getPostAuthRoute(
  isAuthenticated: boolean,
  enrollmentStatus: EnrollmentStatus | null | undefined,
  role?: CoreSchemas['Role'] | null,
): '/(auth)/login' | '/(auth)/onboarding' | '/(tabs)/today' {
  if (!isAuthenticated) {
    return '/(auth)/login';
  }
  if (role === 'clinician' || role === 'coach' || role === 'admin') {
    return '/(tabs)/today';
  }
  if (isEnrollmentApproved(enrollmentStatus)) {
    return '/(tabs)/today';
  }
  return '/(auth)/onboarding';
}

export class AuthSessionService {
  constructor(
    private readonly apiClient: AfyattudeApiClient = mobileApiClient,
    private readonly storage: TokenStorage = expoSecureTokenStorage,
  ) {}

  async persistSessionTokens(session: CoreSchemas['AuthSessionResponse']): Promise<void> {
    await this.storage.setItem(ACCESS_TOKEN_KEY, session.access_token);
    await this.storage.setItem(REFRESH_TOKEN_KEY, session.refresh_token);
  }

  async clearSessionTokens(): Promise<void> {
    await this.storage.deleteItem(ACCESS_TOKEN_KEY);
    await this.storage.deleteItem(REFRESH_TOKEN_KEY);
  }

  private async restoreFromFirebaseOrSignOut(): Promise<AuthSessionState> {
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser?.emailVerified) {
      return unauthenticatedState();
    }
    try {
      return await this.exchangeFirebaseUser(currentUser, {}, false);
    } catch (error) {
      if (
        error instanceof AfyattudeApiError &&
        (error.status === 404 || error.status === 401)
      ) {
        await this.clearSessionTokens();
        await signOut(firebaseAuth);
        return unauthenticatedState();
      }
      throw error;
    }
  }

  private async exchangeExistingOrProvision(user: User): Promise<AuthSessionState> {
    try {
      return await this.exchangeFirebaseUser(user, {}, false);
    } catch (error) {
      if (error instanceof AfyattudeApiError && error.status === 404) {
        return this.exchangeFirebaseUser(user, {}, true);
      }
      throw error;
    }
  }

  async restoreSession(): Promise<AuthSessionState> {
    const token = await this.storage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      return this.restoreFromFirebaseOrSignOut();
    }

    try {
      return sessionFromMe(await this.apiClient.auth.me());
    } catch (error) {
      if (!isUnauthorized(error)) {
        throw error;
      }
    }

    const refreshToken = await this.storage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) {
      await this.clearSessionTokens();
      return this.restoreFromFirebaseOrSignOut();
    }

    let refreshed: CoreSchemas['AuthSessionResponse'];
    try {
      refreshed = await this.apiClient.auth.refresh({ refresh_token: refreshToken });
    } catch (error) {
      if (!isUnauthorized(error)) {
        throw error;
      }
      await this.clearSessionTokens();
      return this.restoreFromFirebaseOrSignOut();
    }

    await this.persistSessionTokens(refreshed);
    try {
      return sessionFromMe(await this.apiClient.auth.me());
    } catch (error) {
      if (!isUnauthorized(error)) {
        throw error;
      }
      await this.clearSessionTokens();
      return this.restoreFromFirebaseOrSignOut();
    }
  }

  async login(input: CoreSchemas['LoginRequest']): Promise<AuthSessionState> {
    const result = await signInWithEmailAndPassword(firebaseAuth, input.email.trim(), input.password);
    return this.exchangeExistingOrProvision(result.user);
  }

  async loginWithGoogleIdToken(idToken: string): Promise<AuthSessionState> {
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(firebaseAuth, credential);
    return this.exchangeExistingOrProvision(result.user);
  }

  async registerWithEmail(
    email: string,
    password: string,
    fullName: string,
  ): Promise<AuthSessionState> {
    const user = (
      await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
    ).user;
    await updateProfile(user, { displayName: fullName.trim() });
    await sendEmailVerification(user);
    return this.exchangeFirebaseUser(user, { full_name: fullName.trim() }, true);
  }

  async registerWithGoogleIdToken(idToken: string): Promise<AuthSessionState> {
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(firebaseAuth, credential);
    return this.exchangeFirebaseUser(result.user, {}, true);
  }

  async resendVerificationEmail(): Promise<void> {
    const user = firebaseAuth.currentUser;
    if (!user) {
      throw new Error('Sign in with your email and password first to resend the verification email.');
    }
    await sendEmailVerification(user);
  }

  async completeEmailVerification(
    createAccount: boolean,
    fullName?: string,
  ): Promise<AuthSessionState> {
    const user = firebaseAuth.currentUser;
    if (!user) {
      throw new Error('Sign in with your email and password to continue.');
    }
    await user.reload();
    const refreshedUser = firebaseAuth.currentUser ?? user;
    return this.exchangeFirebaseUser(
      refreshedUser,
      fullName?.trim() ? { full_name: fullName.trim() } : {},
      createAccount,
    );
  }

  private async exchangeFirebaseUser(
    user: User,
    input: Partial<FirebaseRegistrationProfile>,
    createAccount: boolean,
  ): Promise<AuthSessionState> {
    if (!user.emailVerified) {
      throw new EmailVerificationRequiredError(user.email ?? '', createAccount);
    }
    const response = await fetch(`${resolveMobileApiBaseUrl()}/v1/auth/firebase/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        id_token: await user.getIdToken(true),
        full_name: input.full_name ?? user.displayName ?? undefined,
        phone: input.phone,
        preferred_glucose_unit: input.preferred_glucose_unit,
        create_account: createAccount,
      }),
    });
    const payload = (await response.json()) as
      | CoreSchemas['AuthSessionResponse']
      | { error?: { code?: string; message?: string; trace_id?: string; details?: Record<string, unknown> } };
    if (!response.ok || !('access_token' in payload)) {
      const errorPayload = 'error' in payload ? payload.error : undefined;
      throw new AfyattudeApiError(response.status, {
        error: {
          code: (errorPayload?.code as CoreSchemas['ErrorEnvelope']['error']['code']) ?? 'validation_failed',
          message: errorPayload?.message ?? 'Could not link Firebase account to Afyattude.',
          trace_id: errorPayload?.trace_id ?? '',
          details: errorPayload?.details,
        },
      });
    }
    await this.persistSessionTokens(payload);
    const me = await this.apiClient.auth.me();
    return {
      isAuthenticated: true,
      user: me.user,
      enrollmentStatus: me.enrollment_status,
      profile: me.profile ?? null,
      glucoseUnit: me.user.preferred_glucose_unit ?? input.preferred_glucose_unit ?? 'mmol_l',
    };
  }

  async requestPasswordReset(email: string): Promise<boolean> {
    await sendPasswordResetEmail(firebaseAuth, email.trim());
    return true;
  }

  async recordConsent(
    consentType: CoreSchemas['ConsentRecordInput']['consent_type'],
    granted: boolean,
  ): Promise<CoreSchemas['ConsentRecord']> {
    return this.apiClient.consent.record({
      consent_type: consentType,
      policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
      granted,
    });
  }

  async logout(): Promise<void> {
    const refreshToken = await this.storage.getItem(REFRESH_TOKEN_KEY);
    try {
      await this.apiClient.auth.logout(
        refreshToken ? { refresh_token: refreshToken } : undefined,
      );
    } finally {
      await this.clearSessionTokens();
      await signOut(firebaseAuth);
    }
  }
}

export const authSessionService = new AuthSessionService();
