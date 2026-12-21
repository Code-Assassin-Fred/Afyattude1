"""Anthropic Messages API provider adapter via httpx.AsyncClient."""

from __future__ import annotations

from typing import Any

from afyattude_ai.providers.base import (
    BaseLLMProvider,
    GatewayRequest,
    GatewayResponse,
    ProviderUnavailableError,
)


class AnthropicAdapter(BaseLLMProvider):
    """Calls Anthropic `/v1/messages` API with `x-api-key` and `anthropic-version`."""

    provider_id = "anthropic"

    async def generate(self, request: GatewayRequest) -> GatewayResponse:
        api_key = self._require_api_key()
        model = request.model or self.settings.default_model
        anthropic_version = self.settings.api_version or "2023-06-01"

        content_blocks: list[dict[str, Any]] = []
        if request.image_base64:
            content_blocks.append(
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": request.image_mime_type,
                        "data": request.image_base64,
                    },
                }
            )
        content_blocks.append({"type": "text", "text": request.user_prompt})

        payload: dict[str, Any] = {
            "model": model,
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
            "system": request.system_prompt,
            "messages": [{"role": "user", "content": content_blocks}],
        }

        data = await self._post_json(
            "/v1/messages",
            json_body=payload,
            headers={
                "x-api-key": api_key,
                "anthropic-version": anthropic_version,
                "Content-Type": "application/json",
            },
        )

        blocks = data.get("content")
        if not isinstance(blocks, list) or not blocks:
            raise ProviderUnavailableError(
                self.provider_id,
                "Anthropic response missing 'content' blocks.",
                status_code=502,
                secrets=self._secrets(),
            )

        text_parts = [
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        joined = "\n".join(part for part in text_parts if part).strip()
        if not joined:
            raise ProviderUnavailableError(
                self.provider_id,
                "Anthropic response contained no text blocks.",
                status_code=502,
                secrets=self._secrets(),
            )

        usage_raw = data.get("usage") if isinstance(data.get("usage"), dict) else {}
        usage: dict[str, int] = {}
        if isinstance(usage_raw.get("input_tokens"), int | float):
            usage["prompt_tokens"] = int(usage_raw["input_tokens"])
        if isinstance(usage_raw.get("output_tokens"), int | float):
            usage["completion_tokens"] = int(usage_raw["output_tokens"])
        if "prompt_tokens" in usage and "completion_tokens" in usage:
            usage["total_tokens"] = usage["prompt_tokens"] + usage["completion_tokens"]

        return GatewayResponse(
            provider_id="anthropic",
            model=str(data.get("model") or model),
            content=joined,
            usage=usage,
            raw_response=data,
        )
