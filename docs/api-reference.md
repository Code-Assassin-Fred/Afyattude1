# API reference

## Core API

The OpenAPI contracts are the source of truth:

- `contracts/openapi/core.yaml`
- `contracts/openapi/nutrition.yaml`
- `contracts/openapi/ai.yaml`

TypeScript types are generated into `packages/shared-types/src/`.

## Standard endpoints

- `GET /health`
- `POST /v1/auth/login`
- `POST /v1/auth/register`
- `POST /v1/auth/firebase/exchange`
- `PATCH /v1/auth/me` (update account details during onboarding)
- `GET /v1/consent` and `POST /v1/consent`
- `GET /v1/actions`
- `POST /v1/actions/{object_type}/{action}`

All mutation endpoints accept `Idempotency-Key`. Mutations return the standard error envelope with `error.code`, `error.message`, and `error.trace_id`.

Web and mobile clients exchange Firebase ID tokens at `/v1/auth/firebase/exchange`; the Core API
verifies them against Firebase's public signing keys before creating or linking the Afyattude
member and issuing its normal session tokens.

Account creation collects only authentication credentials. After Firebase exchange, clients send
profile details through `PATCH /v1/auth/me` and record required/optional consent decisions through
`/v1/consent` before continuing to the clinical onboarding steps.

## AI service

- `POST /internal/v1/triage/draft`
- `POST /internal/v1/coaching/draft`
- `POST /internal/v1/reports/narrative`
- `POST /internal/v1/vision/analyze-meal`
- `POST /internal/v1/nutrition/parse-text`
- `POST /internal/v1/providers/health`

Internal endpoints require `X-Internal-Secret`. Provider keys are read only inside the AI service and are never returned by provider configuration APIs.
