import crypto from 'node:crypto';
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
      'Idempotency-Key': req.headers.get('idempotency-key') ?? crypto.randomUUID(),
    };

    const upstream = await fetch(`${getCoreApiUrl()}/v1/auth/register`, {
      method: 'POST',
      headers,
      body,
    });

    const parsed = await parseUpstreamPayload(upstream);
    if (!upstream.ok) {
      return NextResponse.json(
        parsed.data ?? {
          error: {
            code: 'validation_failed',
            message: 'Registration failed',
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
      { status: upstream.status },
    );

    if (session.access_token && session.refresh_token) {
      setAuthCookies(response, session);
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach registration service';
    return buildBffErrorResponse(502, 'validation_failed', message);
  }
}
