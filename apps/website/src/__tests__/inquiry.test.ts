import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/inquiry/route';
import { createRateLimiter, inquiryRateLimiter, validateInquiry } from '@/lib/inquiry';

const goodInquiry = {
  name: 'Amina Example',
  email: 'amina@example.org',
  phone: '',
  message: 'Please tell me how the program works.',
  consent: true,
};

function request(body: string, ip = '198.51.100.40') {
  return new Request('https://afyattude.test/api/inquiry', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body,
  });
}

afterEach(() => {
  inquiryRateLimiter.reset();
  vi.restoreAllMocks();
});

describe('inquiry validation and endpoint', () => {
  it('requires a valid contact method, message, name, and consent', () => {
    expect(validateInquiry({ ...goodInquiry, email: 'bad', message: '', consent: false })).toMatchObject({
      ok: false,
      errors: { email: expect.any(String), message: expect.any(String), consent: expect.any(String) },
    });
    expect(validateInquiry(goodInquiry)).toEqual({
      ok: true,
      inquiry: { name: goodInquiry.name, email: goodInquiry.email, phone: null, message: goodInquiry.message, consent: true },
    });
  });

  it('rejects invalid JSON and oversized bodies', async () => {
    expect((await POST(request('{'))).status).toBe(400);
    const oversized = JSON.stringify({ message: 'é'.repeat(9000) });
    expect((await POST(request(oversized, '198.51.100.41'))).status).toBe(413);
  });

  it('accepts a validated inquiry and rate limits a client after five requests', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    expect((await POST(request(JSON.stringify(goodInquiry)))).status).toBe(202);
    expect(log).toHaveBeenCalledOnce();

    const ip = '198.51.100.42';
    for (let index = 0; index < 5; index += 1) {
      expect((await POST(request('{}', ip))).status).toBe(400);
    }
    const limited = await POST(request('{}', ip));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('expires sliding-window entries and isolates client keys', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check('client-a', 1000).allowed).toBe(true);
    expect(limiter.check('client-a', 1500).allowed).toBe(false);
    expect(limiter.check('client-b', 1500).allowed).toBe(true);
    expect(limiter.check('client-a', 2001).allowed).toBe(true);
  });
});
