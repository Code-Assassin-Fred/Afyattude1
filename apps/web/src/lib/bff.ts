import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export const ACCESS_TOKEN_COOKIE = 'afyattude_access_token';
export const REFRESH_TOKEN_COOKIE = 'afyattude_refresh_token';

export function getCoreApiUrl(): string {
  return (process.env.CORE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
}

export function setAuthCookies(
  response: NextResponse,
  tokens: {
    access_token: string;
    refresh_token: string;
    expires_in_seconds?: number;
  },
): void {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge =
    typeof tokens.expires_in_seconds === 'number' && tokens.expires_in_seconds > 0
      ? tokens.expires_in_seconds
      : 3600;

  response.cookies.set(ACCESS_TOKEN_COOKIE, tokens.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge,
  });

  response.cookies.set(REFRESH_TOKEN_COOKIE, tokens.refresh_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production';
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 0,
  });
}

export function buildBffErrorResponse(
  status: number,
  code: 'policy_denied' | 'validation_failed' | 'not_found' | 'conflict',
  message: string,
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        trace_id: crypto.randomUUID(),
      },
    },
    { status },
  );
}

export function buildCoreUnavailableResponse(): NextResponse {
  return buildBffErrorResponse(
    503,
    'policy_denied',
    'Afyattude Core is unavailable. Check that the Core API is running, then retry.',
  );
}

export interface RefreshedSession {
  access_token: string;
  refresh_token: string;
  expires_in_seconds?: number;
}

/** Exchanges a refresh token for a new session at the Core API. Returns null when refresh fails. */
export async function refreshUpstreamSession(refreshToken: string): Promise<RefreshedSession | null> {
  try {
    const res = await fetch(`${getCoreApiUrl()}/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const session = (await res.json()) as Partial<RefreshedSession> | null;
    if (session?.access_token && session.refresh_token) {
      return {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in_seconds: session.expires_in_seconds,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function parseUpstreamPayload(res: Response): Promise<{
  data: unknown;
  rawText: string;
  contentType: string;
}> {
  const contentType = res.headers.get('content-type') ?? 'application/json';
  const rawText = await res.text();
  if (!rawText) {
    return { data: null, rawText: '', contentType };
  }
  try {
    return { data: JSON.parse(rawText) as unknown, rawText, contentType };
  } catch {
    return { data: rawText, rawText, contentType };
  }
}
