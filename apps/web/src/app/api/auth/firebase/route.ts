import { NextRequest, NextResponse } from 'next/server';
import {
  buildBffErrorResponse,
  getCoreApiUrl,
  parseUpstreamPayload,
  setAuthCookies,
} from '@/lib/bff';

export const runtime = 'nodejs';

interface FirebaseExchangePayload {
  id_token: string;
  full_name?: string;
  phone?: string | null;
  preferred_glucose_unit?: 'mmol_l' | 'mg_dl';
  create_account: boolean;
}

interface AuthSessionPayload {
  access_token: string;
  refresh_token: string;
  expires_in_seconds?: number;
  user: Record<string, unknown>;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = (await req.json()) as FirebaseExchangePayload;
    const upstream = await fetch(`${getCoreApiUrl()}/v1/auth/firebase/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const parsed = await parseUpstreamPayload(upstream);
    if (!upstream.ok) {
      return NextResponse.json(parsed.data, { status: upstream.status });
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
    const message = error instanceof Error ? error.message : 'Unable to reach Firebase auth service';
    return buildBffErrorResponse(502, 'policy_denied', message);
  }
}
