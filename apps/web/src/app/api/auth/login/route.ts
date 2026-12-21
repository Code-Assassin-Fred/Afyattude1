import { NextRequest, NextResponse } from 'next/server';
import {
  buildBffErrorResponse,
  getCoreApiUrl,
  parseUpstreamPayload,
  setAuthCookies,
} from '@/lib/bff';

export const runtime = 'nodejs';

interface AuthSessionPayload {
  access_token: string;
  refresh_token: string;
  expires_in_seconds?: number;
  user: Record<string, unknown>;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.text();
    const headers: Record<string, string> = {
      'Content-Type': req.headers.get('content-type') ?? 'application/json',
      Accept: 'application/json',
    };
    const idempotencyKey = req.headers.get('idempotency-key');
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    const upstream = await fetch(`${getCoreApiUrl()}/v1/auth/login`, {
      method: 'POST',
      headers,
      body,
    });

    const parsed = await parseUpstreamPayload(upstream);
    if (!upstream.ok) {
      return NextResponse.json(
        parsed.data ?? {
          error: {
            code: 'policy_denied',
            message: 'Login failed',
            trace_id: '',
          },
        },
        { status: upstream.status },
      );
    }

    const session = parsed.data as AuthSessionPayload;
    const response = NextResponse.json(
      {
        user: session.user,
        expires_in_seconds: session.expires_in_seconds ?? 3600,
      },
      { status: 200 },
    );

    if (session.access_token && session.refresh_token) {
      setAuthCookies(response, session);
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach auth service';
    return buildBffErrorResponse(502, 'policy_denied', message);
  }
}
