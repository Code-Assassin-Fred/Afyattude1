/**
 * Clinic inquiry: validation, rate limiting and pluggable forwarding.
 * Used by the `/api/inquiry` route handler; kept framework-free so it is unit-testable.
 */

export interface Inquiry {
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  consent: true;
}

export type InquiryField = 'name' | 'contact' | 'email' | 'phone' | 'message' | 'consent' | 'body';

export type InquiryValidation =
  | { ok: true; inquiry: Inquiry }
  | { ok: false; errors: Partial<Record<InquiryField, string>> };

export const INQUIRY_LIMITS = {
  nameMax: 120,
  emailMax: 254,
  phoneMax: 20,
  messageMin: 10,
  messageMax: 2000,
} as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Accepts Kenyan and international numbers: optional +, 9-15 digits, spaces/dashes allowed.
const PHONE_RE = /^\+?[0-9][0-9\s-]{7,18}[0-9]$/;

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateInquiry(input: unknown): InquiryValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: { body: 'Request body must be a JSON object.' } };
  }
  const raw = input as Record<string, unknown>;
  const errors: Partial<Record<InquiryField, string>> = {};

  const name = asTrimmedString(raw.name);
  const email = asTrimmedString(raw.email);
  const phone = asTrimmedString(raw.phone);
  const message = asTrimmedString(raw.message);

  if (!name) errors.name = 'Please tell us your name.';
  else if (name.length > INQUIRY_LIMITS.nameMax) errors.name = 'Name is too long.';

  if (!email && !phone) {
    errors.contact = 'Please give an email address or a phone number so we can reply.';
  }
  if (email && (email.length > INQUIRY_LIMITS.emailMax || !EMAIL_RE.test(email))) {
    errors.email = 'Please enter a valid email address.';
  }
  if (phone && (phone.length > INQUIRY_LIMITS.phoneMax || !PHONE_RE.test(phone))) {
    errors.phone = 'Please enter a valid phone number.';
  }

  if (!message) errors.message = 'Please write a short message.';
  else if (message.length < INQUIRY_LIMITS.messageMin) errors.message = 'Message is too short.';
  else if (message.length > INQUIRY_LIMITS.messageMax) errors.message = 'Message is too long.';

  if (raw.consent !== true && raw.consent !== 'true' && raw.consent !== 'on') {
    errors.consent = 'Please confirm you agree to be contacted about your inquiry.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    inquiry: { name, email: email || null, phone: phone || null, message, consent: true },
  };
}

/* ------------------------------------------------------------------ */
/* Rate limiting (in-memory, per process)                              */
/* ------------------------------------------------------------------ */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
  reset(): void;
}

/**
 * Sliding-window limiter. In-memory: suitable for a single instance; swap for a
 * Redis-backed implementation behind the same interface when scaling out.
 */
export function createRateLimiter(options: { limit: number; windowMs: number }): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    check(key, now = Date.now()) {
      const windowStart = now - options.windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > windowStart);

      if (recent.length >= options.limit) {
        hits.set(key, recent);
        const oldest = recent[0] ?? now;
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000)),
        };
      }

      recent.push(now);
      hits.set(key, recent);
      // Opportunistic cleanup so the map cannot grow without bound.
      if (hits.size > 5000) {
        for (const [k, times] of hits) {
          if (times.every((t) => t <= windowStart)) hits.delete(k);
        }
      }
      return { allowed: true, remaining: options.limit - recent.length, retryAfterSeconds: 0 };
    },
    reset() {
      hits.clear();
    },
  };
}

export const INQUIRY_RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 } as const;

/** Shared limiter for the route handler (module scope = per server instance). */
export const inquiryRateLimiter = createRateLimiter(INQUIRY_RATE_LIMIT);

export function clientKeyFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first || headers.get('x-real-ip')?.trim() || 'unknown';
}

/* ------------------------------------------------------------------ */
/* Forwarding                                                          */
/* ------------------------------------------------------------------ */

export interface InquiryForwarder {
  readonly kind: string;
  forward(inquiry: Inquiry, meta: { receivedAt: string }): Promise<void>;
}

export const CORE_INQUIRY_PATH = '/v1/public/inquiries';

/** Forwards to the core platform, which owns delivery (SMTP / NATS) to the care coordinator. */
export function createCoreApiForwarder(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  serviceToken?: string,
): InquiryForwarder {
  const url = `${baseUrl.replace(/\/+$/, '')}${CORE_INQUIRY_PATH}`;
  return {
    kind: 'core-api',
    async forward(inquiry, meta) {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (serviceToken) headers.authorization = `Bearer ${serviceToken}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...inquiry, source: 'website', receivedAt: meta.receivedAt }),
      });
      if (!res.ok) throw new Error(`Core platform rejected inquiry (HTTP ${res.status}).`);
    },
  };
}

/** Development fallback: logs a PII-free summary only. */
export function createLogForwarder(log: (msg: string) => void = console.info): InquiryForwarder {
  return {
    kind: 'log',
    async forward(inquiry, meta) {
      log(
        `[inquiry] received at ${meta.receivedAt} (contact: ${inquiry.email ? 'email' : ''}${
          inquiry.email && inquiry.phone ? '+' : ''
        }${inquiry.phone ? 'phone' : ''}, ${inquiry.message.length} chars). CORE_API_URL not set; not forwarded.`,
      );
    },
  };
}

export function createInquiryForwarder(env: Record<string, string | undefined> = process.env): InquiryForwarder {
  const coreUrl = env.CORE_API_URL?.trim();
  if (coreUrl) return createCoreApiForwarder(coreUrl, fetch, env.WEBSITE_SERVICE_TOKEN?.trim() || undefined);
  if (env.NODE_ENV === 'production') {
    return {
      kind: 'unconfigured',
      async forward() {
        throw new Error('Inquiry forwarding is not configured.');
      },
    };
  }
  return createLogForwarder();
}
