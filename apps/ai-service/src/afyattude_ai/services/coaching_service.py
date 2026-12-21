"""AI Coaching Copilot service for clinician-gated drafts and Kenyan meal swaps."""

from __future__ import annotations

import json

from pydantic import BaseModel, Field

from afyattude_ai.providers.base import GatewayRequest, PromptInjectionGuard
from afyattude_ai.providers.gateway import ModelGateway
from afyattude_ai.schemas import CoachingDraftRequest, CoachingDraftResponse, EvidenceRef

_COACHING_SYSTEM_PROMPT = (
    "You are the Afyattude AI Coaching Copilot assisting clinicians with warm, culturally grounded "
    "metabolic wellness drafts grounded in the Insulin IQ framework.\n"
    f"{PromptInjectionGuard.SYSTEM_RULE}\n"
    "RULES:\n"
    "1. Cite only log IDs present in the supplied evidence_refs; never invent IDs or metrics.\n"
    "2. For Kenyan meal swaps, suggest practical whole-food swaps such as replacing white ugali "
    "or white rice with nduma (arrowroot), fermented millet, cauliflower rice, sukuma wiki, "
    "or omena/eggs.\n"
    "3. Output strictly valid JSON with keys: "
    '"ai_draft_text" (string), '
    '"cited_log_ids" (array of strings), '
    '"suggested_swaps" (array of strings).'
)


class _CoachingLLMOutput(BaseModel):
    ai_draft_text: str = Field(min_length=1)
    cited_log_ids: list[str] = Field(default_factory=list)
    suggested_swaps: list[str] = Field(default_factory=list)


class CoachingService:
    """Drafts weekly feedback, Kenyan meal swaps, and pre-visit summaries for clinician review."""

    def __init__(self, gateway: ModelGateway) -> None:
        self.gateway = gateway

    async def generate_draft(self, request: CoachingDraftRequest) -> CoachingDraftResponse:
        """Generate a coaching draft held in pending_review with grounded evidence_refs."""
        wrapped_meals = PromptInjectionGuard.wrap(
            json.dumps(request.recent_meals),
            field_name="recent_meals",
        )
        wrapped_context = (
            PromptInjectionGuard.wrap(request.clinician_context, field_name="clinician_context")
            if request.clinician_context
            else "None provided"
        )
        evidence_payload = [ref.model_dump() for ref in request.evidence_refs]

        user_prompt = (
            f"Draft type: {request.draft_type}\n"
            f"Member ID: {request.member_id}\n"
            f"Selected meal track: {request.member_goal_track}\n"
            f"Grounded evidence references (cite log_id values accurately):\n"
            f"{json.dumps(evidence_payload, indent=2)}\n"
            f"Recent logged meals (untrusted user labels):\n{wrapped_meals}\n"
            f"Additional context:\n{wrapped_context}\n\n"
            "Return JSON only."
        )

        parsed, gw_res = await self.gateway.generate_structured(
            "admin_copilot",
            GatewayRequest(
                system_prompt=_COACHING_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                json_mode=True,
                temperature=0.25,
                max_tokens=1000,
            ),
            _CoachingLLMOutput,
            provider_config=request.provider_config,
        )

        # Keep only verified evidence_refs supplied in the request (never trust fabricated IDs)
        refs_by_id: dict[str, EvidenceRef] = {ref.log_id: ref for ref in request.evidence_refs}
        if parsed.cited_log_ids:
            grounded_refs = [
                refs_by_id[log_id]
                for log_id in dict.fromkeys(parsed.cited_log_ids)
                if log_id in refs_by_id
            ]
            if not grounded_refs and request.evidence_refs:
                grounded_refs = list(request.evidence_refs)
        else:
            grounded_refs = list(request.evidence_refs)

        return CoachingDraftResponse(
            member_id=request.member_id,
            draft_type=request.draft_type,
            ai_draft_text=parsed.ai_draft_text.strip(),
            evidence_refs=grounded_refs,
            suggested_swaps=[s.strip() for s in parsed.suggested_swaps if s.strip()],
            status="pending_review",
            requires_clinician_review=True,
            ai_model_id=gw_res.model,
            provider_id=gw_res.provider_id,
        )
