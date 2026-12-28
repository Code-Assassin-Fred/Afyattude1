import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFirebaseState = vi.hoisted(() => ({
  currentUser: null as {
    emailVerified: boolean;
    email?: string;
    displayName?: string;
    getIdToken: ReturnType<typeof vi.fn>;
  } | null,
  signOut: vi.fn().mockResolvedValue(undefined),
  signInWithEmailAndPassword: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: vi.fn(),
  GoogleAuthProvider: { credential: vi.fn() },
  signInWithCredential: vi.fn(),
  signInWithEmailAndPassword: mockFirebaseState.signInWithEmailAndPassword,
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signOut: mockFirebaseState.signOut,
  updateProfile: vi.fn(),
}));

vi.mock('../services/firebase', () => ({
  firebaseAuth: mockFirebaseState,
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

  it('signs out stale Firebase user and returns unauthenticated when backend returns 404 on restore', async () => {
    mockFirebaseState.currentUser = {
      emailVerified: true,
      email: 'deleted@example.com',
      getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({
        error: {
          code: 'not_found',
          message: 'No Afyattude account exists for this Firebase identity',
          trace_id: 'trace-1',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const storage = {
      getItem: vi.fn(async () => null),
      setItem: vi.fn(async () => {}),
      deleteItem: vi.fn(async () => {}),
    };
    const service = new AuthSessionService({ auth: { me: vi.fn(), refresh: vi.fn() } } as never, storage);

    const result = await service.restoreSession();

    expect(result.isAuthenticated).toBe(false);
    expect(result.user).toBeNull();
    expect(mockFirebaseState.signOut).toHaveBeenCalledTimes(1);
    expect(storage.deleteItem).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
    mockFirebaseState.currentUser = null;
  });
});
