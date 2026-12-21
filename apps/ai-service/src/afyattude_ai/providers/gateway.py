"""Multi-provider ModelGateway with scope routing, key safety, and strict JSON/Pydantic parsing."""

from __future__ import annotations

import json
import re
import time
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from afyattude_ai.config import ProviderId, Settings, WorkloadScope, redact_secrets
from afyattude_ai.providers.anthropic_adapter import AnthropicAdapter
from afyattude_ai.providers.base import (
    BaseLLMProvider,
    GatewayRequest,
    GatewayResponse,
    ProviderUnavailableError,
)
from afyattude_ai.providers.deepseek_adapter import DeepSeekAdapter
from afyattude_ai.providers.google_adapter import GoogleGeminiAdapter
from afyattude_ai.providers.openai_adapter import OpenAIAdapter
from afyattude_ai.schemas import ProviderConfigInput, ProviderHealthResponse

TModel = TypeVar("TModel", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*\n?(.*?)\n?```$", re.DOTALL | re.IGNORECASE)


class GatewayOutputValidationError(ValueError):
    """Raised when an LLM returns malformed JSON or schema-invalid output."""


class ModelGateway:
    """Routes AI requests to configured provider adapters by workload scope."""

    def __init__(
        self,
        settings: Settings,
        *,
        adapters: dict[ProviderId, BaseLLMProvider] | None = None,
        transports: dict[ProviderId, httpx.AsyncBaseTransport] | None = None,
    ) -> None:
        self.settings = settings
        transports = transports or {}
        if adapters is not None:
            self._adapters = adapters
        else:
            self._adapters = {
                "openai": OpenAIAdapter(
                    settings.openai,
                    timeout_seconds=settings.request_timeout_seconds,
                    connect_timeout_seconds=settings.connect_timeout_seconds,
                    transport=transports.get("openai"),
                ),
                "deepseek": DeepSeekAdapter(
                    settings.deepseek,
                    timeout_seconds=settings.request_timeout_seconds,
                    connect_timeout_seconds=settings.connect_timeout_seconds,
                    transport=transports.get("deepseek"),
                ),
                "anthropic": AnthropicAdapter(
                    settings.anthropic,
                    timeout_seconds=settings.request_timeout_seconds,
                    connect_timeout_seconds=settings.connect_timeout_seconds,
                    transport=transports.get("anthropic"),
                ),
                "google": GoogleGeminiAdapter(
                    settings.google,
                    timeout_seconds=settings.request_timeout_seconds,
                    connect_timeout_seconds=settings.connect_timeout_seconds,
                    transport=transports.get("google"),
                ),
            }

    def resolve_route(
        self,
        scope: WorkloadScope,
        provider_config: ProviderConfigInput | None = None,
        *,
        explicit_provider: ProviderId | None = None,
        explicit_model: str | None = None,
    ) -> tuple[ProviderId, str]:
        """Resolve (provider_id, model) for a workload scope with global fallback."""
        provider_id: ProviderId | None = explicit_provider
        model: str | None = explicit_model

        if provider_id is None and provider_config is not None:
            if provider_config.provider_id is not None:
                provider_id = provider_config.provider_id
                model = model or provider_config.model
            elif scope in provider_config.scope_routes:
                route = provider_config.scope_routes[scope]
                provider_id = route.provider_id
                model = model or route.model

        if provider_id is None:
            env_scope_map: dict[WorkloadScope, tuple[ProviderId | None, str | None]] = {
                "client_triage": (
                    self.settings.client_triage_provider,
                    self.settings.client_triage_model,
                ),
                "admin_copilot": (
                    self.settings.admin_copilot_provider,
                    self.settings.admin_copilot_model,
                ),
                "reports": (
                    self.settings.reports_provider,
                    self.settings.reports_model,
                ),
                "global": (self.settings.global_provider, self.settings.global_model),
            }
            env_provider, env_model = env_scope_map[scope]
            if env_provider is not None:
                provider_id = env_provider
                model = model or env_model

        if provider_id is None and provider_config is not None and provider_config.global_provider:
            provider_id = provider_config.global_provider
            model = model or provider_config.global_model

        if provider_id is None:
            provider_id = self.settings.global_provider
            model = model or self.settings.global_model

        if model is None:
            model = self.settings.get_provider_settings(provider_id).default_model

        return provider_id, model

    def get_adapter(self, provider_id: ProviderId) -> BaseLLMProvider:
        """Return configured adapter and validate API key presence without leaking secrets."""
        adapter = self._adapters.get(provider_id)
        if adapter is None:
            raise ProviderUnavailableError(
                provider_id,
                f"No adapter registered for provider '{provider_id}'.",
                status_code=503,
                secrets=self.settings.configured_secrets(),
            )
        if not adapter.settings.api_key:
            raise ProviderUnavailableError(
                provider_id,
                f"Provider '{provider_id}' API key is not configured.",
                status_code=503,
                secrets=self.settings.configured_secrets(),
            )
        return adapter

    async def generate(
        self,
        scope: WorkloadScope,
        request: GatewayRequest,
        *,
        provider_config: ProviderConfigInput | None = None,
    ) -> GatewayResponse:
        """Execute raw text/JSON completion through the resolved provider adapter."""
        provider_id, resolved_model = self.resolve_route(
            scope,
            provider_config,
            explicit_model=request.model,
        )
        adapter = self.get_adapter(provider_id)
        effective_request = GatewayRequest(
            system_prompt=request.system_prompt,
            user_prompt=request.user_prompt,
            model=resolved_model,
            json_mode=request.json_mode,
            response_json_schema=request.response_json_schema,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
            image_url=request.image_url,
            image_base64=request.image_base64,
            image_mime_type=request.image_mime_type,
        )
        try:
            return await adapter.generate(effective_request)
        except ProviderUnavailableError as exc:
            raise ProviderUnavailableError(
                exc.provider_id,
                exc.safe_message,
                status_code=exc.status_code,
                secrets=self.settings.configured_secrets(),
            ) from exc
        except Exception as exc:
            safe = redact_secrets(str(exc), self.settings.configured_secrets())
            raise ProviderUnavailableError(
                provider_id,
                f"Unexpected error from provider '{provider_id}': {safe}",
                status_code=502,
                secrets=self.settings.configured_secrets(),
            ) from exc

    @staticmethod
    def parse_json_payload(raw_content: str) -> dict[str, object]:
        """Extract and parse a JSON object from model output."""
        text = raw_content.strip()
        fence_match = _CODE_FENCE_RE.match(text)
        if fence_match:
            text = fence_match.group(1).strip()

        try:
            parsed = json.loads(text)
        except json.JSONDecodeError as exc:
            raise GatewayOutputValidationError(
                f"Model output is not valid JSON: {exc.msg}"
            ) from exc

        if not isinstance(parsed, dict):
            raise GatewayOutputValidationError("Model JSON output must be a JSON object.")
        return parsed

    async def generate_structured(
        self,
        scope: WorkloadScope,
        request: GatewayRequest,
        response_model: type[TModel],
        *,
        provider_config: ProviderConfigInput | None = None,
    ) -> tuple[TModel, GatewayResponse]:
        """Call provider and strictly validate JSON output against a Pydantic v2 schema."""
        response = await self.generate(scope, request, provider_config=provider_config)
        try:
            payload = self.parse_json_payload(response.content)
            validated = response_model.model_validate(payload)
        except ValidationError as exc:
            safe = redact_secrets(str(exc), self.settings.configured_secrets())
            raise GatewayOutputValidationError(
                f"Model output failed schema validation: {safe}"
            ) from exc
        return validated, response

    async def check_health(
        self,
        *,
        scope: WorkloadScope = "global",
        provider_id: ProviderId | None = None,
        model: str | None = None,
        probe_remote: bool = False,
        provider_config: ProviderConfigInput | None = None,
    ) -> ProviderHealthResponse:
        """Report provider key configuration and optional live probe status without key leakage."""
        resolved_provider, resolved_model = self.resolve_route(
            scope,
            provider_config,
            explicit_provider=provider_id,
            explicit_model=model,
        )
        adapter = self._adapters.get(resolved_provider)
        configured = bool(adapter and adapter.settings.api_key)

        if not configured:
            return ProviderHealthResponse(
                status="unavailable",
                provider_id=resolved_provider,
                scope=scope,
                model=resolved_model,
                configured=False,
                latency_ms=None,
                detail=f"Provider '{resolved_provider}' API key is not configured.",
            )

        if not probe_remote:
            return ProviderHealthResponse(
                status="healthy",
                provider_id=resolved_provider,
                scope=scope,
                model=resolved_model,
                configured=True,
                latency_ms=None,
                detail=f"Provider '{resolved_provider}' is configured and ready.",
            )

        started = time.perf_counter()
        try:
            assert adapter is not None
            await adapter.health_check(model=resolved_model)
        except ProviderUnavailableError as exc:
            elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
            return ProviderHealthResponse(
                status="degraded" if (exc.status_code or 500) == 429 else "unavailable",
                provider_id=resolved_provider,
                scope=scope,
                model=resolved_model,
                configured=True,
                latency_ms=elapsed_ms,
                detail=redact_secrets(exc.safe_message, self.settings.configured_secrets()),
            )

        elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
        return ProviderHealthResponse(
            status="healthy",
            provider_id=resolved_provider,
            scope=scope,
            model=resolved_model,
            configured=True,
            latency_ms=elapsed_ms,
            detail=f"Remote probe succeeded for '{resolved_provider}' ({resolved_model}).",
        )
