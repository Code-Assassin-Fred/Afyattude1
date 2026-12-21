"""DeepSeek provider adapter via httpx.AsyncClient."""

from __future__ import annotations

from typing import Any

from afyattude_ai.providers.base import (
    BaseLLMProvider,
    GatewayRequest,
    GatewayResponse,
    ProviderUnavailableError,
)


class DeepSeekAdapter(BaseLLMProvider):
    """Calls DeepSeek Chat Completions API (`/v1/chat/completions`)."""

    provider_id = "deepseek"

    async def generate(self, request: GatewayRequest) -> GatewayResponse:
        api_key = self._require_api_key()
        model = request.model or self.settings.default_model

        payload: dict[str, Any] = {
            "model": model,
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": request.user_prompt},
            ],
        }
        if request.json_mode:
            payload["response_format"] = {"type": "json_object"}

        data = await self._post_json(
            "/v1/chat/completions",
            json_body=payload,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
        )

        choices = data.get("choices")
        if not isinstance(choices, list) or not choices:
            raise ProviderUnavailableError(
                self.provider_id,
                "DeepSeek response missing 'choices'.",
                status_code=502,
                secrets=self._secrets(),
            )

        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        content = message.get("content") if isinstance(message, dict) else None
        if not isinstance(content, str) or not content.strip():
            raise ProviderUnavailableError(
                self.provider_id,
                "DeepSeek response missing assistant message content.",
                status_code=502,
                secrets=self._secrets(),
            )

        usage_raw = data.get("usage") if isinstance(data.get("usage"), dict) else {}
        usage = {
            k: int(v)
            for k, v in usage_raw.items()
            if isinstance(v, int | float)
            and k in {"prompt_tokens", "completion_tokens", "total_tokens"}
        }

        return GatewayResponse(
            provider_id="deepseek",
            model=str(data.get("model") or model),
            content=content,
            usage=usage,
            raw_response=data,
        )
