"""Curated Progress Report narrative writer locked around deterministic computed_metrics."""

from __future__ import annotations

import copy
import json
import re
from typing import Any

from pydantic import BaseModel, Field

from afyattude_ai.providers.base import GatewayRequest
from afyattude_ai.providers.gateway import ModelGateway
from afyattude_ai.schemas import ReportNarrativeRequest, ReportNarrativeResponse

_REPORT_SYSTEM_PROMPT = (
    "You are the Afyattude Curated Progress Report Writer.\n"
    "STRICT NUMERIC INTEGRITY RULES:\n"
    "1. You are given a locked `computed_metrics` JSON object computed deterministically.\n"
    "2. Write a supportive narrative and 2-4 focus areas strictly around those exact numbers.\n"
    "3. NEVER recalculate, round away into different meanings, alter, or invent metrics.\n"
    "4. Return strictly valid JSON with keys: "
    '"ai_narrative_draft" (string), '
    '"focus_areas" (array of strings).'
)


class MetricIntegrityError(ValueError):
    """Raised when LLM output attempts to alter or contradict locked computed_metrics."""


class _ReportLLMOutput(BaseModel):
    ai_narrative_draft: str = Field(min_length=1)
    focus_areas: list[str] = Field(default_factory=list)
    computed_metrics: dict[str, Any] | None = None


def _flatten_numeric_metrics(metrics: dict[str, Any], prefix: str = "") -> dict[str, float]:
    flat: dict[str, float] = {}
    for key, value in metrics.items():
        full_key = f"{prefix}.{key}" if prefix else key
        if isinstance(value, bool):
            continue
        if isinstance(value, int | float):
            flat[full_key] = float(value)
        elif isinstance(value, dict):
            flat.update(_flatten_numeric_metrics(value, full_key))
    return flat


def validate_metrics_integrity(
    narrative: str,
    locked_metrics: dict[str, Any],
    echoed_metrics: dict[str, Any] | None = None,
) -> None:
    """Verify the LLM did not alter echoed computed_metrics or contradict labeled metric values."""
    if echoed_metrics is not None and echoed_metrics != locked_metrics:
        raise MetricIntegrityError("Model attempted to modify locked computed_metrics values.")

    flat_metrics = _flatten_numeric_metrics(locked_metrics)
    for full_key, expected_val in flat_metrics.items():
        leaf_key = full_key.split(".")[-1]
        human_label = leaf_key.replace("_", r"[\s_]+")
        # Match explicit metric citations such as "bmi: 24.5" or "homa_ir = 2.8"
        pattern = re.compile(
            rf"\b(?:{re.escape(leaf_key)}|{human_label})\s*"
            rf"(?::|=|\bis\b|\bof\b)\s*(-?\d+(?:\.\d+)?)",
            re.IGNORECASE,
        )
        for match in pattern.finditer(narrative):
            cited = float(match.group(1))
            if abs(cited - expected_val) > 1e-3:
                raise MetricIntegrityError(
                    f"Narrative cited {leaf_key}={cited}, conflicting with "
                    f"locked value {expected_val}."
                )


class ReportService:
    """Writes supportive report narratives strictly anchored to locked computed_metrics."""

    def __init__(self, gateway: ModelGateway) -> None:
        self.gateway = gateway

    async def draft_narrative(self, request: ReportNarrativeRequest) -> ReportNarrativeResponse:
        """Generate narrative + focus areas held in pending_clinician_review."""
        locked_metrics = copy.deepcopy(request.computed_metrics)

        user_prompt = (
            f"Write a {request.report_period} progress report narrative for member "
            f"{request.member_id} covering {request.period_start} to {request.period_end}.\n"
            f"Locked computed_metrics JSON (source of truth, do not alter):\n"
            f"{json.dumps(locked_metrics, indent=2, sort_keys=True)}\n\n"
            "Return JSON only with keys `ai_narrative_draft` and `focus_areas`."
        )

        parsed, gw_res = await self.gateway.generate_structured(
            "reports",
            GatewayRequest(
                system_prompt=_REPORT_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                json_mode=True,
                temperature=0.2,
                max_tokens=1100,
            ),
            _ReportLLMOutput,
            provider_config=request.provider_config,
        )

        narrative = parsed.ai_narrative_draft.strip()
        validate_metrics_integrity(
            narrative,
            locked_metrics,
            echoed_metrics=parsed.computed_metrics,
        )

        return ReportNarrativeResponse(
            member_id=request.member_id,
            report_period=request.report_period,
            period_start=request.period_start,
            period_end=request.period_end,
            computed_metrics=locked_metrics,
            ai_narrative_draft=narrative,
            focus_areas=[item.strip() for item in parsed.focus_areas if item.strip()],
            review_status="pending_clinician_review",
            requires_clinician_review=True,
            ai_model_id=gw_res.model,
            provider_id=gw_res.provider_id,
        )
