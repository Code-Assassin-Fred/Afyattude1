"""Unit tests for ModelGateway routing, fallback, missing keys, and key non-leakage."""

from __future__ import annotations

import json

import httpx
import pytest
from pydantic import BaseModel

from afyattude_ai.config import ProviderSettings, Settings
from afyattude_ai.providers.base import GatewayRequest, ProviderUnavailableError
from afyattude_ai.providers.gateway import GatewayOutputValidationError, ModelGateway
from afyattude_ai.schemas import ProviderConfigInput, ScopeProviderRoute


class _SampleOutput(BaseModel):
    message: str


def _make_settings(
    *,
    openai_key: str | None = "sk-openai-secret-9999",
    deepseek_key: str | None = "sk-deepseek-secret-8888",
    anthropic_key: str | None = "sk-ant-secret-7777",
    google_key: str | None = "AIza-google-secret-6666",
    global_provider: str = "openai",
    client_triage_provider: str | None = "anthropic",
    admin_copilot_provider: str | None = "deepseek",
    reports_provider: str | None = None,
) -> Settings:
    return Settings(
        internal_service_secret="test-internal-secret-1234",
        openai=ProviderSettings(
            api_key=openai_key,
            base_url="https://api.openai.com/v1",
            default_model="gpt-4o-mini",
        ),
        deepseek=ProviderSettings(
            api_key=deepseek_key,
            base_url="https://api.deepseek.com",
            default_model="deepseek-chat",
        ),
        anthropic=ProviderSettings(
            api_key=anthropic_key,
            base_url="https://api.anthropic.com",
            default_model="claude-3-5-sonnet-latest",
            api_version="2023-06-01",
        ),
        google=ProviderSettings(
            api_key=google_key,
            base_url="https://generativelanguage.googleapis.com",
            default_model="gemini-2.0-flash",
        ),
        global_provider=global_provider,  # type: ignore[arg-type]
        client_triage_provider=client_triage_provider,  # type: ignore[arg-type]
        admin_copilot_provider=admin_copilot_provider,  # type: ignore[arg-type]
        reports_provider=reports_provider,  # type: ignore[arg-type]
    )


def _mock_transports() -> dict[str, httpx.AsyncBaseTransport]:
    def openai_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "model": "gpt-4o-mini",
                "choices": [{"message": {"content": json.dumps({"message": "from-openai"})}}],
            },
        )

    def deepseek_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "model": "deepseek-chat",
                "choices": [{"message": {"content": json.dumps({"message": "from-deepseek"})}}],
            },
        )

    def anthropic_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "model": "claude-3-5-sonnet-latest",
                "content": [{"type": "text", "text": json.dumps({"message": "from-anthropic"})}],
            },
        )

    def google_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps({"message": "from-google"})}]}}
                ]
            },
        )

    return {
        "openai": httpx.MockTransport(openai_handler),
        "deepseek": httpx.MockTransport(deepseek_handler),
        "anthropic": httpx.MockTransport(anthropic_handler),
        "google": httpx.MockTransport(google_handler),
    }


@pytest.mark.asyncio
async def test_scope_routing_and_global_fallback() -> None:
    settings = _make_settings(reports_provider=None)
    gateway = ModelGateway(settings, transports=_mock_transports())  # type: ignore[arg-type]

    req = GatewayRequest(system_prompt="sys", user_prompt="usr")

    triage_out, triage_raw = await gateway.generate_structured("client_triage", req, _SampleOutput)
    assert triage_out.message == "from-anthropic"
    assert triage_raw.provider_id == "anthropic"

    copilot_out, copilot_raw = await gateway.generate_structured(
        "admin_copilot", req, _SampleOutput
    )
    assert copilot_out.message == "from-deepseek"
    assert copilot_raw.provider_id == "deepseek"

    # reports_provider is None -> falls back to global_provider ('openai')
    reports_out, reports_raw = await gateway.generate_structured("reports", req, _SampleOutput)
    assert reports_out.message == "from-openai"
    assert reports_raw.provider_id == "openai"


@pytest.mark.asyncio
async def test_request_provider_config_overrides_env_scope() -> None:
    settings = _make_settings()
    gateway = ModelGateway(settings, transports=_mock_transports())  # type: ignore[arg-type]

    cfg = ProviderConfigInput(
        scope_routes={"reports": ScopeProviderRoute(provider_id="google", model="gemini-2.0-flash")}
    )
    out, raw = await gateway.generate_structured(
        "reports",
        GatewayRequest(system_prompt="sys", user_prompt="usr"),
        _SampleOutput,
        provider_config=cfg,
    )
    assert out.message == "from-google"
    assert raw.provider_id == "google"
    assert raw.model == "gemini-2.0-flash"


@pytest.mark.asyncio
async def test_missing_api_key_raises_unavailable_and_reports_health() -> None:
    settings = _make_settings(anthropic_key=None, client_triage_provider="anthropic")
    gateway = ModelGateway(settings, transports=_mock_transports())  # type: ignore[arg-type]

    health = await gateway.check_health(scope="client_triage")
    assert health.status == "unavailable"
    assert health.configured is False
    assert health.provider_id == "anthropic"

    with pytest.raises(ProviderUnavailableError) as exc_info:
        await gateway.generate(
            "client_triage",
            GatewayRequest(system_prompt="sys", user_prompt="usr"),
        )
    assert exc_info.value.status_code == 503
    assert "not configured" in exc_info.value.safe_message


@pytest.mark.asyncio
async def test_api_keys_are_never_leaked_in_errors() -> None:
    secret_key = "sk-super-sensitive-openai-token-xyz"
    settings = _make_settings(openai_key=secret_key)

    def leaky_error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            401,
            text=f"Invalid API key provided: {secret_key}",
        )

    gateway = ModelGateway(
        settings,
        transports={"openai": httpx.MockTransport(leaky_error_handler)},
    )

    with pytest.raises(ProviderUnavailableError) as exc_info:
        await gateway.generate(
            "global",
            GatewayRequest(system_prompt="sys", user_prompt="usr"),
        )
    assert secret_key not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)


@pytest.mark.asyncio
async def test_strict_pydantic_validation_rejects_bad_json() -> None:
    settings = _make_settings()

    def bad_json_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "not valid json"}}]},
        )

    gateway = ModelGateway(
        settings,
        transports={"openai": httpx.MockTransport(bad_json_handler)},
    )
    with pytest.raises(GatewayOutputValidationError):
        await gateway.generate_structured(
            "global",
            GatewayRequest(system_prompt="sys", user_prompt="usr"),
            _SampleOutput,
        )
