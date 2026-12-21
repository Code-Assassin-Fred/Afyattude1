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
- `GET /v1/actions`
- `POST /v1/actions/{object_type}/{action}`

All mutation endpoints accept `Idempotency-Key`. Mutations return the standard error envelope with `error.code`, `error.message`, and `error.trace_id`.

## AI service

- `POST /internal/v1/triage/draft`
- `POST /internal/v1/coaching/draft`
- `POST /internal/v1/reports/narrative`
- `POST /internal/v1/vision/analyze-meal`
- `POST /internal/v1/nutrition/parse-text`
- `POST /internal/v1/providers/health`

Internal endpoints require `X-Internal-Secret`. Provider keys are read only inside the AI service and are never returned by provider configuration APIs.
