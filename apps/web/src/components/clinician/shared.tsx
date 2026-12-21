'use client';

/**
 * Shared building blocks for the staff areas (Clinician Workspace + Admin Console).
 *
 * - `StaffAreaShell` gates a whole area by role using `bffAuth.me()` and renders the AppShell.
 * - `useResource` is a tiny loader hook giving every view real loading / error / reload states.
 * - Formatting helpers are display-only: no clinical math or business rules live here.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LockKeyhole, RefreshCw } from 'lucide-react';
import type { CoreSchemas } from '@afyattude/api-client';
import { AppShell, type NavItem } from '@/components/AppShell';
import { Alert, Button, Spinner } from '@/components/ui';
import { bffAuth, extractErrorMessage } from '@/lib/api';

export type StaffRole = CoreSchemas['Role'];
export type MeResponse = CoreSchemas['UserMeResponse'];

/* ------------------------------------------------------------ formatting */

export function humanize(value: string | null | undefined): string {
  if (!value) return '—';
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-KE', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatNumber(value: unknown, decimals = 1): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(decimals);
}

/** Parses an optional numeric form field; empty string → null. */
export function optionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export const TRACK_OPTIONS = [
  { value: 'liberal', label: 'Liberal', hint: 'Gentle carb reduction' },
  { value: 'moderate', label: 'Moderate', hint: 'Standard Afyattude track' },
  { value: 'strict', label: 'Strict', hint: 'Therapeutic low-carb' },
] as const;

export type TrackCode = (typeof TRACK_OPTIONS)[number]['value'];

/* ------------------------------------------------------------ data hook */

export interface Resource<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
  setData: React.Dispatch<React.SetStateAction<T | undefined>>;
}

export function useResource<T>(loader: () => Promise<T>, deps: React.DependencyList = []): Resource<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, error, loading, reload, setData };
}

/** Renders the standard loading / error wrapper around a resource. */
export function ResourceState<T>({
  resource,
  label,
  children,
}: {
  resource: Resource<T>;
  label: string;
  children: (data: T) => React.ReactNode;
}) {
  if (resource.loading && resource.data === undefined) {
    return <Spinner label={`Loading ${label}`} />;
  }
  if (resource.error && resource.data === undefined) {
    return (
      <Alert tone="danger" title={`Could not load ${label}`}>
        <p>{resource.error}</p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden />}
          onClick={resource.reload}
        >
          Retry
        </Button>
      </Alert>
    );
  }
  if (resource.data === undefined) return null;
  return <>{children(resource.data)}</>;
}

/* ------------------------------------------------------------ headings */

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold tracking-tight text-ink-primary">{title}</h2>
        {description ? <p className="mt-1 max-w-3xl text-sm text-ink-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------ auth gate */

const StaffSessionContext = createContext<MeResponse | null>(null);

export function useStaffSession(): MeResponse | null {
  return useContext(StaffSessionContext);
}

type GateState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'denied'; role?: string }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; me: MeResponse };

export function AccessDenied({ areaName, role }: { areaName: string; role?: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-danger-surface text-danger">
          <LockKeyhole className="h-5 w-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-ink-primary">Access denied</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          The {areaName} is restricted to authorised staff.
          {role ? ` Your account role (${role}) does not have access.` : null}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-md border border-border-strong bg-card px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Back to hub
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-md border border-primary bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Switch account
          </Link>
        </div>
      </div>
    </main>
  );
}

export function StaffAreaShell({
  areaName,
  allowedRoles,
  title,
  subtitle,
  navItems,
  children,
}: {
  areaName: string;
  allowedRoles: ReadonlyArray<StaffRole>;
  title: string;
  subtitle?: string;
  navItems: NavItem[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<GateState>({ kind: 'loading' });
  const rolesKey = allowedRoles.join(',');

  useEffect(() => {
    let cancelled = false;
    bffAuth
      .me()
      .then((me) => {
        if (cancelled) return;
        setState(
          allowedRoles.includes(me.user.role) ? { kind: 'ok', me } : { kind: 'denied', role: me.user.role },
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = (err as { status?: number } | null)?.status;
        if (status === 401) {
          setState({ kind: 'unauthenticated' });
          router.replace('/login');
        } else if (status === 403) {
          setState({ kind: 'denied' });
        } else {
          setState({ kind: 'error', message: extractErrorMessage(err) });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolesKey]);

  if (state.kind === 'loading' || state.kind === 'unauthenticated') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface">
        <Spinner label={state.kind === 'loading' ? 'Verifying staff access' : 'Redirecting to sign in'} />
      </main>
    );
  }
  if (state.kind === 'denied') {
    return <AccessDenied areaName={areaName} role={state.role} />;
  }
  if (state.kind === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface px-4">
        <div className="w-full max-w-md">
          <Alert tone="danger" title="Could not verify your session">
            {state.message}
          </Alert>
        </div>
      </main>
    );
  }

  return (
    <StaffSessionContext.Provider value={state.me}>
      <AppShell
        title={title}
        subtitle={subtitle}
        userName={state.me.user.full_name}
        userRole={state.me.user.role}
        navItems={navItems}
      >
        {children}
      </AppShell>
    </StaffSessionContext.Provider>
  );
}
