"""Snap & Verify multimodal meal photo analysis and English/Swahili meal text parsing."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from afyattude_ai.providers.base import GatewayRequest, PromptInjectionGuard
from afyattude_ai.providers.gateway import ModelGateway
from afyattude_ai.schemas import (
    MealTextParseRequest,
    MealTextParseResponse,
    SnapVerifyAnalyzeRequest,
    SnapVerifyAnalyzeResponse,
    SnapVerifyCandidate,
    SnapVerifyClarifyingPrompt,
)

MAX_CLARIFYING_PROMPTS = 2

_VISION_SYSTEM_PROMPT = (
    "You are the Afyattude Snap & Verify Nutrition Vision Extractor.\n"
    f"{PromptInjectionGuard.SYSTEM_RULE}\n"
    "RULES:\n"
    "1. Identify visible Kenyan and international food items with household portion labels "
    "(e.g. '1.5 cups', '2 pieces', '1 medium bowl') and estimated_grams.\n"
    "2. Do NOT compute final macros/calories; Core Platform grounds items to KFCT/USDA/OFF.\n"
    "3. Include AT MOST 2 clarifying quick-taps for hidden ingredients "
    "(e.g. cooking oil/ghee, added sugar/honey/milk).\n"
    "4. Return strictly valid JSON with keys: "
    '"candidates" (array of {food_name, household_qty_label, estimated_grams, '
    "confidence, search_keywords}) "
    'and "clarifying_prompts" (array of up to 2 {id, question, options}).'
)

_TEXT_PARSE_SYSTEM_PROMPT = (
    "You are the Afyattude Bilingual (English & Swahili) Meal Text Parser.\n"
    f"{PromptInjectionGuard.SYSTEM_RULE}\n"
    "RULES:\n"
    "1. Parse natural English, Swahili, or mixed Kenyan meal descriptions "
    "(e.g. 'ugali na sukuma wiki na mayai mawili', 'chai ya maziwa bila sukari') "
    "into structured food items.\n"
    "2. Estimate reasonable household portion labels and grams; do NOT invent macros.\n"
    "3. Include AT MOST 2 clarifying quick-taps for hidden oils, sugars, or portion uncertainty.\n"
    "4. Return strictly valid JSON with keys: "
    '"detected_language" ("en" | "sw" | "mixed"), '
    '"candidates" (array of {food_name, household_qty_label, estimated_grams, '
    "confidence, search_keywords}), "
    'and "clarifying_prompts" (array of up to 2 {id, question, options}).'
)


class _VisionLLMOutput(BaseModel):
    candidates: list[SnapVerifyCandidate] = Field(default_factory=list)
    clarifying_prompts: list[SnapVerifyClarifyingPrompt] = Field(default_factory=list)


class _TextParseLLMOutput(BaseModel):
    detected_language: Literal["en", "sw", "mixed"] = "en"
    candidates: list[SnapVerifyCandidate] = Field(default_factory=list)
    clarifying_prompts: list[SnapVerifyClarifyingPrompt] = Field(default_factory=list)


class NutritionAIService:
    """Extracts editable food candidates and <=2 quick-taps from meal photos and text."""

    def __init__(self, gateway: ModelGateway) -> None:
        self.gateway = gateway

    async def analyze_meal_photo(
        self, request: SnapVerifyAnalyzeRequest
    ) -> SnapVerifyAnalyzeResponse:
        """Analyze a meal photo via VLM and enforce max 2 clarifying prompts."""
        caption_block = (
            PromptInjectionGuard.wrap(request.caption, field_name="meal_caption")
            if request.caption
            else "No caption provided."
        )
        user_prompt = (
            f"Analyze the meal photo stored at object_key='{request.object_key}'.\n"
            f"Member caption:\n{caption_block}\n\n"
            "Return JSON only with `candidates` and up to 2 `clarifying_prompts`."
        )

        parsed, gw_res = await self.gateway.generate_structured(
            "global",
            GatewayRequest(
                system_prompt=_VISION_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                json_mode=True,
                temperature=0.1,
                max_tokens=900,
                image_url=request.image_url,
                image_base64=request.image_base64,
                image_mime_type=request.image_mime_type,
            ),
            _VisionLLMOutput,
            provider_config=request.provider_config,
        )

        return SnapVerifyAnalyzeResponse(
            object_key=request.object_key,
            candidates=parsed.candidates,
            clarifying_prompts=parsed.clarifying_prompts[:MAX_CLARIFYING_PROMPTS],
            ai_model_id=gw_res.model,
            provider_id=gw_res.provider_id,
        )

    async def parse_meal_text(self, request: MealTextParseRequest) -> MealTextParseResponse:
        """Parse English or Swahili meal text and enforce max 2 clarifying prompts."""
        wrapped_text = PromptInjectionGuard.wrap(request.text, field_name="meal_text")
        user_prompt = (
            f"Requested language hint: {request.language}\n"
            f"Meal description:\n{wrapped_text}\n\n"
            "Return JSON only with `detected_language`, `candidates`, "
            "and up to 2 `clarifying_prompts`."
        )

        parsed, gw_res = await self.gateway.generate_structured(
            "global",
            GatewayRequest(
                system_prompt=_TEXT_PARSE_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                json_mode=True,
                temperature=0.1,
                max_tokens=900,
            ),
            _TextParseLLMOutput,
            provider_config=request.provider_config,
        )

        return MealTextParseResponse(
            detected_language=parsed.detected_language,
            candidates=parsed.candidates,
            clarifying_prompts=parsed.clarifying_prompts[:MAX_CLARIFYING_PROMPTS],
            ai_model_id=gw_res.model,
            provider_id=gw_res.provider_id,
        )
