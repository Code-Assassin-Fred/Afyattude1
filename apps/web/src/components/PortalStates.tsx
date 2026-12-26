'use client';

import React from 'react';
import { Alert, Button, EmptyState, Spinner } from '@/components/ui';
import type { PortalRecord } from '@/lib/portal';
import { textValue } from '@/lib/portal';

export function PortalState<T>({
  loading,
  error,
  data,
  label,
  retry,
  children,
}: {
  loading: boolean;
  error: string | null;
  data: T | undefined;
  label: string;
  retry: () => void;
  children: (data: T) => React.ReactNode;
}) {
  if (loading && data === undefined) return <Spinner label={`Loading ${label}`} />;
  if (error && data === undefined) {
    return (
      <Alert tone="danger" title={`Could not load ${label}`}>
        <p>{error}</p>
        <Button className="mt-2" size="sm" variant="secondary" onClick={retry}>Retry</Button>
      </Alert>
    );
  }
  if (data === undefined) return <EmptyState title={`No ${label} data available`} />;
  return <>{children(data)}</>;
}

export function RecordList({
  rows,
  emptyTitle,
  emptyDescription,
  renderRow,
}: {
  rows: PortalRecord[];
  emptyTitle: string;
  emptyDescription: string;
  renderRow: (row: PortalRecord, index: number) => React.ReactNode;
}) {
  if (!rows.length) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <div className="space-y-3">{rows.map((row, index) => <React.Fragment key={textValue(row.id, String(index))}>{renderRow(row, index)}</React.Fragment>)}</div>;
}

export function TrendChart({
  rows,
  valueKey,
  label,
}: {
  rows: PortalRecord[];
  valueKey: string;
  label: string;
}) {
  const points = rows
    .map((row, index) => ({ index, raw: row[valueKey], value: Number(row[valueKey]) }))
    .filter((point) => point.raw !== null && point.raw !== undefined && point.raw !== '')
    .filter((point) => Number.isFinite(point.value));
  if (!points.length) return null;
  const min = Math.min(...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value));
  const span = max - min || 1;
  const coordinates = points.map((point) => {
    const x = points.length === 1 ? 150 : 8 + (point.index / Math.max(rows.length - 1, 1)) * 284;
    const y = 56 - ((point.value - min) / span) * 48;
    return `${x},${y}`;
  }).join(' ');
  return (
    <figure className="rounded-[3px] border border-border bg-card p-3">
      <figcaption className="text-xs font-semibold text-ink-secondary">{label}</figcaption>
      <svg className="mt-2 h-16 w-full" viewBox="0 0 300 64" role="img" aria-label={`${label} trend`}>
        <line x1="4" y1="60" x2="296" y2="60" stroke="currentColor" className="text-border-strong" />
        <polyline points={coordinates} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="text-primary" />
      </svg>
      <p className="text-xs text-ink-muted">{points[0]?.value} → {points[points.length - 1]?.value} · {points.length} measurement(s)</p>
    </figure>
  );
}
