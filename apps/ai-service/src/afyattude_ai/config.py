"""Configuration settings for the Afyattude AI Service."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Literal

ProviderId = Literal["openai", "deepseek", "anthropic", "google"]
WorkloadScope = Literal["global", "client_triage", "admin_copilot", "reports"]


def _parse_float(value: str | None, default: float) -> float:
    if value is None or not value.strip():
        return default
    try:
        parsed = float(value)
        return parsed if parsed > 0 else default
    except ValueError:
        return default


def _parse_provider(value: str | None, default: ProviderId | None = None) -> ProviderId | None:
    if value is None or not value.strip():
        return default
    normalized = value.strip().lower()
    if normalized in {"openai", "deepseek", "anthropic", "google"}:
        return normalized  # type: ignore[return-value]
    return default


@dataclass(frozen=True)
class ProviderSettings:
    """Connection and default model configuration for a single LLM provider."""

    api_key: str | None
    base_url: str
    default_model: str
    api_version: str | None = None


@dataclass(frozen=True)
class Settings:
    """Application settings loaded from environment variables."""

    internal_service_secret: str
    request_timeout_seconds: float = 30.0
    connect_timeout_seconds: float = 10.0

    openai: ProviderSettings = field(
        default_factory=lambda: ProviderSettings(
            api_key=None,
            base_url="https://api.openai.com/v1",
            default_model="gpt-4o-mini",
        )
    )
    deepseek: ProviderSettings = field(
        default_factory=lambda: ProviderSettings(
            api_key=None,
            base_url="https://api.deepseek.com",
            default_model="deepseek-chat",
        )
    )
    anthropic: ProviderSettings = field(
        default_factory=lambda: ProviderSettings(
            api_key=None,
            base_url="https://api.anthropic.com",
            default_model="claude-3-5-sonnet-latest",
            api_version="2023-06-01",
        )
    )
    google: ProviderSettings = field(
        default_factory=lambda: ProviderSettings(
            api_key=None,
            base_url="https://generativelanguage.googleapis.com",
            default_model="gemini-2.0-flash",
        )
    )

    global_provider: ProviderId = "openai"
    global_model: str | None = None
    client_triage_provider: ProviderId | None = None
    client_triage_model: str | None = None
    admin_copilot_provider: ProviderId | None = None
    admin_copilot_model: str | None = None
    reports_provider: ProviderId | None = None
    reports_model: str | None = None

    @classmethod
    def from_env(cls) -> Settings:
        """Build settings from process environment variables."""
        global_provider = _parse_provider(os.getenv("AI_GLOBAL_PROVIDER"), "openai") or "openai"
        return cls(
            internal_service_secret=os.getenv("INTERNAL_SERVICE_SECRET", "").strip(),
            request_timeout_seconds=_parse_float(os.getenv("AI_REQUEST_TIMEOUT_SECONDS"), 30.0),
            connect_timeout_seconds=_parse_float(os.getenv("AI_CONNECT_TIMEOUT_SECONDS"), 10.0),
            openai=ProviderSettings(
                api_key=(os.getenv("OPENAI_API_KEY") or "").strip() or None,
                base_url=(os.getenv("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/"),
                default_model=(os.getenv("OPENAI_DEFAULT_MODEL") or "gpt-4o-mini").strip(),
            ),
            deepseek=ProviderSettings(
                api_key=(os.getenv("DEEPSEEK_API_KEY") or "").strip() or None,
                base_url=(os.getenv("DEEPSEEK_BASE_URL") or "https://api.deepseek.com").rstrip("/"),
                default_model=(os.getenv("DEEPSEEK_DEFAULT_MODEL") or "deepseek-chat").strip(),
            ),
            anthropic=ProviderSettings(
                api_key=(os.getenv("ANTHROPIC_API_KEY") or "").strip() or None,
                base_url=(os.getenv("ANTHROPIC_BASE_URL") or "https://api.anthropic.com").rstrip(
                    "/"
                ),
                default_model=(
                    os.getenv("ANTHROPIC_DEFAULT_MODEL") or "claude-3-5-sonnet-latest"
                ).strip(),
                api_version=(os.getenv("ANTHROPIC_VERSION") or "2023-06-01").strip(),
            ),
            google=ProviderSettings(
                api_key=(os.getenv("GOOGLE_AI_API_KEY") or "").strip() or None,
                base_url=(
                    os.getenv("GOOGLE_AI_BASE_URL") or "https://generativelanguage.googleapis.com"
                ).rstrip("/"),
                default_model=(os.getenv("GOOGLE_AI_DEFAULT_MODEL") or "gemini-2.0-flash").strip(),
            ),
            global_provider=global_provider,
            global_model=(os.getenv("AI_GLOBAL_MODEL") or "").strip() or None,
            client_triage_provider=_parse_provider(os.getenv("AI_CLIENT_TRIAGE_PROVIDER")),
            client_triage_model=(os.getenv("AI_CLIENT_TRIAGE_MODEL") or "").strip() or None,
            admin_copilot_provider=_parse_provider(os.getenv("AI_ADMIN_COPILOT_PROVIDER")),
            admin_copilot_model=(os.getenv("AI_ADMIN_COPILOT_MODEL") or "").strip() or None,
            reports_provider=_parse_provider(os.getenv("AI_REPORTS_PROVIDER")),
            reports_model=(os.getenv("AI_REPORTS_MODEL") or "").strip() or None,
        )

    def get_provider_settings(self, provider_id: ProviderId) -> ProviderSettings:
        """Return configuration for a specific provider."""
        mapping: dict[ProviderId, ProviderSettings] = {
            "openai": self.openai,
            "deepseek": self.deepseek,
            "anthropic": self.anthropic,
            "google": self.google,
        }
        return mapping[provider_id]

    def configured_secrets(self) -> list[str]:
        """Return non-empty secret strings for redaction safeguards."""
        candidates = [
            self.internal_service_secret,
            self.openai.api_key or "",
            self.deepseek.api_key or "",
            self.anthropic.api_key or "",
            self.google.api_key or "",
        ]
        return [s for s in candidates if len(s) >= 4]


def redact_secrets(text: str, secrets: list[str] | None = None) -> str:
    """Scrub any known API keys or internal secrets from error/log text."""
    if not text:
        return text
    sanitized = text
    for secret in secrets or []:
        if secret and secret in sanitized:
            sanitized = sanitized.replace(secret, "[REDACTED]")
    return sanitized
