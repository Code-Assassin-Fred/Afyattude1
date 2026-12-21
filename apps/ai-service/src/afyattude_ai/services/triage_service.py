"""AI Triage drafting service (strictly clinician-gated, zero clinical arithmetic)."""

from __future__ import annotations

import json

from pydantic import BaseModel, Field

from afyattude_ai.providers.base import GatewayRequest, PromptInjectionGuard
from afyattude_ai.providers.gateway import ModelGateway
from afyattude_ai.schemas import TriageDraftRequest, TriageDraftResponse

_TRIAGE_SYSTEM_PROMPT = (
    "You are the Afyattude Clinical Triage Assistant drafting an educational first-level "
    "assessment for a licensed clinician to review. "
    f"{PromptInjectionGuard.SYSTEM_RULE}\n"
    "CLINICAL SAFETY RULES:\n"
    "1. Your output is a DRAFT for clinician review ONLY and is NEVER sent directly to members.\n"
    "2. Do NOT compute BMI, WHtR, HOMA-IR, or convert units between mmol/L and mg/dL. "
    "Reference only the pre-structured vitals provided.\n"
    "3. Keep proposed medication/prescription notes conservative "
    "and marked for clinician sign-off.\n"
    "4. Return strictly valid JSON with keys: "
    '"ai_draft_assessment" (string), '
    '"ai_draft_recommendations" (string), '
    '"ai_draft_proposed_prescription" (string or null).'
)


class _TriageLLMOutput(BaseModel):
    ai_draft_assessment: str = Field(min_length=1)
    ai_draft_recommendations: str = Field(min_length=1)
    ai_draft_proposed_prescription: str | None = None


class TriageService:
    """Drafts educational triage assessments held in pending_clinician_review."""

    def __init__(self, gateway: ModelGateway) -> None:
        self.gateway = gateway

    async def draft_triage(self, request: TriageDraftRequest) -> TriageDraftResponse:
        """Generate an AI triage draft. Always sets requires_clinician_review=True."""
        wrapped_symptoms = PromptInjectionGuard.wrap(
            request.symptoms_text,
            field_name="symptoms_text",
        )
        vitals_json = json.dumps(request.structured_vitals.model_dump(), sort_keys=True)
        red_flags_json = json.dumps(request.red_flag_reasons)

        user_prompt = (
            "Draft a clinician-review triage note for the following member submission.\n"
            f"Deterministic urgent red-flag status: {request.is_urgent_red_flag}\n"
            f"Deterministic red-flag reasons: {red_flags_json}\n"
            f"Pre-structured vitals (do not recalculate): {vitals_json}\n"
            f"Member preferred glucose unit: {request.preferred_glucose_unit}\n"
            f"Member-reported symptoms:\n{wrapped_symptoms}\n\n"
            "Return JSON only."
        )

        parsed, gw_res = await self.gateway.generate_structured(
            "client_triage",
            GatewayRequest(
                system_prompt=_TRIAGE_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                json_mode=True,
                temperature=0.1,
                max_tokens=900,
            ),
            _TriageLLMOutput,
            provider_config=request.provider_config,
        )

        return TriageDraftResponse(
            ai_draft_assessment=parsed.ai_draft_assessment.strip(),
            ai_draft_recommendations=parsed.ai_draft_recommendations.strip(),
            ai_draft_proposed_prescription=(
                parsed.ai_draft_proposed_prescription.strip()
                if parsed.ai_draft_proposed_prescription
                else None
            ),
            ai_model_id=gw_res.model,
            provider_id=gw_res.provider_id,
            clinician_status="pending_clinician_review",
            requires_clinician_review=True,
        )
