"""OpenAI provider adapter via httpx.AsyncClient."""

from __future__ import annotations

from typing import Any

from afyattude_ai.providers.base import (
    BaseLLMProvider,
    GatewayRequest,
    GatewayResponse,
    ProviderUnavailableError,
)


class OpenAIAdapter(BaseLLMProvider):
    """Calls OpenAI Chat Completions API (`/chat/completions`)."""

    provider_id = "openai"

    async def generate(self, request: GatewayRequest) -> GatewayResponse:
        api_key = self._require_api_key()
        model = request.model or self.settings.default_model

        user_content: str | list[dict[str, Any]]
        if request.image_url or request.image_base64:
            parts: list[dict[str, Any]] = [{"type": "text", "text": request.user_prompt}]
            if request.image_url:
                parts.append({"type": "image_url", "image_url": {"url": request.image_url}})
            elif request.image_base64:
                data_uri = f"data:{request.image_mime_type};base64,{request.image_base64}"
                parts.append({"type": "image_url", "image_url": {"url": data_uri}})
            user_content = parts
        else:
            user_content = request.user_prompt

        payload: dict[str, Any] = {
            "model": model,
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": user_content},
            ],
        }
        if request.json_mode:
            payload["response_format"] = {"type": "json_object"}

        data = await self._post_json(
            "/chat/completions",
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
                "OpenAI response missing 'choices'.",
                status_code=502,
                secrets=self._secrets(),
            )

        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        content = message.get("content") if isinstance(message, dict) else None
        if not isinstance(content, str) or not content.strip():
            raise ProviderUnavailableError(
                self.provider_id,
                "OpenAI response missing assistant message content.",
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
            provider_id="openai",
            model=str(data.get("model") or model),
            content=content,
            usage=usage,
            raw_response=data,
        )
