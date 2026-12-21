"""Pydantic v2 request/response schemas aligned with contracts/openapi/ai.yaml."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

ProviderId = Literal["openai", "deepseek", "anthropic", "google"]
WorkloadScope = Literal["global", "client_triage", "admin_copilot", "reports"]


class ScopeProviderRoute(BaseModel):
    """Per-scope provider and optional model override."""

    provider_id: ProviderId
    model: str | None = None


class ProviderConfigInput(BaseModel):
    """Optional routing overrides passed by Core Platform or Admin configuration."""

    provider_id: ProviderId | None = None
    model: str | None = None
    global_provider: ProviderId | None = None
    global_model: str | None = None
    scope_routes: dict[WorkloadScope, ScopeProviderRoute] = Field(default_factory=dict)


class StructuredVitals(BaseModel):
    """Pre-computed or structured vitals forwarded by Core Platform."""

    fasting_glucose_mmol: float | None = None
    systolic_bp: int | None = None
    diastolic_bp: int | None = None
    temperature_c: float | None = None


class TriageDraftRequest(BaseModel):
    """Input to draft an educational first-level triage response for clinician review."""

    member_id: str | None = None
    symptoms_text: str = Field(min_length=3)
    structured_vitals: StructuredVitals = Field(default_factory=StructuredVitals)
    is_urgent_red_flag: bool = False
    red_flag_reasons: list[str] = Field(default_factory=list)
    preferred_glucose_unit: Literal["mmol_l", "mg_dl"] = "mmol_l"
    provider_config: ProviderConfigInput | None = None


class TriageDraftResponse(BaseModel):
    """AI triage draft always gated for clinician review."""

    ai_draft_assessment: str
    ai_draft_recommendations: str
    ai_draft_proposed_prescription: str | None = None
    ai_model_id: str
    provider_id: ProviderId
    clinician_status: Literal["pending_clinician_review"] = "pending_clinician_review"
    requires_clinician_review: Literal[True] = True


class EvidenceRef(BaseModel):
    """Reference linking a coaching claim back to a specific member log row."""

    log_id: str
    date: str
    metric: str
    value: str | float | int | None = None
    note: str | None = None


CoachingDraftType = Literal["weekly_feedback", "kenyan_meal_swap", "pre_visit_summary"]


class CoachingDraftRequest(BaseModel):
    """Input to generate an AI Coaching Copilot draft with evidence links."""

    member_id: str
    draft_type: CoachingDraftType
    member_goal_track: Literal["liberal", "moderate", "strict"] = "moderate"
    evidence_refs: list[EvidenceRef] = Field(default_factory=list)
    recent_meals: list[str] = Field(default_factory=list)
    clinician_context: str | None = None
    provider_config: ProviderConfigInput | None = None


class CoachingDraftResponse(BaseModel):
    """AI coaching draft held in pending_review until clinician approves/sends."""

    member_id: str
    draft_type: CoachingDraftType
    ai_draft_text: str
    evidence_refs: list[EvidenceRef]
    suggested_swaps: list[str] = Field(default_factory=list)
    status: Literal["pending_review"] = "pending_review"
    requires_clinician_review: Literal[True] = True
    ai_model_id: str
    provider_id: ProviderId


ReportPeriod = Literal["weekly", "monthly", "day_90", "month_6"]


class ReportNarrativeRequest(BaseModel):
    """Input to write a curated narrative strictly around locked deterministic metrics."""

    member_id: str
    report_period: ReportPeriod
    period_start: str
    period_end: str
    computed_metrics: dict[str, Any]
    provider_config: ProviderConfigInput | None = None


class ReportNarrativeResponse(BaseModel):
    """AI-authored report narrative paired with unmodified locked computed_metrics."""

    member_id: str
    report_period: ReportPeriod
    period_start: str
    period_end: str
    computed_metrics: dict[str, Any]
    ai_narrative_draft: str
    focus_areas: list[str] = Field(default_factory=list)
    review_status: Literal["pending_clinician_review"] = "pending_clinician_review"
    requires_clinician_review: Literal[True] = True
    ai_model_id: str
    provider_id: ProviderId


class SnapVerifyCandidate(BaseModel):
    """Editable food item candidate returned before Core Platform DB grounding."""

    food_id: str | None = None
    food_name: str = Field(min_length=1)
    household_qty_label: str | None = None
    estimated_grams: float = Field(gt=0)
    confidence: float = Field(ge=0.0, le=1.0)
    search_keywords: list[str] = Field(default_factory=list)


class SnapVerifyClarifyingPrompt(BaseModel):
    """Single quick-tap clarifying question (maximum 2 returned per response)."""

    id: str
    question: str
    options: list[str] = Field(min_length=1)


class SnapVerifyAnalyzeRequest(BaseModel):
    """Input for multimodal food photo analysis."""

    object_key: str = Field(min_length=1)
    image_url: str | None = None
    image_base64: str | None = None
    image_mime_type: Literal["image/jpeg", "image/png", "image/webp"] = "image/jpeg"
    caption: str | None = None
    provider_config: ProviderConfigInput | None = None


class SnapVerifyAnalyzeResponse(BaseModel):
    """Editable meal candidates + up to 2 clarifying quick-taps."""

    object_key: str
    candidates: list[SnapVerifyCandidate]
    clarifying_prompts: list[SnapVerifyClarifyingPrompt] = Field(default_factory=list, max_length=2)
    ai_model_id: str
    provider_id: ProviderId


class MealTextParseRequest(BaseModel):
    """Input to parse natural English or Swahili meal text."""

    text: str = Field(min_length=2)
    language: Literal["auto", "en", "sw"] = "auto"
    provider_config: ProviderConfigInput | None = None


class MealTextParseResponse(BaseModel):
    """Parsed meal candidates + up to 2 clarifying quick-taps."""

    detected_language: Literal["en", "sw", "mixed"]
    candidates: list[SnapVerifyCandidate]
    clarifying_prompts: list[SnapVerifyClarifyingPrompt] = Field(default_factory=list, max_length=2)
    ai_model_id: str
    provider_id: ProviderId


class ProviderHealthRequest(BaseModel):
    """Request to verify provider configuration and optional remote reachability."""

    provider_id: ProviderId | None = None
    scope: WorkloadScope = "global"
    model: str | None = None
    probe_remote: bool = False
    provider_config: ProviderConfigInput | None = None


class ProviderHealthResponse(BaseModel):
    """Provider readiness report without exposing secret keys."""

    status: Literal["healthy", "degraded", "unavailable"]
    provider_id: ProviderId
    scope: WorkloadScope
    model: str
    configured: bool
    latency_ms: float | None = None
    detail: str
