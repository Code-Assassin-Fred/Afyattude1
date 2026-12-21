"""Google Gemini provider adapter via httpx.AsyncClient."""

from __future__ import annotations

from typing import Any

from afyattude_ai.providers.base import (
    BaseLLMProvider,
    GatewayRequest,
    GatewayResponse,
    ProviderUnavailableError,
)


class GoogleGeminiAdapter(BaseLLMProvider):
    """Calls Gemini `generateContent` API (`/v1beta/models/{model}:generateContent`)."""

    provider_id = "google"

    async def generate(self, request: GatewayRequest) -> GatewayResponse:
        api_key = self._require_api_key()
        model = request.model or self.settings.default_model

        parts: list[dict[str, Any]] = [{"text": request.user_prompt}]
        if request.image_base64:
            parts.append(
                {
                    "inline_data": {
                        "mime_type": request.image_mime_type,
                        "data": request.image_base64,
                    }
                }
            )

        generation_config: dict[str, Any] = {
            "temperature": request.temperature,
            "maxOutputTokens": request.max_tokens,
        }
        if request.json_mode:
            generation_config["responseMimeType"] = "application/json"

        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": request.system_prompt}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": generation_config,
        }

        data = await self._post_json(
            f"/v1beta/models/{model}:generateContent",
            json_body=payload,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
        )

        candidates = data.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            raise ProviderUnavailableError(
                self.provider_id,
                "Google Gemini response missing 'candidates'.",
                status_code=502,
                secrets=self._secrets(),
            )

        content_obj = candidates[0].get("content") if isinstance(candidates[0], dict) else None
        cand_parts = content_obj.get("parts") if isinstance(content_obj, dict) else None
        if not isinstance(cand_parts, list) or not cand_parts:
            raise ProviderUnavailableError(
                self.provider_id,
                "Google Gemini response missing candidate content parts.",
                status_code=502,
                secrets=self._secrets(),
            )

        texts = [
            part.get("text", "")
            for part in cand_parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ]
        joined = "\n".join(t for t in texts if t).strip()
        if not joined:
            raise ProviderUnavailableError(
                self.provider_id,
                "Google Gemini response contained no text.",
                status_code=502,
                secrets=self._secrets(),
            )

        usage_meta = (
            data.get("usageMetadata") if isinstance(data.get("usageMetadata"), dict) else {}
        )
        usage: dict[str, int] = {}
        if isinstance(usage_meta.get("promptTokenCount"), int | float):
            usage["prompt_tokens"] = int(usage_meta["promptTokenCount"])
        if isinstance(usage_meta.get("candidatesTokenCount"), int | float):
            usage["completion_tokens"] = int(usage_meta["candidatesTokenCount"])
        if isinstance(usage_meta.get("totalTokenCount"), int | float):
            usage["total_tokens"] = int(usage_meta["totalTokenCount"])

        return GatewayResponse(
            provider_id="google",
            model=model,
            content=joined,
            usage=usage,
            raw_response=data,
        )
