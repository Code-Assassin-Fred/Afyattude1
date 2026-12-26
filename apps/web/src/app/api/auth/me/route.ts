import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildBffErrorResponse,
  buildCoreUnavailableResponse,
  clearAuthCookies,
  getCoreApiUrl,
  parseUpstreamPayload,
  refreshUpstreamSession,
  setAuthCookies,
} from '@/lib/bff';

export const runtime = 'nodejs';

function getTokenIdentity(accessToken: string): { sub: string; role: string } | null {
  const payload = accessToken.split('.')[1];
  if (!payload) return null;

  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof claims === 'object' &&
      claims !== null &&
      'sub' in claims &&
      typeof claims.sub === 'string' &&
      'role' in claims &&
      typeof claims.role === 'string'
    ) {
      return { sub: claims.sub, role: claims.role };
    }
  } catch {
    return null;
  }

  return null;
}

export async function GET(): Promise<NextResponse> {
  const cookieStore = await cookies();
  let accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return buildBffErrorResponse(401, 'policy_denied', 'Not authenticated');
  }

  const coreUrl = getCoreApiUrl();
  let refreshedTokens: {
    access_token: string;
    refresh_token: string;
    expires_in_seconds?: number;
  } | null = null;

  try {
    let upstream = accessToken
      ? await fetch(`${coreUrl}/v1/auth/me`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          cache: 'no-store',
        })
      : null;

    if ((!upstream || upstream.status === 401) && refreshToken) {
      const refreshRes = await fetch(`${coreUrl}/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (refreshRes.ok) {
        const refreshParsed = await parseUpstreamPayload(refreshRes);
        const session = refreshParsed.data as {
          access_token?: string;
          refresh_token?: string;
          expires_in_seconds?: number;
        } | null;
        if (session?.access_token && session?.refresh_token) {
          accessToken = session.access_token;
          refreshedTokens = {
            access_token: session.access_token,
            refresh_token: session.refresh_token,
            expires_in_seconds: session.expires_in_seconds,
          };
          upstream = await fetch(`${coreUrl}/v1/auth/me`, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            cache: 'no-store',
          });
        }
      }
    }

    if (!upstream) {
      const denied = buildBffErrorResponse(401, 'policy_denied', 'Session expired');
      clearAuthCookies(denied);
      return denied;
    }

    const parsed = await parseUpstreamPayload(upstream);
    const sessionData = parsed.data as {
      user?: { id?: unknown; role?: unknown };
    } | null;
    const tokenIdentity = accessToken ? getTokenIdentity(accessToken) : null;
    const roleChanged =
      upstream.ok &&
      typeof sessionData?.user?.id === 'string' &&
      typeof sessionData.user.role === 'string' &&
      tokenIdentity?.sub === sessionData.user.id &&
      tokenIdentity.role !== sessionData.user.role;

    if (roleChanged && refreshToken) {
      refreshedTokens = await refreshUpstreamSession(refreshToken);
      if (!refreshedTokens) {
        return buildBffErrorResponse(
          503,
          'policy_denied',
          'Could not synchronize your account role. Please retry.',
        );
      }
    }

    const response = NextResponse.json(
      parsed.data ?? {
        error: {
          code: 'policy_denied',
          message: 'Unable to load session',
          trace_id: '',
        },
      },
      { status: upstream.status },
    );

    if (refreshedTokens && upstream.ok) {
      setAuthCookies(response, refreshedTokens);
    } else if (upstream.status === 401) {
      clearAuthCookies(response);
    }

    return response;
  } catch (error) {
    console.error('Unable to reach Core API while loading the session.', error);
    return buildCoreUnavailableResponse();
  }
}
