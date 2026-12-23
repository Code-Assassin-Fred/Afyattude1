import NetInfo from '@react-native-community/netinfo';
import type { CoreSchemas } from '@afyattude/api-client';
import type { ActionId, EnrollmentStatus, GlucoseUnit } from '@afyattude/shared-types';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  OfflineStore,
  createExpoSqliteAdapter,
  createInMemorySqliteAdapter,
} from '../offline/sqlite-store';
import { SyncWorker, type SyncDrainResult } from '../offline/sync-worker';
import { authSessionService, type AuthSessionState } from './auth-session';
import { mobileApiClient } from './mobile-api';

interface AuthContextValue extends AuthSessionState {
  isLoading: boolean;
  sessionError: string | null;
  setGlucoseUnit: (unit: GlucoseUnit) => void;
  refreshSession: () => Promise<AuthSessionState>;
  login: (email: string, password: string) => Promise<AuthSessionState>;
  loginWithGoogleIdToken: (idToken: string) => Promise<AuthSessionState>;
  register: (email: string, password: string, fullName: string) => Promise<AuthSessionState>;
  registerWithGoogleIdToken: (idToken: string) => Promise<AuthSessionState>;
  logout: () => Promise<void>;
  applyEnrollmentStatus: (
    status: EnrollmentStatus,
    profile?: CoreSchemas['MemberProfile'] | null,
  ) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthSessionState>({
    isAuthenticated: false,
    user: null,
    enrollmentStatus: null,
    profile: null,
    glucoseUnit: 'mmol_l',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    try {
      const next = await authSessionService.restoreSession();
      setState(next);
      setSessionError(null);
      return next;
    } catch (error) {
      setSessionError(
        error instanceof Error ? error.message : 'Unable to verify your Afyattude session.',
      );
      throw error;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    authSessionService
      .restoreSession()
      .then((next) => {
        if (mounted) {
          setState(next);
          setSessionError(null);
        }
      })
      .catch((error: unknown) => {
        if (mounted) {
          setSessionError(
            error instanceof Error ? error.message : 'Unable to verify your Afyattude session.',
          );
        }
      })
      .finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const next = await authSessionService.login({ email, password });
    setState(next);
    setSessionError(null);
    return next;
  }, []);

  const loginWithGoogleIdToken = useCallback(async (idToken: string) => {
    const next = await authSessionService.loginWithGoogleIdToken(idToken);
    setState(next);
    setSessionError(null);
    return next;
  }, []);

  const register = useCallback(async (email: string, password: string, fullName: string) => {
    const next = await authSessionService.registerWithEmail(email, password, fullName);
    setState(next);
    setSessionError(null);
    return next;
  }, []);

  const registerWithGoogleIdToken = useCallback(
    async (idToken: string) => {
      const next = await authSessionService.registerWithGoogleIdToken(idToken);
      setState(next);
      setSessionError(null);
      return next;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await authSessionService.logout();
    } finally {
      setState({
        isAuthenticated: false,
        user: null,
        enrollmentStatus: null,
        profile: null,
        glucoseUnit: 'mmol_l',
      });
      setSessionError(null);
    }
  }, []);

  const setGlucoseUnit = useCallback((unit: GlucoseUnit) => {
    setState((prev) => ({ ...prev, glucoseUnit: unit }));
  }, []);

  const applyEnrollmentStatus = useCallback(
    (status: EnrollmentStatus, profile?: CoreSchemas['MemberProfile'] | null) => {
      setState((prev) => ({
        ...prev,
        enrollmentStatus: status,
        profile: profile !== undefined ? profile : prev.profile,
      }));
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      isLoading,
      sessionError,
      setGlucoseUnit,
      refreshSession,
      login,
      loginWithGoogleIdToken,
      register,
      registerWithGoogleIdToken,
      logout,
      applyEnrollmentStatus,
    }),
    [
      state,
      isLoading,
      sessionError,
      setGlucoseUnit,
      refreshSession,
      login,
      loginWithGoogleIdToken,
      register,
      registerWithGoogleIdToken,
      logout,
      applyEnrollmentStatus,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthSession(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used inside AuthSessionProvider');
  }
  return ctx;
}

interface OfflineContextValue {
  isReady: boolean;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncResult: SyncDrainResult | null;
  store: OfflineStore;
  executeOrQueueAction: (
    actionId: ActionId,
    payload: Record<string, unknown>,
  ) => Promise<{ mode: 'synced' | 'queued'; response?: unknown; idempotencyKey: string }>;
  syncNow: () => Promise<SyncDrainResult>;
  refreshPendingCount: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<OfflineStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = new OfflineStore(createInMemorySqliteAdapter());
  }
  const readyResolverRef = useRef<(() => void) | null>(null);
  const readyPromiseRef = useRef<Promise<void> | null>(null);
  if (!readyPromiseRef.current) {
    readyPromiseRef.current = new Promise<void>((resolve) => {
      readyResolverRef.current = resolve;
    });
  }
  const [store, setStore] = useState<OfflineStore>(storeRef.current);
  const workerRef = useRef<SyncWorker>(new SyncWorker(storeRef.current, mobileApiClient));
  const [isReady, setIsReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<SyncDrainResult | null>(null);

  const refreshPendingCount = useCallback(async () => {
    const count = await store.getPendingCount();
    setPendingCount(count);
  }, [store]);

  const syncNow = useCallback(async (): Promise<SyncDrainResult> => {
    await readyPromiseRef.current;
    setIsSyncing(true);
    try {
      const result = await workerRef.current.drainQueue();
      setLastSyncResult(result);
      setPendingCount(result.remainingPending);
      return result;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    createExpoSqliteAdapter()
      .then(async (adapter) => {
        const nativeStore = new OfflineStore(adapter);
        await nativeStore.init();
        if (!active) return;
        workerRef.current = new SyncWorker(nativeStore, mobileApiClient);
        setStore(nativeStore);
        const count = await nativeStore.getPendingCount();
        if (active) {
          setPendingCount(count);
          setIsReady(true);
          readyResolverRef.current?.();
        }
      })
      .catch(async () => {
        await storeRef.current?.init();
        if (active) {
          setIsReady(true);
          readyResolverRef.current?.();
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    NetInfo.fetch().then((net) => {
      if (!mounted) return;
      const connected = Boolean(net.isConnected && net.isInternetReachable !== false);
      setIsOnline(connected);
      if (connected) {
        syncNow().catch(() => {});
      }
    });

    const unsubscribe = NetInfo.addEventListener((net) => {
      const connected = Boolean(net.isConnected && net.isInternetReachable !== false);
      setIsOnline(connected);
      if (connected) {
        syncNow().catch(() => {});
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [syncNow]);

  const executeOrQueueAction = useCallback(
    async (actionId: ActionId, payload: Record<string, unknown>) => {
      await readyPromiseRef.current;
      const result = await workerRef.current.executeOrQueue({
        isOnline,
        actionId,
        payload,
      });
      await refreshPendingCount();
      return {
        mode: result.mode,
        response: result.response,
        idempotencyKey: result.idempotencyKey,
      };
    },
    [isOnline, refreshPendingCount],
  );

  const value = useMemo<OfflineContextValue>(
    () => ({
      isReady,
      isOnline,
      pendingCount,
      isSyncing,
      lastSyncResult,
      store,
      executeOrQueueAction,
      syncNow,
      refreshPendingCount,
    }),
    [
      isReady,
      isOnline,
      pendingCount,
      isSyncing,
      lastSyncResult,
      store,
      executeOrQueueAction,
      syncNow,
      refreshPendingCount,
    ],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOfflineSync(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    throw new Error('useOfflineSync must be used inside OfflineProvider');
  }
  return ctx;
}
