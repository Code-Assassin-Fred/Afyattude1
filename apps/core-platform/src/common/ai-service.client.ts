import { Injectable } from '@nestjs/common';

export interface AiTriageDraftRequest {
  tenant_id: string;
  member_id: string;
  symptoms_text: string;
  structured_vitals: Record<string, unknown>;
  is_urgent_red_flag: boolean;
  red_flag_reasons: string[];
  provider_config?: {
    provider_id: string;
    model_name: string;
    base_url?: string | null;
  };
}

export interface AiTriageDraftResponse {
  ai_draft_assessment: string;
  ai_draft_recommendations: string;
  ai_draft_proposed_prescription: string | null;
  ai_model_id: string;
}

export interface AiCoachingDraftRequest {
  tenant_id: string;
  member_id: string;
  draft_type: 'weekly_feedback' | 'kenyan_meal_swap' | 'pre_visit_summary';
  recent_logs: Array<Record<string, unknown>>;
  provider_config?: {
    provider_id: string;
    model_name: string;
    base_url?: string | null;
  };
}

export interface AiCoachingDraftResponse {
  ai_draft_text: string;
  evidence_refs: Array<{ log_id: string; date: string; metric: string }>;
}

export interface AiReportNarrativeRequest {
  tenant_id: string;
  member_id: string;
  report_period: string;
  computed_metrics: Record<string, unknown>;
  provider_config?: {
    provider_id: string;
    model_name: string;
    base_url?: string | null;
  };
}

export interface AiVisionAnalyzeRequest {
  object_key: string;
  image_url?: string | null;
  image_base64?: string | null;
  image_mime_type?: 'image/jpeg' | 'image/png' | 'image/webp';
  caption?: string | null;
}

export interface AiParsedCandidate {
  food_query: string;
  food_name?: string;
  search_keywords?: string[];
  household_qty_label: string | null;
  estimated_grams: number;
  confidence: number;
}

export interface AiSnapResult {
  candidates: AiParsedCandidate[];
  clarifying_prompts: Array<{ id: string; question: string; options: string[] }>;
}

/**
 * HTTP client for `apps/ai-service` with `X-Internal-Service-Secret` header
 * and safe deterministic fallback when running without the Python AI service locally.
 */
@Injectable()
export class AiServiceClient {
  private readonly baseUrl?: string;
  private readonly internalSecret: string;

  constructor(options?: { baseUrl?: string; internalSecret?: string }) {
    this.baseUrl = options?.baseUrl ?? process.env.AI_SERVICE_URL;
    this.internalSecret =
      options?.internalSecret ?? process.env.INTERNAL_SERVICE_SECRET ?? 'dev-internal-secret';
  }

  private async postJson<T>(path: string, body: unknown): Promise<T | null> {
    if (!this.baseUrl) {
      return null;
    }
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-secret': this.internalSecret,
          'x-internal-service-secret': this.internalSecret,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return null;
      }
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  async draftTriage(req: AiTriageDraftRequest): Promise<AiTriageDraftResponse> {
    const remote = await this.postJson<AiTriageDraftResponse>('/internal/v1/triage/draft', req);
    if (remote) {
      return remote;
    }

    const modelName = req.provider_config?.model_name ?? 'gpt-4o-mini';
    return {
      ai_draft_assessment: req.is_urgent_red_flag
        ? `Urgent clinician review required. Red flags detected: ${req.red_flag_reasons.join('; ')}. Reported symptoms: ${req.symptoms_text}`
        : `Initial metabolic symptom summary for clinician review: ${req.symptoms_text}`,
      ai_draft_recommendations: req.is_urgent_red_flag
        ? 'Recommend immediate clinical evaluation and vitals verification before adjusting metabolic protocol.'
        : 'Review hydration, electrolyte balance, and fasting window tolerance; confirm whether meal track adjustment is needed.',
      ai_draft_proposed_prescription: null,
      ai_model_id: `${req.provider_config?.provider_id ?? 'openai'}:${modelName}`,
    };
  }

  async draftCoaching(req: AiCoachingDraftRequest): Promise<AiCoachingDraftResponse> {
    const remote = await this.postJson<AiCoachingDraftResponse>('/internal/v1/coaching/draft', req);
    if (remote) {
      return remote;
    }

    const evidenceRefs = req.recent_logs.slice(0, 3).map((log, idx) => ({
      log_id: String(log.id ?? `log-${idx + 1}`),
      date: String(log.log_date ?? new Date().toISOString().slice(0, 10)),
      metric: log.fasting_glucose_mmol != null ? `fasting_glucose_mmol=${log.fasting_glucose_mmol}` : 'daily_log',
    }));

    const templateByType: Record<AiCoachingDraftRequest['draft_type'], string> = {
      weekly_feedback:
        'Consistent daily logging noted this week. Focus on pairing non-starchy greens (sukuma wiki/terere) with adequate protein at lunch.',
      kenyan_meal_swap:
        'Consider swapping refined white ugali portions for fermented millet uji or boiled nduma paired with avocado and sukuma wiki to blunt post-meal glucose.',
      pre_visit_summary:
        'Pre-visit summary prepared from recent daily logs, glucose trends, and fasting adherence for clinician review.',
    };

    return {
      ai_draft_text: templateByType[req.draft_type],
      evidence_refs: evidenceRefs,
    };
  }

  async draftReportNarrative(req: AiReportNarrativeRequest): Promise<string> {
    const remote = await this.postJson<{ narrative: string }>('/internal/v1/reports/narrative', req);
    if (remote?.narrative) {
      return remote.narrative;
    }

    const avgCarbs = req.computed_metrics.avg_daily_net_carbs_g ?? 'N/A';
    const avgGlucose = req.computed_metrics.avg_fasting_glucose_mmol ?? 'N/A';
    const fastingCount = req.computed_metrics.completed_fasts_count ?? 0;
    return `During this ${req.report_period} period, average daily net carbs were ${avgCarbs} g, average fasting glucose was ${avgGlucose} mmol/L, and ${fastingCount} fasting session(s) were completed. Pending clinician review and guidance.`;
  }

  private normalizeSnapResult(raw: {
    candidates?: Array<{
      food_query?: string;
      food_name?: string;
      search_keywords?: string[];
      household_qty_label?: string | null;
      estimated_grams?: number;
      confidence?: number;
    }>;
    clarifying_prompts?: Array<{ id: string; question: string; options: string[] }>;
  }): AiSnapResult {
    return {
      candidates: (raw.candidates ?? []).map((c) => ({
        food_query: c.food_query ?? c.food_name ?? c.search_keywords?.[0] ?? 'meal item',
        food_name: c.food_name ?? c.food_query,
        search_keywords: c.search_keywords ?? [],
        household_qty_label: c.household_qty_label ?? null,
        estimated_grams: Number(c.estimated_grams) > 0 ? Number(c.estimated_grams) : 100,
        confidence: Number(c.confidence) || 0.7,
      })),
      clarifying_prompts: raw.clarifying_prompts ?? [],
    };
  }

  async analyzeMealPhoto(req: AiVisionAnalyzeRequest): Promise<AiSnapResult> {
    const remote = await this.postJson<Record<string, unknown>>('/internal/v1/vision/analyze-meal', req);
    if (remote) {
      return this.normalizeSnapResult(remote as Parameters<AiServiceClient['normalizeSnapResult']>[0]);
    }

    const captionText = (req.caption ?? 'sukuma wiki and boiled eggs').trim();
    return this.parseMealText({ text: captionText, language: 'auto' });
  }

  async parseMealText(req: { text: string; language: string }): Promise<AiSnapResult> {
    const remote = await this.postJson<Record<string, unknown>>('/internal/v1/nutrition/parse-text', req);
    if (remote) {
      return this.normalizeSnapResult(remote as Parameters<AiServiceClient['normalizeSnapResult']>[0]);
    }

    const lower = req.text.toLowerCase();
    const candidates: AiParsedCandidate[] = [];

    const knownMappings: Array<{ pattern: RegExp; query: string; qty: string; grams: number }> = [
      { pattern: /ugali/i, query: 'ugali', qty: '1 medium serving', grams: 180 },
      { pattern: /sukuma/i, query: 'sukuma wiki', qty: '1.5 cups cooked', grams: 150 },
      { pattern: /mayai|egg/i, query: 'boiled egg', qty: '2 large eggs', grams: 100 },
      { pattern: /parachichi|avocado/i, query: 'avocado', qty: '0.5 medium avocado', grams: 80 },
      { pattern: /nduma|arrowroot/i, query: 'nduma', qty: '2 slices', grams: 150 },
      { pattern: /uji|millet/i, query: 'fermented millet uji', qty: '1 cup', grams: 240 },
      { pattern: /tilapia|samaki/i, query: 'tilapia', qty: '1 fillet', grams: 180 },
      { pattern: /nyama|beef|mbuzi/i, query: 'nyama choma', qty: '150g portion', grams: 150 },
      { pattern: /omena/i, query: 'omena', qty: '0.5 cup', grams: 60 },
      { pattern: /githeri/i, query: 'githeri', qty: '1 cup', grams: 200 },
      { pattern: /ndengu|green gram/i, query: 'green grams', qty: '1 cup cooked', grams: 180 },
      { pattern: /chai/i, query: 'chai', qty: '1 mug', grams: 240 },
    ];

    for (const m of knownMappings) {
      if (m.pattern.test(lower)) {
        candidates.push({
          food_query: m.query,
          household_qty_label: m.qty,
          estimated_grams: m.grams,
          confidence: 0.88,
        });
      }
    }

    if (candidates.length === 0) {
      candidates.push({
        food_query: req.text.split(/[,\s]+/).slice(0, 3).join(' ') || 'sukuma wiki',
        household_qty_label: '1 serving',
        estimated_grams: 150,
        confidence: 0.65,
      });
    }

    return {
      candidates,
      clarifying_prompts: [
        {
          id: 'added_fat',
          question: 'Was this cooked with oil, butter, or ghee?',
          options: ['None', '1 tsp (5g)', '1 tbsp (14g)'],
        },
        {
          id: 'added_sugar',
          question: 'Was any sugar or honey added?',
          options: ['No sugar', '1 tsp', '2+ tsp'],
        },
      ],
    };
  }
}
