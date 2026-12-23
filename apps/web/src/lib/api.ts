import {
  AfyattudeApiClient,
  AfyattudeApiError,
  CoreSchemas,
  generateUuidV4,
} from '@afyattude/api-client';
import type { GlucoseUnit } from '@afyattude/shared-types';

/**
 * Browser-side client. Every call goes through the BFF proxy (`/api/proxy/*`), which attaches the
 * httpOnly session cookie as a Bearer token. Mutations get an `Idempotency-Key` from the api-client.
 *
 * `fetch` is resolved lazily on every call (instead of being bound once at import time) so that
 * runtime polyfills and test doubles installed after module load are honoured.
 */
export const webApiClient = new AfyattudeApiClient({
  baseUrl: '/api/proxy',
  credentials: 'include',
  fetch: (input, init) => globalThis.fetch(input, init),
});

export interface BffAuthResponse {
  user: CoreSchemas['UserSummary'];
  expires_in_seconds: number;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = { message: text };
    }
  }
  if (!res.ok) {
    const errObj = parsed as {
      error?: {
        code?: 'policy_denied' | 'approval_required' | 'member_pending_approval' | 'validation_failed' | 'not_found' | 'conflict';
        message?: string;
        trace_id?: string;
        details?: Record<string, unknown>;
      };
    };
    throw new AfyattudeApiError(res.status, {
      error: {
        code: errObj?.error?.code ?? 'validation_failed',
        message: errObj?.error?.message ?? (res.statusText || `HTTP ${res.status}`),
        trace_id: errObj?.error?.trace_id ?? '',
        details: errObj?.error?.details,
      },
    });
  }
  return parsed as T;
}

export const bffAuth = {
  async exchangeFirebase(input: {
    id_token: string;
    full_name?: string;
    phone?: string | null;
    preferred_glucose_unit?: GlucoseUnit;
    create_account: boolean;
  }): Promise<BffAuthResponse> {
    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    return parseJsonOrThrow<BffAuthResponse>(res);
  },

  async login(input: { email: string; password: string }): Promise<BffAuthResponse> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': generateUuidV4(),
      },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    return parseJsonOrThrow<BffAuthResponse>(res);
  },

  async register(input: {
    email: string;
    phone?: string | null;
    full_name: string;
    password: string;
    preferred_glucose_unit?: GlucoseUnit;
  }): Promise<BffAuthResponse> {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': generateUuidV4(),
      },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    return parseJsonOrThrow<BffAuthResponse>(res);
  },

  async logout(): Promise<{ ok: boolean }> {
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Idempotency-Key': generateUuidV4() },
        credentials: 'include',
      });
      return await parseJsonOrThrow<{ ok: boolean }>(res);
    } finally {
      if (typeof window !== 'undefined') {
        const { signOutFirebase } = await import('./firebase');
        await signOutFirebase();
      }
    }
  },

  async me(): Promise<CoreSchemas['UserMeResponse']> {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    });
    return parseJsonOrThrow<CoreSchemas['UserMeResponse']>(res);
  },
};

export function isApiError(err: unknown, status?: number): err is AfyattudeApiError {
  return err instanceof AfyattudeApiError && (status === undefined || err.status === status);
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof AfyattudeApiError) {
    if (err.code === 'member_pending_approval') {
      return 'Your enrollment is still awaiting clinician approval, so this action is not available yet.';
    }
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'An unexpected error occurred.';
}

/** Where a signed-in user should land, based on role and enrollment status. */
export function homeRouteFor(me: Pick<CoreSchemas['UserMeResponse'], 'user' | 'enrollment_status'>): string {
  const role = me.user.role;
  if (role === 'admin') return '/admin';
  if (role === 'clinician' || role === 'coach') return '/clinician';
  if (me.enrollment_status === 'onboarding_incomplete' || me.enrollment_status === 'changes_requested') {
    return '/onboarding';
  }
  return '/member';
}
