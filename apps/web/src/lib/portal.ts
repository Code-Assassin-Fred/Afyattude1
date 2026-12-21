import { webApiClient } from '@/lib/api';

export type PortalRecord = Record<string, unknown>;

export async function readPortalData<T>(path: string): Promise<T> {
  return webApiClient.request<T>('GET', path);
}

export async function runPortalAction<T = unknown>(actionId: string, payload: PortalRecord = {}): Promise<T> {
  const [objectType, action] = actionId.split('.');
  if (!objectType || !action) throw new Error(`Invalid action id: ${actionId}`);
  return webApiClient.executeAction<object, T>(objectType, action, payload);
}

export function rowsFrom(value: unknown): PortalRecord[] {
  if (Array.isArray(value)) return value.filter(isRecord);
  if (!isRecord(value)) return [];
  if (isRecord(value.data)) {
    const nestedRows = rowsFrom(value.data);
    if (nestedRows.length) return nestedRows;
  }
  for (const key of [
    'items', 'records', 'results', 'requests', 'reports', 'drafts', 'configs', 'members', 'themes',
    'planned_meals', 'slots', 'logs', 'data', 'foods', 'checkins', 'schedules',
  ]) {
    if (Array.isArray(value[key])) return (value[key] as unknown[]).filter(isRecord);
  }
  return [];
}

export function isRecord(value: unknown): value is PortalRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function textValue(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
