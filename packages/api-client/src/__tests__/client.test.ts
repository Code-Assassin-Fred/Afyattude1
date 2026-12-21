import { describe, expect, it, vi } from 'vitest';
import type { ErrorEnvelope } from '@afyattude/shared-types';
import { AfyattudeApiClient, AfyattudeApiError } from '../index.js';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AfyattudeApiClient', () => {
  it('injects Bearer Authorization header from async getAccessToken and honors credentials', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        user: {
          id: 'u-1',
          tenant_id: 't-1',
          email: 'member@afyattude.co.ke',
          full_name: 'Amina Wanjiku',
          role: 'member',
          account_status: 'active',
          preferred_glucose_unit: 'mmol_l',
        },
        enrollment_status: 'approved_active',
        profile: null,
      }),
    );

    const client = new AfyattudeApiClient({
      baseUrl: 'https://api.afyattude.co.ke/',
      getAccessToken: async () => 'jwt-token-123',
      credentials: 'omit',
      fetch: fetchMock,
    });

    const result = await client.auth.me();
    expect(result.user.email).toBe('member@afyattude.co.ke');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.afyattude.co.ke/v1/auth/me');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('omit');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer jwt-token-123',
      Accept: 'application/json',
    });
  });

  it('supports web BFF cookie credentials="include" without Authorization header when token is null', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ records: [] }));

    const client = new AfyattudeApiClient({
      baseUrl: '/api',
      getAccessToken: () => null,
      credentials: 'include',
      fetch: fetchMock,
    });

    await client.consent.list();

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/consent');
    expect(init.credentials).toBe('include');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('omits Idempotency-Key on non-mutation GET requests', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ items: [] }));

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      fetch: fetchMock,
    });

    await client.nutrition.searchFoods({ q: 'sukuma wiki', source: 'kfct_2018', limit: 10 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'http://localhost:4000/v1/nutrition/foods/search?q=sukuma+wiki&source=kfct_2018&limit=10',
    );
    expect(init.method).toBe('GET');
    const headers = init.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toBeUndefined();
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('automatically generates a UUID v4 Idempotency-Key on POST/PUT/PATCH/DELETE mutations', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      fetch: fetchMock,
    });

    await client.journal.upsertDailyLog('2026-12-21', {
      fasting_glucose_mmol: 5.3,
      movement_minutes: 30,
      steps_count: 7500,
      hydration_cups: 8,
    });

    await client.nutrition.updateSavedMeal('meal-1', {
      name: 'Ugali & Sukuma',
      scope: 'personal',
      items: [{ food_id: 'food-1', grams: 150 }],
    });

    await client.request('DELETE', '/v1/nutrition/saved-meals/meal-1');

    expect(fetchMock).toHaveBeenCalledTimes(3);

    const keys = fetchMock.mock.calls.map((call) => {
      const [, init] = call as unknown as [string, RequestInit];
      return (init.headers as Record<string, string>)['Idempotency-Key'];
    });

    for (const key of keys) {
      expect(key).toMatch(UUID_V4_REGEX);
    }
    expect(new Set(keys).size).toBe(3);
  });

  it('uses explicit caller-supplied Idempotency-Key for offline mobile queue replays', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          id: 'log-1',
          member_id: 'm-1',
          log_date: '2026-12-21',
          meal_slot: 'lunch',
          logging_method: 'manual',
          title: 'Githeri',
          total_kcal: 420,
          total_carbs_g: 55,
          total_fiber_g: 12,
          total_net_carbs_g: 43,
          total_protein_g: 18,
          total_fat_g: 10,
          logged_at: '2026-12-21T12:30:00Z',
        },
        201,
      ),
    );

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      fetch: fetchMock,
    });

    const offlineKey = '7e1e0f90-4a83-4b5a-9b85-3a9a1b6a9f01';
    await client.nutrition.createManualMealLog(
      {
        log_date: '2026-12-21',
        meal_slot: 'lunch',
        logging_method: 'manual',
        title: 'Githeri',
        items: [{ food_id: 'food-githeri', grams: 250 }],
      },
      { idempotencyKey: offlineKey },
    );

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(offlineKey);
  });

  it('constructs POST /v1/actions/{objectType}/{action} for executeAction', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        action_id: 'fasting.start',
        trace_id: 'trace-action-1',
        data: { id: 'fast-1', status: 'active' },
      }),
    );

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      getAccessToken: () => 'tok-act',
      fetch: fetchMock,
    });

    const res = await client.executeAction<{ protocol: string; target_hours: number }, {
      action_id: string;
      trace_id: string;
      data: { id: string; status: string };
    }>(
      'fasting',
      'start',
      { protocol: '16:8', target_hours: 16 },
      { idempotencyKey: 'custom-action-key' },
    );

    expect(res.action_id).toBe('fasting.start');
    expect(res.data.status).toBe('active');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/v1/actions/fasting/start');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ protocol: '16:8', target_hours: 16 }));
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('custom-action-key');
  });

  it.each<[number, ErrorEnvelope]>([
    [
      403,
      {
        error: {
          code: 'member_pending_approval',
          message: 'Member enrollment is pending clinician approval.',
          trace_id: 'trace-pending-1',
        },
      },
    ],
    [
      403,
      {
        error: {
          code: 'policy_denied',
          message: 'Clinician role required for enrollment approval.',
          trace_id: 'trace-policy-2',
        },
      },
    ],
    [
      400,
      {
        error: {
          code: 'validation_failed',
          message: 'fasting_glucose_mmol must be positive',
          trace_id: 'trace-val-3',
          details: { field: 'fasting_glucose_mmol' },
        },
      },
    ],
  ])('parses ErrorEnvelope (%i %s) into AfyattudeApiError', async (status, envelope) => {
    const fetchMock = vi.fn(async () => jsonResponse(envelope, status));

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      fetch: fetchMock,
    });

    let caught: unknown;
    try {
      await client.journal.startFasting({ protocol: '16:8', target_hours: 16 });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AfyattudeApiError);
    const apiErr = caught as AfyattudeApiError;
    expect(apiErr.status).toBe(status);
    expect(apiErr.code).toBe(envelope.error.code);
    expect(apiErr.message).toBe(envelope.error.message);
    expect(apiErr.traceId).toBe(envelope.error.trace_id);
    expect(apiErr.details).toEqual(envelope.error.details);
    expect(apiErr.envelope).toEqual(envelope);
  });

  it('calls admin AI provider config list, upsert, and test endpoints', async () => {
    const configPayload = {
      id: 'cfg-1',
      provider_id: 'openai' as const,
      workload_scope: 'client_triage' as const,
      model_name: 'gpt-4o-mini',
      base_url: null,
      has_api_key: true,
      zero_retention_verified: true,
      is_enabled: true,
      updated_at: '2026-12-21T09:00:00Z',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ configs: [configPayload] }))
      .mockResolvedValueOnce(jsonResponse(configPayload))
      .mockResolvedValueOnce(
        jsonResponse({
          config_id: 'cfg-1',
          ok: true,
          latency_ms: 142,
          message: 'Zero-retention health check passed',
        }),
      );

    const client = new AfyattudeApiClient({
      baseUrl: 'http://localhost:4000',
      getAccessToken: () => 'admin-jwt',
      fetch: fetchMock,
    });

    const listRes = await client.admin.aiConfigs.list();
    expect(listRes.configs).toHaveLength(1);
    expect(listRes.configs[0]?.model_name).toBe('gpt-4o-mini');

    const upsertRes = await client.admin.aiConfigs.upsert({
      provider_id: 'openai',
      workload_scope: 'client_triage',
      model_name: 'gpt-4o-mini',
      api_key: 'sk-test-redacted',
      zero_retention_verified: true,
      is_enabled: true,
    });
    expect(upsertRes.id).toBe('cfg-1');

    const testRes = await client.admin.aiConfigs.test('cfg-1');
    expect(testRes.ok).toBe(true);
    expect(testRes.latency_ms).toBe(142);

    const [url0, init0] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url0).toBe('http://localhost:4000/v1/admin/ai-provider-configs');
    expect(init0.method).toBe('GET');
    expect((init0.headers as Record<string, string>)['Idempotency-Key']).toBeUndefined();

    const [url1, init1] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url1).toBe('http://localhost:4000/v1/admin/ai-provider-configs');
    expect(init1.method).toBe('PUT');
    expect((init1.headers as Record<string, string>)['Idempotency-Key']).toMatch(UUID_V4_REGEX);

    const [url2, init2] = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect(url2).toBe('http://localhost:4000/v1/admin/ai-provider-configs/cfg-1/test');
    expect(init2.method).toBe('POST');
    expect((init2.headers as Record<string, string>)['Idempotency-Key']).toMatch(UUID_V4_REGEX);
    expect((init2.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });
});
