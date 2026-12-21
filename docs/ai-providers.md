# AI providers and routing

Admins choose the AI provider and model separately for each workload. Changing a provider is a data change in the Admin Console. It never needs a code change or a redeploy.

## Scopes

| Scope | Used for |
| --- | --- |
| `global` | Default for any scope that has no active override, or whose override has **Use global default** on |
| `client_triage` | Member AI triage drafts, plus Snap & Verify photo analysis and Swahili/English text meal parsing |
| `admin_copilot` | Clinician and admin coaching copilot: weekly feedback drafts, Kenyan meal swaps, pre-visit summaries |
| `reports` | Narrative for weekly, monthly, Day-90 and Month-6 progress reports |

Configs are stored in `tenant.ai_provider_configs`, with one row per `(tenant_id, scope)`.

**Resolution order:** an active scope config with `use_global_default = false` wins. Otherwise the `global` config is used, and if that is missing too, the environment default.

## Providers

| Provider id | Adapter | API key env var | Example models |
| --- | --- | --- | --- |
| `openai` | OpenAI Chat / Responses | `OPENAI_API_KEY` | `gpt-4o`, `gpt-4o-mini` |
| `deepseek` | DeepSeek (OpenAI-compatible) | `DEEPSEEK_API_KEY` | `deepseek-chat`, `deepseek-reasoner` |
| `anthropic` | Anthropic Messages | `ANTHROPIC_API_KEY` | `claude-sonnet-4-5`, `claude-haiku-4-5` |
| `google` | Gemini | `GOOGLE_AI_API_KEY` | `gemini-2.5-pro`, `gemini-2.5-flash` |

Model ids are free text in the admin UI, so new models need no code change.

## Secrets

- The database stores only the **name** of the env var that holds the key (`api_key_env_ref`, for example `"OPENAI_API_KEY"`). It never stores the key itself.
- `apps/ai-service` reads the key from its own environment at call time.
- Keys are never returned to any frontend, never written to `audit.audit_log` and never logged.
- Every change goes through the `admin.ai_provider_config_upsert` action and is audited. `admin.ai_provider_config_test` runs a live connection check.

## Safety stays on regardless of provider

- The deterministic red-flag screener runs before any model call.
- Member-supplied text is wrapped in `<untrusted_external_input>` tags.
- Model output is validated against strict schemas. Report narratives that change or invent numbers are rejected, and a safe fallback is used.
- Snap & Verify asks at most two clarifying quick-taps. Nutrition numbers always come from database rows, never from the model.
- Every AI output lands in `pending_clinician_review`. Switching providers cannot bypass this.

## Offline mode

If no API key is set for the resolved provider, the AI service falls back to a deterministic offline mode. Local development and tests therefore need no paid keys. Offline drafts are clearly labelled and still go to clinician review.
