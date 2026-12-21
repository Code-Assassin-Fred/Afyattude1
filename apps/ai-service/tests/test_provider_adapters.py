"""Mocked httpx.MockTransport tests for OpenAI, DeepSeek, Anthropic, and Google Gemini."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from afyattude_ai.config import ProviderSettings
from afyattude_ai.providers.anthropic_adapter import AnthropicAdapter
from afyattude_ai.providers.base import GatewayRequest, ProviderUnavailableError
from afyattude_ai.providers.deepseek_adapter import DeepSeekAdapter
from afyattude_ai.providers.google_adapter import GoogleGeminiAdapter
from afyattude_ai.providers.openai_adapter import OpenAIAdapter


@pytest.mark.asyncio
async def test_openai_adapter_payload_and_response() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("Authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "model": "gpt-4o-mini",
                "choices": [{"message": {"content": '{"ok": true}'}}],
                "usage": {"prompt_tokens": 12, "completion_tokens": 6, "total_tokens": 18},
            },
        )

    adapter = OpenAIAdapter(
        ProviderSettings(
            api_key="sk-test-openai",
            base_url="https://api.openai.com/v1",
            default_model="gpt-4o-mini",
        ),
        transport=httpx.MockTransport(handler),
    )
    res = await adapter.generate(
        GatewayRequest(system_prompt="Be concise", user_prompt="Hello", json_mode=True)
    )
    assert captured["url"] == "https://api.openai.com/v1/chat/completions"
    assert captured["auth"] == "Bearer sk-test-openai"
    assert captured["body"]["response_format"] == {"type": "json_object"}
    assert res.provider_id == "openai"
    assert res.content == '{"ok": true}'
    assert res.usage["total_tokens"] == 18


@pytest.mark.asyncio
async def test_deepseek_adapter_payload_and_response() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("Authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "model": "deepseek-chat",
                "choices": [{"message": {"content": '{"swap": "nduma"}'}}],
                "usage": {"prompt_tokens": 20, "completion_tokens": 10, "total_tokens": 30},
            },
        )

    adapter = DeepSeekAdapter(
        ProviderSettings(
            api_key="sk-test-deepseek",
            base_url="https://api.deepseek.com",
            default_model="deepseek-chat",
        ),
        transport=httpx.MockTransport(handler),
    )
    res = await adapter.generate(
        GatewayRequest(system_prompt="Coach", user_prompt="Swap ugali", json_mode=True)
    )
    assert captured["url"] == "https://api.deepseek.com/v1/chat/completions"
    assert captured["auth"] == "Bearer sk-test-deepseek"
    assert res.provider_id == "deepseek"
    assert res.content == '{"swap": "nduma"}'
    assert res.usage["total_tokens"] == 30


@pytest.mark.asyncio
async def test_anthropic_adapter_headers_payload_and_response() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["x-api-key"] = request.headers.get("x-api-key")
        captured["anthropic-version"] = request.headers.get("anthropic-version")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "model": "claude-3-5-sonnet-latest",
                "content": [{"type": "text", "text": '{"assessment": "mild"}'}],
                "usage": {"input_tokens": 25, "output_tokens": 15},
            },
        )

    adapter = AnthropicAdapter(
        ProviderSettings(
            api_key="sk-test-anthropic",
            base_url="https://api.anthropic.com",
            default_model="claude-3-5-sonnet-latest",
            api_version="2023-06-01",
        ),
        transport=httpx.MockTransport(handler),
    )
    res = await adapter.generate(
        GatewayRequest(system_prompt="Triage", user_prompt="Mild headache")
    )
    assert captured["url"] == "https://api.anthropic.com/v1/messages"
    assert captured["x-api-key"] == "sk-test-anthropic"
    assert captured["anthropic-version"] == "2023-06-01"
    assert captured["body"]["system"] == "Triage"
    assert res.provider_id == "anthropic"
    assert res.usage == {"prompt_tokens": 25, "completion_tokens": 15, "total_tokens": 40}


@pytest.mark.asyncio
async def test_google_gemini_adapter_payload_and_multimodal_response() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["api_key_header"] = request.headers.get("x-goog-api-key")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "candidates": [{"content": {"parts": [{"text": '{"candidates": []}'}]}}],
                "usageMetadata": {
                    "promptTokenCount": 40,
                    "candidatesTokenCount": 12,
                    "totalTokenCount": 52,
                },
            },
        )

    adapter = GoogleGeminiAdapter(
        ProviderSettings(
            api_key="AIza-test-google",
            base_url="https://generativelanguage.googleapis.com",
            default_model="gemini-2.0-flash",
        ),
        transport=httpx.MockTransport(handler),
    )
    res = await adapter.generate(
        GatewayRequest(
            system_prompt="Vision",
            user_prompt="Identify meal",
            image_base64="ZmFrZV9pbWFnZQ==",
            image_mime_type="image/jpeg",
        )
    )
    assert captured["url"] == (
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
    )
    assert captured["api_key_header"] == "AIza-test-google"
    parts = captured["body"]["contents"][0]["parts"]
    assert parts[1]["inline_data"]["mime_type"] == "image/jpeg"
    assert res.provider_id == "google"
    assert res.usage["total_tokens"] == 52


@pytest.mark.asyncio
@pytest.mark.parametrize("status_code", [429, 500])
async def test_adapters_handle_http_errors_without_key_leak(status_code: int) -> None:
    secret = "sk-do-not-leak-429-500"

    def error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, text=f"upstream failure key={secret}")

    adapters = [
        OpenAIAdapter(
            ProviderSettings(
                api_key=secret, base_url="https://api.openai.com/v1", default_model="m"
            ),
            transport=httpx.MockTransport(error_handler),
        ),
        DeepSeekAdapter(
            ProviderSettings(
                api_key=secret, base_url="https://api.deepseek.com", default_model="m"
            ),
            transport=httpx.MockTransport(error_handler),
        ),
        AnthropicAdapter(
            ProviderSettings(
                api_key=secret,
                base_url="https://api.anthropic.com",
                default_model="m",
                api_version="2023-06-01",
            ),
            transport=httpx.MockTransport(error_handler),
        ),
        GoogleGeminiAdapter(
            ProviderSettings(
                api_key=secret,
                base_url="https://generativelanguage.googleapis.com",
                default_model="m",
            ),
            transport=httpx.MockTransport(error_handler),
        ),
    ]

    for adapter in adapters:
        with pytest.raises(ProviderUnavailableError) as exc_info:
            await adapter.generate(GatewayRequest(system_prompt="s", user_prompt="u"))
        assert exc_info.value.status_code == status_code
        assert secret not in str(exc_info.value)
        assert "[REDACTED]" in str(exc_info.value)


@pytest.mark.asyncio
async def test_adapters_handle_timeout() -> None:
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    adapter = OpenAIAdapter(
        ProviderSettings(
            api_key="sk-timeout-secret",
            base_url="https://api.openai.com/v1",
            default_model="gpt-4o-mini",
        ),
        transport=httpx.MockTransport(timeout_handler),
    )

    with pytest.raises(ProviderUnavailableError) as exc_info:
        await adapter.generate(GatewayRequest(system_prompt="s", user_prompt="u"))
    assert exc_info.value.status_code == 504
