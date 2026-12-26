import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '@/lib/bff';
import { GET } from '@/app/api/auth/me/route';

const mocks = vi.hoisted(() => ({
  accessToken: '',
  refreshToken: 'refresh-token',
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      if (name === 'afyattude_access_token') return { value: mocks.accessToken };
      if (name === 'afyattude_refresh_token') return { value: mocks.refreshToken };
      return undefined;
    },
  }),
}));

function makeToken(sub: string, role: string): string {
  const payload = Buffer.from(JSON.stringify({ sub, role })).toString('base64url');
  return `header.${payload}.signature`;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('auth me role synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accessToken = makeToken('user-1', 'member');
    mocks.refreshToken = 'refresh-token';
  });

  it('refreshes the session when the database role differs from the access token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        user: { id: 'user-1', role: 'admin' },
        enrollment_status: 'approved_active',
      }))
      .mockResolvedValueOnce(jsonResponse({
        access_token: makeToken('user-1', 'admin'),
        refresh_token: 'rotated-refresh-token',
        expires_in_seconds: 3600,
      }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://localhost:4000/v1/auth/refresh');
    expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
      makeToken('user-1', 'admin'),
    );
    expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe('rotated-refresh-token');
  });

  it('does not rotate the session when the database and token roles already match', async () => {
    mocks.accessToken = makeToken('user-1', 'admin');
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      user: { id: 'user-1', role: 'admin' },
      enrollment_status: 'approved_active',
    }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.cookies.get(ACCESS_TOKEN_COOKIE)).toBeUndefined();
  });
});
