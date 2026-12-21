import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  buildBffErrorResponse,
  getCoreApiUrl,
} from '@/lib/bff';

export const runtime = 'nodejs';

type RouteParams = {
  params: Promise<{ path: string[] }>;
};

async function forwardProxyRequest(
  req: NextRequest,
  context: RouteParams,
): Promise<NextResponse> {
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

    const headers: Record<string, string> = {
      Accept: req.headers.get('accept') ?? 'application/json',
    };

    const contentType = req.headers.get('content-type');
    if (contentType) {
      headers['Content-Type'] = contentType;
    }

    const idempotencyKey = req.headers.get('idempotency-key');
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    const incomingAuth = req.headers.get('authorization');
    if (incomingAuth) {
      headers.Authorization = incomingAuth;
    } else if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const method = req.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody ? await req.arrayBuffer() : undefined;

    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: 'no-store',
    });

    const responseBuffer = await upstream.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get('content-type');
    if (upstreamContentType) {
      responseHeaders.set('Content-Type', upstreamContentType);
    }
    const traceId = upstream.headers.get('x-trace-id');
    if (traceId) {
      responseHeaders.set('x-trace-id', traceId);
    }

    return new NextResponse(responseBuffer, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upstream proxy error';
    return buildBffErrorResponse(502, 'policy_denied', message);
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
