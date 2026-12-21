import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildBffErrorResponse,
  getCoreApiUrl,
  refreshUpstreamSession,
  setAuthCookies,
  type RefreshedSession,
} from '@/lib/bff';

export const runtime = 'nodejs';

type RouteParams = {
  params: Promise<{ path: string[] }>;
};

/**
 * Thin BFF pass-through: forwards `/api/proxy/<path>` to the Core API `/v1/<path>`, attaching the
 * session cookie as a Bearer token and preserving `Idempotency-Key`. When the access token has
 * expired it transparently refreshes once (using the refresh cookie) and retries the request.
 */
async function forwardProxyRequest(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  try {
    const { path } = await context.params;
    const segments = Array.isArray(path) ? path : [];
    if (segments.length === 0) {
      return buildBffErrorResponse(400, 'validation_failed', 'Missing upstream path');
    }

    const normalizedPath =
      segments[0] === 'v1' ? `/${segments.join('/')}` : `/v1/${segments.join('/')}`;
    const targetUrl = `${getCoreApiUrl()}${normalizedPath}${req.nextUrl.search}`;

    const cookieStore = await cookies();
    const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
    const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

    const baseHeaders: Record<string, string> = {
      Accept: req.headers.get('accept') ?? 'application/json',
    };
    const contentType = req.headers.get('content-type');
    if (contentType) baseHeaders['Content-Type'] = contentType;
    const idempotencyKey = req.headers.get('idempotency-key');
    if (idempotencyKey) baseHeaders['Idempotency-Key'] = idempotencyKey;
    const requestId = req.headers.get('x-request-id');
    if (requestId) baseHeaders['X-Request-Id'] = requestId;

    const incomingAuth = req.headers.get('authorization');
    const method = req.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const rawBody = hasBody ? await req.arrayBuffer() : undefined;
    const body = rawBody && rawBody.byteLength > 0 ? rawBody : undefined;

    const send = (token: string | undefined) => {
      const headers = { ...baseHeaders };
      if (incomingAuth) headers.Authorization = incomingAuth;
      else if (token) headers.Authorization = `Bearer ${token}`;
      return fetch(targetUrl, { method, headers, body, cache: 'no-store' });
    };

    let refreshed: RefreshedSession | null = null;
    let upstream: Response;
    if (!incomingAuth && !accessToken && refreshToken) {
      refreshed = await refreshUpstreamSession(refreshToken);
      upstream = await send(refreshed?.access_token);
    } else {
      upstream = await send(accessToken);
      if (upstream.status === 401 && !incomingAuth && refreshToken) {
        refreshed = await refreshUpstreamSession(refreshToken);
        if (refreshed) upstream = await send(refreshed.access_token);
      }
    }

    const responseBuffer = await upstream.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get('content-type');
    if (upstreamContentType) responseHeaders.set('Content-Type', upstreamContentType);
    const traceId = upstream.headers.get('x-trace-id');
    if (traceId) responseHeaders.set('x-trace-id', traceId);

    const response = new NextResponse(upstream.status === 204 ? null : responseBuffer, {
      status: upstream.status,
      headers: responseHeaders,
    });
    if (refreshed) setAuthCookies(response, refreshed);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upstream proxy error';
    return buildBffErrorResponse(502, 'policy_denied', `Core API unreachable: ${message}`);
  }
}

export async function GET(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  return forwardProxyRequest(req, context);
}

export async function POST(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  return forwardProxyRequest(req, context);
}

export async function PUT(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  return forwardProxyRequest(req, context);
}

export async function PATCH(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  return forwardProxyRequest(req, context);
}

export async function DELETE(req: NextRequest, context: RouteParams): Promise<NextResponse> {
  return forwardProxyRequest(req, context);
}
