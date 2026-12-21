import {
  clientKeyFromHeaders,
  createInquiryForwarder,
  inquiryRateLimiter,
  validateInquiry,
} from '@/lib/inquiry';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: Request): Promise<Response> {
  const rate = inquiryRateLimiter.check(clientKeyFromHeaders(request.headers));
  if (!rate.allowed) {
    return Response.json(
      { error: 'too_many_requests', message: 'Too many inquiries. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return Response.json({ error: 'payload_too_large' }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: 'invalid_json', message: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const result = validateInquiry(body);
  if (!result.ok) {
    return Response.json({ error: 'validation_failed', fields: result.errors }, { status: 400 });
  }

  try {
    await createInquiryForwarder().forward(result.inquiry, { receivedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[inquiry] forwarding failed:', err instanceof Error ? err.message : 'unknown error');
    return Response.json(
      { error: 'forward_failed', message: 'We could not send your message. Please try WhatsApp or try again later.' },
      { status: 502 },
    );
  }

  return Response.json({ ok: true }, { status: 202 });
}
