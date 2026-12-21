# Architecture

Afyattude is a monorepo. It turns the *Afyattude! Insulin Reset Journal* into a care platform that is governed by clinicians. The full product specification is [`Afyattude_Execution_Phases.md`](../Afyattude_Execution_Phases.md). This document describes how the code is organised, and why.

## Surfaces and services

```
apps/website        Public marketing site (Next.js 15, static)          :3001
apps/web            Web app + BFF (Next.js 15)                           :3000
                      /member      Member portal
                      /clinician   Clinician workspace
                      /admin       Admin console
                      /api/*       BFF: auth cookies + proxy to core
apps/mobile         Expo SDK 52 member app (Android first, iOS ready)
apps/core-platform  NestJS 11 on Fastify: all domain logic + worker.ts   :4000
apps/ai-service     Python 3.12 FastAPI: model gateway + AI drafts       :8000

packages/clinical-math   Pure deterministic calculators (BMI, WHtR, HOMA-IR, units, scorecard, macros, red flags)
packages/shared-types    Types generated from contracts/ (OpenAPI 3.1 + JSON Schema events)
packages/api-client      Isomorphic typed client used by web + mobile (Idempotency-Key built in)
packages/ui-tokens       Solid, opaque design tokens + Tailwind preset

contracts/openapi   core.yaml, nutrition.yaml, ai.yaml   — source of truth for REST
contracts/events    *.schema.json                        — source of truth for outbox events
infra/scripts       parity-audit, ui-opacity-audit, validate-event-schemas
```

Request path for every authenticated call:

```
Web (httpOnly cookie) ─┐
                       ├─► apps/web BFF /api/proxy/* ─► core-platform /v1/* ─► Postgres (RLS)
Mobile (Bearer JWT) ───┘                                   │          └──► outbox ─► worker ─► event bus
                                                           └──► ai-service (internal token) ─► LLM/VLM provider
```

## Swappable shells: where logic lives

The web and mobile apps are **thin shells**. They render screens, hold client state and call `@afyattude/api-client`. They never compute clinical numbers, never access the database and never contain AI prompts. Replacing Next.js or Expo with another framework means rewriting presentation only.

All business rules live in **service classes** in `apps/core-platform`. That code has one NestJS module per Postgres schema:

| Module | Schema | Services |
| --- | --- | --- |
| identity | `identity` | `IdentityService`, `ConsentService`, `CryptoAuthService` |
| clinical | `clinical` | `OnboardingService`, `EnrollmentApprovalService`, `ClinicianWorkspaceService`, `ReportService` |
| nutrition | `nutrition` | `NutritionService`, `HouseholdService`, `SavedMealService` |
| meal-plan | `meal_plan` | `WeeklyMealPlanService` |
| journal | `journal` | `JournalService` |
| triage | `triage` | `TriageService`, `CoachingService`, `SnapAndVerifyService`, `AiConfigResolver` |
| admin | — | `AdminService`, `AiConfigService`, `PrivacyDpaService` |
| audit / outbox | `audit`, `outbox` | `AuditService`, `OutboxService` |
| actions | — | `ActionRegistryService` (the single mutation gate) |

Modules talk to each other through exported services or outbox events. A module never imports another module's tables or repository. Each module has one or two cohesive services, which avoids both one-file-per-function sprawl and god services.

Infrastructure sits behind adapters that pick a backend from the environment. Local development needs no Docker:

| Adapter | Local default | Production |
| --- | --- | --- |
| `DatabaseService` | Embedded PostgreSQL (PGlite) on disk in `.pglite-data/` | PostgreSQL 16 via `DATABASE_URL` |
| `CacheService` | In-process | Redis / Valkey via `REDIS_URL` |
| `EventBusService` | In-process | NATS JetStream via `NATS_URL` |
| `StorageService` | Local disk in `.local-storage/` | S3 / R2 via `S3_ENDPOINT` |
| `MailerService` | Console log | SMTP via `SMTP_HOST` |

The same SQL migrations, RLS policies and audit rules run in both modes.

## The ten invariants (spec §2) and how they are enforced

1. **Deterministic clinical math.** Every clinical figure comes from `packages/clinical-math`, which has 100% unit coverage. The AI service only writes narrative around numbers it is given. It also rejects narratives that invent or change KPIs.
2. **Clinician gate.** Members stay in `pending_clinician_approval` until a clinician approves them. AI triage drafts, coaching drafts and progress reports are stored as `pending_clinician_review`, and RLS plus the service layer hide them from members until a clinician releases them. A deterministic red-flag screener runs *before* any AI call, shows the emergency banner and alerts clinicians straight away.
3. **Contracts first.** `pnpm codegen` regenerates `packages/shared-types` from `contracts/`. CI fails if the generated output differs from what is committed.
4. **Action parity.** Every mutation is a registered action (`POST /v1/actions/{object_type}/{action}`) with a JSON Schema, a risk tier and RBAC roles. Every UI control that mutates data declares `data-action` / `actionId`. `pnpm parity:audit` fails on any action id that isn't registered.
5. **One backend.** Web and mobile both go through the BFF to the same core API and database.
6. **Deny-by-default RLS.** Each request runs in a transaction that sets `app.tenant_id`, `app.actor_id` and `app.actor_role`, then runs `SET LOCAL ROLE app_user`. Member tables use `FORCE ROW LEVEL SECURITY`.
7. **One schema per module.** See the table above.
8. **Transactional outbox.** Domain writes, the audit row and the outbox event are written in one transaction. `worker.ts` relays outbox rows to the event bus.
9. **Append-only audit.** `app_user` has only `INSERT` and `SELECT` on `audit.audit_log`.
10. **Idempotency.** Every write accepts an `Idempotency-Key` header, and responses are cached for 24 hours. The mobile offline queue relies on this.

## Phases

| Phase | Scope | Status in this repo |
| --- | --- | --- |
| 1 | Kernel, auth, onboarding + approval gate, food DB, journal | Implemented |
| 2 | Households, weekly meal scheduler, clinician + admin workspaces, mobile app | Implemented |
| 3 | AI triage, coaching copilot, curated reports, Snap & Verify, fertility, Kenya DPA export and deletion | Implemented. Temporal is replaced by `worker.ts` schedules for now (see [operations](operations.md)) |
| 4 | Public website, Play Store / APK release, production hardening | Website implemented; release and hardening steps are documented in [deployment](deployment.md) |

Billing and payments are out of scope by design (spec §1.2).
