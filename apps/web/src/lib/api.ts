import {
  AfyattudeApiClient,
  AfyattudeApiError,
  CoreSchemas,
  generateUuidV4,
} from '@afyattude/api-client';
import type { GlucoseUnit } from '@afyattude/shared-types';

export const webApiClient = new AfyattudeApiClient({
  baseUrl: '/api/proxy',
  credentials: 'include',
});

export interface BffAuthResponse {
  user: CoreSchemas['UserSummary'];
  expires_in_seconds: number;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as unknown) : {};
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
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    return parseJsonOrThrow<{ ok: boolean }>(res);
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

export function extractErrorMessage(err: unknown): string {
  if (err instanceof AfyattudeApiError) {
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'An unexpected error occurred.';
}
