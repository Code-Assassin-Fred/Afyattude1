import type { AfyattudeApiClient, CoreSchemas } from '@afyattude/api-client';
import type { EnrollmentStatus, GlucoseUnit } from '@afyattude/shared-types';
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  expoSecureTokenStorage,
  mobileApiClient,
  type TokenStorage,
} from './mobile-api';

export interface AuthSessionState {
  isAuthenticated: boolean;
  user: CoreSchemas['UserSummary'] | null;
  enrollmentStatus: EnrollmentStatus | null;
  profile: CoreSchemas['MemberProfile'] | null;
  glucoseUnit: GlucoseUnit;
}

export const CURRENT_KENYA_DPA_POLICY_VERSION = '2025.1';

export function isEnrollmentApproved(status: EnrollmentStatus | null | undefined): boolean {
  return status === 'approved_active';
}

export function isAwaitingClinicianApproval(status: EnrollmentStatus | null | undefined): boolean {
  return status === 'pending_clinician_approval';
}

export function getPostAuthRoute(
  isAuthenticated: boolean,
  enrollmentStatus: EnrollmentStatus | null | undefined,
): '/(auth)/login' | '/(auth)/onboarding' | '/(tabs)/today' {
  if (!isAuthenticated) {
    return '/(auth)/login';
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

  async restoreSession(): Promise<AuthSessionState> {
    const token = await this.storage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      return {
        isAuthenticated: false,
        user: null,
        enrollmentStatus: null,
        profile: null,
        glucoseUnit: 'mmol_l',
      };
    }

    try {
      const me = await this.apiClient.auth.me();
      return {
        isAuthenticated: true,
        user: me.user,
        enrollmentStatus: me.enrollment_status,
        profile: me.profile ?? null,
        glucoseUnit: me.user.preferred_glucose_unit ?? 'mmol_l',
      };
    } catch {
      const refreshToken = await this.storage.getItem(REFRESH_TOKEN_KEY);
      if (refreshToken) {
        try {
          const refreshed = await this.apiClient.auth.refresh({ refresh_token: refreshToken });
          await this.persistSessionTokens(refreshed);
          const me = await this.apiClient.auth.me();
          return {
            isAuthenticated: true,
            user: me.user,
            enrollmentStatus: me.enrollment_status,
            profile: me.profile ?? null,
            glucoseUnit: me.user.preferred_glucose_unit ?? 'mmol_l',
          };
        } catch {
          await this.clearSessionTokens();
        }
      }
      return {
        isAuthenticated: false,
        user: null,
        enrollmentStatus: null,
        profile: null,
        glucoseUnit: 'mmol_l',
      };
    }
  }

  async login(input: CoreSchemas['LoginRequest']): Promise<AuthSessionState> {
    const session = await this.apiClient.auth.login(input);
    await this.persistSessionTokens(session);
    const me = await this.apiClient.auth.me();
    return {
      isAuthenticated: true,
      user: me.user,
      enrollmentStatus: me.enrollment_status,
      profile: me.profile ?? null,
      glucoseUnit: me.user.preferred_glucose_unit ?? 'mmol_l',
    };
  }

  async registerWithKenyaDpaConsent(
    input: CoreSchemas['RegisterRequest'],
    consents: { dpaHealthData: boolean; aiDraftProcessing: boolean; fertilityTracking?: boolean },
  ): Promise<AuthSessionState> {
    if (!consents.dpaHealthData) {
      throw new Error(
        'Kenya Data Protection Act (2019) health data consent is required to register.',
      );
    }

    const session = await this.apiClient.auth.register(input);
    await this.persistSessionTokens(session);

    await this.apiClient.consent.record({
      consent_type: 'dpa_health_data',
      policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
      granted: true,
    });

    await this.apiClient.consent.record({
      consent_type: 'terms_of_service',
      policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
      granted: true,
    });

    if (consents.aiDraftProcessing) {
      await this.apiClient.consent.record({
        consent_type: 'ai_draft_processing',
        policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
        granted: true,
      });
    }

    if (consents.fertilityTracking) {
      await this.apiClient.consent.record({
        consent_type: 'fertility_tracking',
        policy_version: CURRENT_KENYA_DPA_POLICY_VERSION,
        granted: true,
      });
    }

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
    const res = await this.apiClient.auth.requestPasswordReset({ email });
    return res.ok;
  }

  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const res = await this.apiClient.auth.resetPassword({ token, new_password: newPassword });
    return res.ok;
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
    }
  }
}

export const authSessionService = new AuthSessionService();
