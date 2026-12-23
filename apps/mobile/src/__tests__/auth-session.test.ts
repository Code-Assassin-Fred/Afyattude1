import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/firebase', () => ({
  firebaseAuth: { currentUser: null },
}));

vi.mock('../services/mobile-api', () => ({
  ACCESS_TOKEN_KEY: 'afyattude_access_token',
  REFRESH_TOKEN_KEY: 'afyattude_refresh_token',
  expoSecureTokenStorage: {},
  mobileApiClient: {},
  resolveMobileApiBaseUrl: () => 'http://localhost:4000',
}));

import { AuthSessionService } from '../services/auth-session';

describe('mobile auth session restoration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps secure tokens and does not sign out on a temporary Core API failure', async () => {
    const stored = new Map([
      ['afyattude_access_token', 'valid-access-token'],
      ['afyattude_refresh_token', 'valid-refresh-token'],
    ]);
    const storage = {
      getItem: vi.fn(async (key: string) => stored.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: string) => {
        stored.set(key, value);
      }),
      deleteItem: vi.fn(async (key: string) => {
        stored.delete(key);
      }),
    };
    const apiClient = {
      auth: {
        me: vi.fn().mockRejectedValue(new TypeError('Network unavailable')),
        refresh: vi.fn(),
      },
    };
    const service = new AuthSessionService(apiClient as never, storage);

    await expect(service.restoreSession()).rejects.toThrow('Network unavailable');
    expect(apiClient.auth.refresh).not.toHaveBeenCalled();
    expect(storage.deleteItem).not.toHaveBeenCalled();
    expect(stored.get('afyattude_access_token')).toBe('valid-access-token');
    expect(stored.get('afyattude_refresh_token')).toBe('valid-refresh-token');
  });
});
