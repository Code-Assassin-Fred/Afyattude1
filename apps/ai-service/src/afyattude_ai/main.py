"""FastAPI entrypoint for the Afyattude AI Service."""

from __future__ import annotations

import secrets
import uuid
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from afyattude_ai.config import Settings, redact_secrets
from afyattude_ai.providers.base import ProviderUnavailableError
from afyattude_ai.providers.gateway import GatewayOutputValidationError, ModelGateway
from afyattude_ai.schemas import (
    CoachingDraftRequest,
    CoachingDraftResponse,
    MealTextParseRequest,
    MealTextParseResponse,
    ProviderHealthRequest,
    ProviderHealthResponse,
    ReportNarrativeRequest,
    ReportNarrativeResponse,
    SnapVerifyAnalyzeRequest,
    SnapVerifyAnalyzeResponse,
    TriageDraftRequest,
    TriageDraftResponse,
)
from afyattude_ai.services.coaching_service import CoachingService
from afyattude_ai.services.nutrition_ai_service import NutritionAIService
from afyattude_ai.services.report_service import MetricIntegrityError, ReportService
from afyattude_ai.services.triage_service import TriageService


def _error_response(
    status_code: int,
    code: str,
    message: str,
    trace_id: str,
    secrets_to_redact: list[str],
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": redact_secrets(message, secrets_to_redact),
                "trace_id": trace_id,
            }
        },
    )


def create_app(
    settings: Settings | None = None,
    gateway: ModelGateway | None = None,
) -> FastAPI:
    """Create and configure the Afyattude AI FastAPI application."""
    resolved_settings = settings or Settings.from_env()
    resolved_gateway = gateway or ModelGateway(resolved_settings)

    triage_service = TriageService(resolved_gateway)
    coaching_service = CoachingService(resolved_gateway)
    report_service = ReportService(resolved_gateway)
    nutrition_service = NutritionAIService(resolved_gateway)

    app = FastAPI(
        title="Afyattude AI Service",
        version="0.1.0",
        description="Internal human-gated clinical AI drafting and Snap & Verify service.",
    )
    app.state.settings = resolved_settings
    app.state.gateway = resolved_gateway

    @app.middleware("http")
    async def internal_auth_middleware(request: Request, call_next: Any) -> Any:
        trace_id = request.headers.get("X-Request-Id") or f"req_{uuid.uuid4().hex[:12]}"
        request.state.trace_id = trace_id

        if request.url.path.startswith("/internal/"):
            expected_secret = resolved_settings.internal_service_secret
            provided_secret = request.headers.get("X-Internal-Secret", "")
            if not expected_secret:
                return _error_response(
                    503,
                    "policy_denied",
                    "Internal service authentication secret is not configured.",
                    trace_id,
                    resolved_settings.configured_secrets(),
                )
            if not provided_secret or not secrets.compare_digest(
                provided_secret.encode("utf-8"),
                expected_secret.encode("utf-8"),
            ):
                return _error_response(
                    401,
                    "policy_denied",
                    "Missing or invalid X-Internal-Secret header.",
                    trace_id,
                    resolved_settings.configured_secrets(),
                )

        return await call_next(request)

    @app.exception_handler(ProviderUnavailableError)
    async def handle_provider_unavailable(
        request: Request, exc: ProviderUnavailableError
    ) -> JSONResponse:
        trace_id = getattr(request.state, "trace_id", f"req_{uuid.uuid4().hex[:12]}")
        status = exc.status_code if exc.status_code in {429, 502, 503, 504} else 503
        return _error_response(
            status,
            "provider_unavailable",
            exc.safe_message,
            trace_id,
            resolved_settings.configured_secrets(),
        )

    @app.exception_handler(GatewayOutputValidationError)
    async def handle_gateway_validation(
        request: Request, exc: GatewayOutputValidationError
    ) -> JSONResponse:
        trace_id = getattr(request.state, "trace_id", f"req_{uuid.uuid4().hex[:12]}")
        return _error_response(
            502,
            "validation_failed",
            str(exc),
            trace_id,
            resolved_settings.configured_secrets(),
        )

    @app.exception_handler(MetricIntegrityError)
    async def handle_metric_integrity(request: Request, exc: MetricIntegrityError) -> JSONResponse:
        trace_id = getattr(request.state, "trace_id", f"req_{uuid.uuid4().hex[:12]}")
        return _error_response(
            422,
            "validation_failed",
            str(exc),
            trace_id,
            resolved_settings.configured_secrets(),
        )

    @app.get("/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "afyattude-ai-service",
            "version": "0.1.0",
            "global_provider": resolved_settings.global_provider,
        }

    @app.post("/internal/v1/providers/health", response_model=ProviderHealthResponse)
    async def providers_health(payload: ProviderHealthRequest) -> ProviderHealthResponse:
        return await resolved_gateway.check_health(
            scope=payload.scope,
            provider_id=payload.provider_id,
            model=payload.model,
            probe_remote=payload.probe_remote,
            provider_config=payload.provider_config,
        )

    @app.post("/internal/v1/triage/draft", response_model=TriageDraftResponse)
    async def triage_draft(payload: TriageDraftRequest) -> TriageDraftResponse:
        return await triage_service.draft_triage(payload)

    @app.post("/internal/v1/coaching/draft", response_model=CoachingDraftResponse)
    async def coaching_draft(payload: CoachingDraftRequest) -> CoachingDraftResponse:
        return await coaching_service.generate_draft(payload)

    @app.post("/internal/v1/reports/narrative", response_model=ReportNarrativeResponse)
    async def reports_narrative(payload: ReportNarrativeRequest) -> ReportNarrativeResponse:
        return await report_service.draft_narrative(payload)

    @app.post("/internal/v1/vision/analyze-meal", response_model=SnapVerifyAnalyzeResponse)
    async def vision_analyze_meal(
        payload: SnapVerifyAnalyzeRequest,
    ) -> SnapVerifyAnalyzeResponse:
        return await nutrition_service.analyze_meal_photo(payload)

    @app.post("/internal/v1/nutrition/parse-text", response_model=MealTextParseResponse)
    async def nutrition_parse_text(payload: MealTextParseRequest) -> MealTextParseResponse:
        return await nutrition_service.parse_meal_text(payload)

    return app


app = create_app()
