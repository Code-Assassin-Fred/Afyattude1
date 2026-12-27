import type {
  AiContract,
  CoreContract,
  ErrorCode,
  ErrorEnvelope,
  NutritionContract,
} from '@afyattude/shared-types';

export type CoreSchemas = CoreContract.components['schemas'];
export type NutritionSchemas = NutritionContract.components['schemas'];
export type AiSchemas = AiContract.components['schemas'];

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface AfyattudeApiClientConfig {
  baseUrl: string;
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  credentials?: RequestCredentials;
  fetch?: FetchLike;
  headers?: Record<string, string>;
  generateIdempotencyKey?: () => string;
}

export interface RequestOptions {
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  credentials?: RequestCredentials;
}

const MUTATION_METHODS: ReadonlySet<HttpMethod> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const VALID_ERROR_CODES: ReadonlySet<ErrorCode> = new Set([
  'policy_denied',
  'approval_required',
  'member_pending_approval',
  'validation_failed',
  'not_found',
  'conflict',
]);

/**
 * Generates an RFC 4122 v4 UUID across Node, Browser, and React Native Expo runtimes.
 */
export function generateUuidV4(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const val = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (!isRecord(value) || !isRecord(value.error)) {
    return false;
  }
  const { code, message, trace_id } = value.error;
  return (
    typeof code === 'string' &&
    VALID_ERROR_CODES.has(code as ErrorCode) &&
    typeof message === 'string' &&
    typeof trace_id === 'string'
  );
}

function fallbackErrorCodeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
    case 422:
      return 'validation_failed';
    case 401:
    case 403:
      return 'policy_denied';
    case 404:
      return 'not_found';
    case 409:
      return 'conflict';
    default:
      return 'validation_failed';
  }
}

export class AfyattudeApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly traceId: string;
  readonly details?: Record<string, unknown>;
  readonly envelope: ErrorEnvelope;

  constructor(status: number, envelope: ErrorEnvelope) {
    super(envelope.error.message);
    this.name = 'AfyattudeApiError';
    this.status = status;
    this.code = envelope.error.code;
    this.traceId = envelope.error.trace_id;
    this.details = envelope.error.details;
    this.envelope = envelope;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function buildQueryString(
  query?: Record<string, string | number | boolean | null | undefined>,
): string {
  if (!query) {
    return '';
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      params.set(key, String(value));
    }
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

function hasHeaderIgnoreCase(headers: Record<string, string>, targetName: string): boolean {
  const lower = targetName.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

export class AfyattudeApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () =>
    | string
    | null
    | undefined
    | Promise<string | null | undefined>;
  private readonly credentials: RequestCredentials;
  private readonly fetchImpl: FetchLike;
  private readonly defaultHeaders: Record<string, string>;
  private readonly generateIdempotencyKey: () => string;

  constructor(config: AfyattudeApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.getAccessToken = config.getAccessToken;
    this.credentials = config.credentials ?? 'omit';
    const resolvedFetch =
      config.fetch ??
      (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined);
    if (!resolvedFetch) {
      throw new Error('Fetch implementation is not available in this runtime.');
    }
    this.fetchImpl = resolvedFetch;
    this.defaultHeaders = { ...config.headers };
    this.generateIdempotencyKey = config.generateIdempotencyKey ?? generateUuidV4;
  }

  /**
   * Executes a governed mutation via the Action Parity gateway: POST /v1/actions/{objectType}/{action}.
   */
  async executeAction<
    TReq = Record<string, unknown>,
    TRes = CoreSchemas['GovernedActionResult'],
  >(
    objectType: string,
    action: string,
    payload: TReq,
    options?: RequestOptions,
  ): Promise<TRes> {
    return this.request<TRes>(
      'POST',
      `/v1/actions/${encodeURIComponent(objectType)}/${encodeURIComponent(action)}`,
      {
        body: payload,
        options,
      },
    );
  }

  async listActions(options?: RequestOptions): Promise<{ actions: CoreSchemas['ActionDescriptor'][] }> {
    return this.request<{ actions: CoreSchemas['ActionDescriptor'][] }>('GET', '/v1/actions', {
      options,
    });
  }

  readonly auth = {
    register: (input: CoreSchemas['RegisterRequest'], options?: RequestOptions) =>
      this.request<CoreSchemas['AuthSessionResponse']>('POST', '/v1/auth/register', {
        body: input,
        options,
      }),
    login: (input: CoreSchemas['LoginRequest'], options?: RequestOptions) =>
      this.request<CoreSchemas['AuthSessionResponse']>('POST', '/v1/auth/login', {
        body: input,
        options,
      }),
    refresh: (input: { refresh_token: string }, options?: RequestOptions) =>
      this.request<CoreSchemas['AuthSessionResponse']>('POST', '/v1/auth/refresh', {
        body: input,
        options,
      }),
    logout: (input?: { refresh_token?: string }, options?: RequestOptions) =>
      this.request<CoreSchemas['OkResponse']>('POST', '/v1/auth/logout', {
        body: input,
        options,
      }),
    requestPasswordReset: (input: { email: string }, options?: RequestOptions) =>
      this.request<CoreSchemas['OkResponse']>('POST', '/v1/auth/request-password-reset', {
        body: input,
        options,
      }),
    resetPassword: (input: { token: string; new_password: string }, options?: RequestOptions) =>
      this.request<CoreSchemas['OkResponse']>('POST', '/v1/auth/reset-password', {
        body: input,
        options,
      }),
    me: (options?: RequestOptions) =>
      this.request<CoreSchemas['UserMeResponse']>('GET', '/v1/auth/me', { options }),
    updateMe: (input: CoreSchemas['UserProfileUpdateInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['UserSummary']>('PATCH', '/v1/auth/me', {
        body: input,
        options,
      }),
  };

  readonly consent = {
    record: (input: CoreSchemas['ConsentRecordInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['ConsentRecord']>('POST', '/v1/consent', {
        body: input,
        options,
      }),
    list: (options?: RequestOptions) =>
      this.request<{ records: CoreSchemas['ConsentRecord'][] }>('GET', '/v1/consent', { options }),
  };

  readonly onboarding = {
    getProgress: (options?: RequestOptions) =>
      this.request<CoreSchemas['OnboardingProgress']>('GET', '/v1/onboarding/progress', {
        options,
      }),
    complete: (options?: RequestOptions) =>
      this.request<CoreSchemas['OnboardingProgress']>('POST', '/v1/onboarding/complete', {
        options,
      }),
    submitBaseline: (input: CoreSchemas['OnboardingBaselineInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['MemberProfile']>('POST', '/v1/onboarding/baseline', {
        body: input,
        options,
      }),
    recordScorecard: (input: CoreSchemas['BiomarkerAssessmentInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['BiomarkerAssessment']>('POST', '/v1/onboarding/scorecard', {
        body: input,
        options,
      }),
    getLatestScorecard: (options?: RequestOptions) =>
      this.request<CoreSchemas['BiomarkerAssessment']>('GET', '/v1/onboarding/scorecard', {
        options,
      }),
    lockFutureSelfLetter: (
      input: { letter_text: string; audio_object_key?: string | null },
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['FutureSelfLetter']>('POST', '/v1/onboarding/future-self-letter', {
        body: input,
        options,
      }),
    getFutureSelfLetter: (options?: RequestOptions) =>
      this.request<CoreSchemas['FutureSelfLetter']>('GET', '/v1/onboarding/future-self-letter', {
        options,
      }),
  };

  readonly enrollment = {
    listPending: (options?: RequestOptions) =>
      this.request<{ items: CoreSchemas['PendingEnrollmentItem'][] }>(
        'GET',
        '/v1/enrollment/pending',
        { options },
      ),
    approve: (
      memberId: string,
      input: CoreSchemas['EnrollmentApproveInput'],
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['MemberProfile']>(
        'POST',
        `/v1/enrollment/${encodeURIComponent(memberId)}/approve`,
        { body: input, options },
      ),
    requestChanges: (
      memberId: string,
      input: { clinician_review_notes: string },
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['MemberProfile']>(
        'POST',
        `/v1/enrollment/${encodeURIComponent(memberId)}/request-changes`,
        { body: input, options },
      ),
  };

  readonly nutrition = {
    searchFoods: (
      params: {
        q: string;
        source?: 'all' | NutritionSchemas['FoodSource'];
        limit?: number;
      },
      options?: RequestOptions,
    ) =>
      this.request<{ items: NutritionSchemas['FoodItem'][] }>('GET', '/v1/nutrition/foods/search', {
        query: params,
        options,
      }),
    lookupBarcode: (barcode: string, options?: RequestOptions) =>
      this.request<NutritionSchemas['FoodItem']>(
        'GET',
        `/v1/nutrition/foods/barcode/${encodeURIComponent(barcode)}`,
        { options },
      ),
    createSavedMeal: (input: NutritionSchemas['SavedMealInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['SavedMeal']>('POST', '/v1/nutrition/saved-meals', {
        body: input,
        options,
      }),
    listSavedMeals: (
      params?: { scope?: 'all' | 'personal' | 'family' | 'admin_template' },
      options?: RequestOptions,
    ) =>
      this.request<{ items: NutritionSchemas['SavedMeal'][] }>('GET', '/v1/nutrition/saved-meals', {
        query: params,
        options,
      }),
    updateSavedMeal: (
      savedMealId: string,
      input: NutritionSchemas['SavedMealInput'],
      options?: RequestOptions,
    ) =>
      this.request<NutritionSchemas['SavedMeal']>(
        'PATCH',
        `/v1/nutrition/saved-meals/${encodeURIComponent(savedMealId)}`,
        { body: input, options },
      ),
    confirmPlannedMeal: (
      input: { weekly_slot_id: string; log_date: string; portion_multiplier?: number },
      options?: RequestOptions,
    ) =>
      this.request<NutritionSchemas['MealLog']>(
        'POST',
        '/v1/nutrition/meal-logs/confirm-planned',
        { body: input, options },
      ),
    createManualMealLog: (input: NutritionSchemas['ManualMealLogInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['MealLog']>('POST', '/v1/nutrition/meal-logs/manual', {
        body: input,
        options,
      }),
    swapPlannedMeal: (input: NutritionSchemas['SwapPlannedMealInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['MealLog']>('POST', '/v1/nutrition/meal-logs/swap-planned', {
        body: input,
        options,
      }),
  };

  readonly households = {
    create: (input: { name: string }, options?: RequestOptions) =>
      this.request<NutritionSchemas['Household']>('POST', '/v1/nutrition/households', {
        body: input,
        options,
      }),
    join: (input: { invite_code: string }, options?: RequestOptions) =>
      this.request<NutritionSchemas['Household']>('POST', '/v1/nutrition/households/join', {
        body: input,
        options,
      }),
    get: (householdId: string, options?: RequestOptions) =>
      this.request<NutritionSchemas['Household']>(
        'GET',
        `/v1/nutrition/households/${encodeURIComponent(householdId)}`,
        { options },
      ),
  };

  readonly weeklyPlans = {
    getActive: (options?: RequestOptions) =>
      this.request<NutritionSchemas['WeeklySchedule']>('GET', '/v1/meal-plans/weekly-schedules', {
        options,
      }),
    upsert: (input: NutritionSchemas['WeeklyScheduleInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['WeeklySchedule']>('PUT', '/v1/meal-plans/weekly-schedules', {
        body: input,
        options,
      }),
    removeSlot: (slotId: string, options?: RequestOptions) =>
      this.request<NutritionSchemas['WeeklySchedule']>(
        'DELETE',
        `/v1/meal-plans/weekly-schedules/slots/${encodeURIComponent(slotId)}`,
        { options },
      ),
    getToday: (params?: { date?: string }, options?: RequestOptions) =>
      this.request<NutritionSchemas['TodayPlannedMealsResponse']>(
        'GET',
        '/v1/meal-plans/weekly-schedules/today',
        { query: params, options },
      ),
    applyTemplate: (
      input: { template_id: string; household_id?: string | null },
      options?: RequestOptions,
    ) =>
      this.request<NutritionSchemas['WeeklySchedule']>(
        'POST',
        '/v1/meal-plans/weekly-schedules/apply-template',
        { body: input, options },
      ),
  };

  readonly journal = {
    startFasting: (
      input: {
        protocol: '14:10' | '16:8' | '18:6' | 'custom';
        target_hours: number;
        started_at?: string;
      },
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['FastingSession']>('POST', '/v1/journal/fasting/start', {
        body: input,
        options,
      }),
    stopFasting: (input?: { ended_at?: string; cancel?: boolean }, options?: RequestOptions) =>
      this.request<CoreSchemas['FastingSession']>('POST', '/v1/journal/fasting/stop', {
        body: input,
        options,
      }),
    getActiveFasting: (options?: RequestOptions) =>
      this.request<{ session: CoreSchemas['FastingSession'] | null }>(
        'GET',
        '/v1/journal/fasting/active',
        { options },
      ),
    upsertDailyLog: (
      logDate: string,
      input: CoreSchemas['DailyLogInput'],
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['DailyLog']>(
        'PUT',
        `/v1/journal/daily-logs/${encodeURIComponent(logDate)}`,
        { body: input, options },
      ),
    listDailyLogs: (params?: { from?: string; to?: string }, options?: RequestOptions) =>
      this.request<{ items: CoreSchemas['DailyLog'][] }>('GET', '/v1/journal/daily-logs', {
        query: params,
        options,
      }),
    prefillWeeklyCheckin: (params: { week_number: number }, options?: RequestOptions) =>
      this.request<CoreSchemas['WeeklyCheckinPrefill']>(
        'GET',
        '/v1/journal/weekly-checkins/prefill',
        { query: params, options },
      ),
    submitWeeklyCheckin: (input: CoreSchemas['WeeklyCheckinInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['WeeklyCheckin']>('POST', '/v1/journal/weekly-checkins', {
        body: input,
        options,
      }),
    listWeeklyThemes: (options?: RequestOptions) =>
      this.request<{ themes: CoreSchemas['WeeklyTheme'][] }>('GET', '/v1/journal/weekly-themes', {
        options,
      }),
    getProgressCharts: (params?: { days?: number }, options?: RequestOptions) =>
      this.request<CoreSchemas['ProgressChartsResponse']>('GET', '/v1/journal/progress-charts', {
        query: params,
        options,
      }),
    upsertFertilityLog: (
      logDate: string,
      input: CoreSchemas['FertilityLogInput'],
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['FertilityLog']>(
        'PUT',
        `/v1/journal/fertility-logs/${encodeURIComponent(logDate)}`,
        { body: input, options },
      ),
    listFertilityLogs: (params?: { from?: string; to?: string }, options?: RequestOptions) =>
      this.request<{ items: CoreSchemas['FertilityLog'][] }>('GET', '/v1/journal/fertility-logs', {
        query: params,
        options,
      }),
  };

  readonly clinician = {
    listRiskFlaggedCohort: (options?: RequestOptions) =>
      this.request<{ items: CoreSchemas['RiskFlaggedMember'][] }>(
        'GET',
        '/v1/clinician/risk-flagged-cohort',
        { options },
      ),
    getMemberWellnessOverlay: (memberId: string, options?: RequestOptions) =>
      this.request<CoreSchemas['ProgressChartsResponse']>(
        'GET',
        `/v1/clinician/members/${encodeURIComponent(memberId)}/wellness-overlay`,
        { options },
      ),
    getMealAuditStream: (memberId: string, options?: RequestOptions) =>
      this.request<{ items: Record<string, unknown>[] }>(
        'GET',
        `/v1/clinician/members/${encodeURIComponent(memberId)}/meal-audit-stream`,
        { options },
      ),
    updateProtocol: (
      memberId: string,
      input: CoreSchemas['UpdateProtocolInput'],
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['MemberProfile']>(
        'PATCH',
        `/v1/clinician/members/${encodeURIComponent(memberId)}/protocol`,
        { body: input, options },
      ),
    scheduleLabFollowup: (
      memberId: string,
      input: CoreSchemas['LabFollowupInput'],
      options?: RequestOptions,
    ) =>
      this.request<CoreSchemas['LabFollowup']>(
        'POST',
        `/v1/clinician/members/${encodeURIComponent(memberId)}/lab-followups`,
        { body: input, options },
      ),
    generateConsultationPdf: (memberId: string, options?: RequestOptions) =>
      this.request<{ object_key: string; download_url: string }>(
        'POST',
        `/v1/clinician/members/${encodeURIComponent(memberId)}/consultation-pdf`,
        { options },
      ),
  };

  readonly admin = {
    upsertUser: (input: CoreSchemas['AdminUserUpsertInput'], options?: RequestOptions) =>
      this.request<CoreSchemas['UserSummary']>('PUT', '/v1/admin/users', {
        body: input,
        options,
      }),
    toggleUserActive: (userId: string, input: { active: boolean }, options?: RequestOptions) =>
      this.request<CoreSchemas['UserSummary']>(
        'PATCH',
        `/v1/admin/users/${encodeURIComponent(userId)}/toggle-active`,
        { body: input, options },
      ),
    getPlatformOverview: (options?: RequestOptions) =>
      this.request<CoreSchemas['PlatformOverview']>('GET', '/v1/admin/platform-overview', {
        options,
      }),
    listAuditLogs: (params?: { action_id?: string; limit?: number }, options?: RequestOptions) =>
      this.request<{ items: CoreSchemas['AuditLogEntry'][] }>('GET', '/v1/admin/audit-logs', {
        query: params,
        options,
      }),
    listConsentRecords: (options?: RequestOptions) =>
      this.request<{ records: CoreSchemas['ConsentRecord'][] }>('GET', '/v1/admin/consent-records', {
        options,
      }),
    upsertFood: (input: NutritionSchemas['AdminFoodUpsertInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['FoodItem']>('PUT', '/v1/admin/nutrition/foods', {
        body: input,
        options,
      }),
    upsertTemplate: (input: NutritionSchemas['WeeklyScheduleInput'], options?: RequestOptions) =>
      this.request<NutritionSchemas['WeeklySchedule']>('PUT', '/v1/admin/meal-plans/templates', {
        body: input,
        options,
      }),
    aiConfigs: {
      list: (options?: RequestOptions) =>
        this.request<{ configs: CoreSchemas['AiProviderConfig'][] }>(
          'GET',
          '/v1/admin/ai-provider-configs',
          { options },
        ),
      upsert: (input: CoreSchemas['AiProviderConfigInput'], options?: RequestOptions) =>
        this.request<CoreSchemas['AiProviderConfig']>('PUT', '/v1/admin/ai-provider-configs', {
          body: input,
          options,
        }),
      test: (configId: string, options?: RequestOptions) =>
        this.request<CoreSchemas['AiProviderTestResult']>(
          'POST',
          `/v1/admin/ai-provider-configs/${encodeURIComponent(configId)}/test`,
          { options },
        ),
    },
  };

  readonly triage = {
    submitRequest: (input: AiSchemas['TriageSubmitInput'], options?: RequestOptions) =>
      this.request<AiSchemas['TriageMemberView']>('POST', '/v1/ai/triage/requests', {
        body: input,
        options,
      }),
    listMy: (options?: RequestOptions) =>
      this.request<{ items: AiSchemas['TriageMemberView'][] }>('GET', '/v1/ai/triage/my-requests', {
        options,
      }),
    clinicianInbox: (options?: RequestOptions) =>
      this.request<{ items: AiSchemas['TriageClinicianView'][] }>(
        'GET',
        '/v1/ai/triage/clinician-inbox',
        { options },
      ),
    clinicianReview: (
      triageId: string,
      input: AiSchemas['TriageClinicianReviewInput'],
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['TriageClinicianView']>(
        'POST',
        `/v1/ai/triage/requests/${encodeURIComponent(triageId)}/review`,
        { body: input, options },
      ),
  };

  readonly coaching = {
    generateDraft: (
      input: {
        member_id: string;
        draft_type: 'weekly_feedback' | 'kenyan_meal_swap' | 'pre_visit_summary';
      },
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['CoachingDraft']>('POST', '/v1/ai/coaching/drafts/generate', {
        body: input,
        options,
      }),
    listDrafts: (params?: { member_id?: string }, options?: RequestOptions) =>
      this.request<{ items: AiSchemas['CoachingDraft'][] }>('GET', '/v1/ai/coaching/drafts', {
        query: params,
        options,
      }),
    approveSend: (
      draftId: string,
      input: { action: 'approve_send' | 'discard'; final_sent_text?: string | null },
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['CoachingDraft']>(
        'POST',
        `/v1/ai/coaching/drafts/${encodeURIComponent(draftId)}/approve-send`,
        { body: input, options },
      ),
  };

  readonly reports = {
    generateWeekly: (input: AiSchemas['GenerateReportInput'], options?: RequestOptions) =>
      this.request<AiSchemas['ProgressReport']>('POST', '/v1/ai/reports/generate-weekly', {
        body: input,
        options,
      }),
    generateMonthly: (input: AiSchemas['GenerateReportInput'], options?: RequestOptions) =>
      this.request<AiSchemas['ProgressReport']>('POST', '/v1/ai/reports/generate-monthly', {
        body: input,
        options,
      }),
    clinicianQueue: (options?: RequestOptions) =>
      this.request<{ items: AiSchemas['ProgressReport'][] }>(
        'GET',
        '/v1/ai/reports/clinician-queue',
        { options },
      ),
    approveRelease: (
      reportId: string,
      input: { decision: 'approved_released' | 'rejected'; final_narrative?: string | null },
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['ProgressReport']>(
        'POST',
        `/v1/ai/reports/${encodeURIComponent(reportId)}/approve-release`,
        { body: input, options },
      ),
    listMyReleased: (options?: RequestOptions) =>
      this.request<{ items: AiSchemas['ProgressReport'][] }>('GET', '/v1/ai/reports/my-released', {
        options,
      }),
  };

  readonly snapVerify = {
    presignUpload: (
      input: { content_type: 'image/jpeg' | 'image/png' | 'image/webp'; byte_size: number },
      options?: RequestOptions,
    ) =>
      this.request<{ object_key: string; upload_url: string }>(
        'POST',
        '/v1/ai/snap-verify/presign-upload',
        { body: input, options },
      ),
    analyzeMeal: (
      input: { object_key: string; caption?: string | null },
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['SnapVerifyResult']>('POST', '/v1/ai/snap-verify/analyze-meal', {
        body: input,
        options,
      }),
    parseText: (
      input: { text: string; language?: 'auto' | 'en' | 'sw' },
      options?: RequestOptions,
    ) =>
      this.request<AiSchemas['SnapVerifyResult']>('POST', '/v1/ai/snap-verify/parse-text', {
        body: input,
        options,
      }),
  };

  readonly privacy = {
    exportMyData: (options?: RequestOptions) =>
      this.request<CoreSchemas['PrivacyRequest']>('POST', '/v1/privacy/export-my-data', {
        options,
      }),
    requestAccountDeletion: (input?: { reason?: string }, options?: RequestOptions) =>
      this.request<CoreSchemas['PrivacyRequest']>('POST', '/v1/privacy/request-account-deletion', {
        body: input,
        options,
      }),
  };

  async request<TRes>(
    method: HttpMethod,
    path: string,
    config?: {
      query?: Record<string, string | number | boolean | null | undefined>;
      body?: unknown;
      options?: RequestOptions;
    },
  ): Promise<TRes> {
    const options = config?.options;
    const url = `${this.baseUrl}${path}${buildQueryString(config?.query)}`;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.defaultHeaders,
      ...options?.headers,
    };

    if (this.getAccessToken && !hasHeaderIgnoreCase(headers, 'Authorization')) {
      const token = await this.getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    if (MUTATION_METHODS.has(method)) {
      if (options?.idempotencyKey) {
        headers['Idempotency-Key'] = options.idempotencyKey;
      } else if (!hasHeaderIgnoreCase(headers, 'Idempotency-Key')) {
        headers['Idempotency-Key'] = this.generateIdempotencyKey();
      }
    }

    let serializedBody: string | undefined;
    if (config?.body !== undefined) {
      if (!hasHeaderIgnoreCase(headers, 'Content-Type')) {
        headers['Content-Type'] = 'application/json';
      }
      serializedBody = JSON.stringify(config.body);
    }

    const init: RequestInit = {
      method,
      headers,
      credentials: options?.credentials ?? this.credentials,
      signal: options?.signal,
    };

    if (serializedBody !== undefined) {
      init.body = serializedBody;
    }

    const response = await this.fetchImpl(url, init);
    return this.parseResponse<TRes>(response);
  }

  private async parseResponse<TRes>(response: Response): Promise<TRes> {
    const rawText = await response.text();
    let parsed: unknown = undefined;

    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText) as unknown;
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      if (isErrorEnvelope(parsed)) {
        throw new AfyattudeApiError(response.status, parsed);
      }

      const traceId =
        response.headers.get('x-trace-id') ?? response.headers.get('x-request-id') ?? '';
      const message =
        isRecord(parsed) && typeof parsed.message === 'string'
          ? parsed.message
          : response.statusText || `HTTP ${response.status}`;

      throw new AfyattudeApiError(response.status, {
        error: {
          code: fallbackErrorCodeForStatus(response.status),
          message,
          trace_id: traceId,
          details: parsed !== undefined ? { raw: parsed } : undefined,
        },
      });
    }

    if (response.status === 204 || rawText.length === 0) {
      return undefined as TRes;
    }

    return parsed as TRes;
  }
}

export function createApiClient(config: AfyattudeApiClientConfig): AfyattudeApiClient {
  return new AfyattudeApiClient(config);
}
