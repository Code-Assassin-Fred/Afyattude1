# Afyattude Metabolic Wellness Platform — Master Execution Phases Document

**Version:** 1.0 (Self-Contained Execution Blueprint)  
**Date:** December 2026  
**Prepared For:** Afya Watch Institute / Afyattude Metabolic & Fertility Program  
**Architectural Lineage:** Built on the Accelerate Kernel + Clinical Domain Pack principles (modular monolith, contracts-first codegen, Action Parity, deny-by-default RLS/RBAC, deterministic clinical arithmetic, and human-verified AI ceilings).

> **Self-Sufficiency Guarantee:** This document is 100% self-contained. An engineering team that has never seen any external Accelerate or Afyattude design document can architect, provision, code, test, and deploy the entire Afyattude platform—Website, Web App, Android/iOS Mobile App, Backend Core, AI Services, and Database—from this single file.

---

## Table of Contents

1. [Product Overview & Delivery Scope](#1-product-overview--delivery-scope)
2. [Non-Negotiable Architecture & Clinical Safety Rules](#2-non-negotiable-architecture--clinical-safety-rules)
3. [Locked Technology Stack](#3-locked-technology-stack)
4. [System Architecture & Request Flows](#4-system-architecture--request-flows)
5. [Monorepo Setup & Local Infrastructure](#5-monorepo-setup--local-infrastructure)
6. [Contracts-First Workflow & Action Parity](#6-contracts-first-workflow--action-parity)
7. [Phase 1 — Kernel Core, Auth, Onboarding Approval Gate, Nutrition & Daily Journal](#7-phase-1--kernel-core-auth-onboarding-approval-gate-nutrition--daily-journal)
8. [Phase 2 — Family Saved Meals, Weekly Meal Scheduler, Clinician Workspace, Admin Console & Mobile App](#8-phase-2--family-saved-meals-weekly-meal-scheduler-clinician-workspace-admin-console--mobile-app)
9. [Phase 3 — AI Triage Assistant, Coaching Copilot, Curated Reports, Snap & Verify & Kenya DPA Exports](#9-phase-3--ai-triage-assistant-coaching-copilot-curated-reports-snap--verify--kenya-dpa-exports)
10. [Phase 4 — Public Next.js Website, Android Play Store / APK Release & Production Hardening](#10-phase-4--public-nextjs-website-android-play-store--apk-release--production-hardening)
11. [Appendix: Environment Variables, Commands, Seed Fixtures & Glossary](#11-appendix-environment-variables-commands-seed-fixtures--glossary)

---

## 1. Product Overview & Delivery Scope

### 1.1 What Afyattude Does
Afyattude digitizes the 133-page *Afyattude! Insulin Reset Journal* (grounded in Insulin IQ and the five-stage Afyattude framework: **Discovery, Commitment, Level Up, Optimise, Freedom**) into a connected care platform uniting:
- **A Public Marketing Website (`apps/website`):** Next.js landing page introducing the Insulin IQ method, Dr./Coach Joseph Ndiang’ui Githinji (Afya Watch Institute), the 90-day journey, success stories, contact channels, web app login, and Android Play Store + APK download links.
- **A Web App (`apps/web`):** Shared Next.js web application serving three role-scoped portals from one codebase:
  1. **Member Portal:** Onboarding, 7-marker scorecard, Letter to Future Self, daily journal (<60s), fasting timer, family/household saved meals & weekly meal scheduler (set weekly, confirm daily), meal logging, progress charts, AI triage requests, and curated weekly/monthly reports.
  2. **Clinician Workspace:** Post-onboarding member enrollment approval queue, AI triage inbox & prescription/recommendation approvals, curated report review & release, risk-flag prioritization, longitudinal wellness overlay charts, meal audit stream, AI coaching assistant (drafts requiring clinician sign-off), and protocol/meal-track controls.
  3. **Admin Console:** User account management, Kenyan/global food database curation, meal track & meal plan templates, platform metrics overview, append-only audit log viewer, and member consent registry.
- **A Mobile App (`apps/mobile`):** React Native (Expo) app (Android Play Store + direct APK priority, iOS-ready) sharing the exact same backend APIs, database, and feature parity with the Web Member Portal—plus camera barcode scanning, meal photo capture, and offline-first daily logging sync.

### 1.2 Explicit Scope Boundaries (What We Are NOT Building Now)
To keep delivery fast and focused, the following are **explicitly excluded** from this execution plan:
- **NO Clinic Desktop App:** Do not build a Tauri/Electron desktop application. Clinics use `apps/web` in any modern browser.
- **NO Billing, Subscriptions, or Payment Gateways:** Do not build M-Pesa, Stripe, checkout flows, or invoicing tables in this release. Instead, access is gated by the **Post-Onboarding Clinician Approval Workflow**: members register and complete onboarding, then wait in `pending_clinician_approval` until a clinician reviews their baseline and activates their program.

### 1.3 Phase Map (App First, Website Last)
| Phase | Focus | Primary Deliverable | Strict Exit Gate |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Core Kernel, Auth, Onboarding Approval Gate, Food DB & Daily Journal | Monorepo, Postgres RLS schema, Core API, Gateway/BFF, Auth + Password Recovery, Onboarding + 7-Marker Scorecard + Letter to Future Self, Clinician Enrollment Approval Queue, KFCT/USDA/OFF Food DB, Deterministic Calculators, Basic Daily Journal & Fasting Timer | Member registers, submits onboarding + 7-marker scorecard, waits in `pending_approval`; clinician approves enrollment; member logs fasting + daily entry + food item; Action Parity & RLS isolation tests pass in CI |
| **Phase 2** | Family Meal Planning, Check-Ins, Full Clinician/Admin Workspaces & Mobile App | Households & shared saved meals/recipes, Weekly Meal Schedule (set once → 1-tap Confirm or Swap daily), Barcode scan + typed text meal logging, Automated Weekly Check-In + 12 Weekly Themes, Progress Charts, Full Clinician Workspace & Admin Console, Expo Mobile App (with offline SQLite queue) | Family creates shared weekly meal plan and confirms daily in 1 tap on Web & Mobile; clinician views risk-flagged cohort, meal audit stream, and switches tracks; Android APK builds cleanly |
| **Phase 3** | AI Triage, Coaching Copilot, Curated Reports, Snap & Verify & DPA Compliance | Python AI Service + Model Gateway + Guardrails, Temporal workflows, AI Triage Assistant (drafts held for clinician confirmation + immediate red-flag escalation), AI Coaching Copilot, Weekly/Monthly Curated Reports (deterministic math + AI narrative, held for clinician approval), AI Photo "Snap & Verify" + Swahili/English text parsing, Optional PCOS/Fertility tracker, Kenya DPA 2019 Export & Deletion | Zero AI triage advice, prescription, or weekly report reaches a member without explicit clinician confirmation in audit log; red flags alert clinician immediately; Snap & Verify confirms editable breakdown |
| **Phase 4** | Public Website, Play Store / APK Distribution & Production Hardening | Next.js public marketing site (`apps/website`), Play Store AAB + hosted APK fallback, automated backups/PITR drills, observability dashboards, load & security audits, Production deploy | Public website links cleanly to Web App login and APK/Play Store; backup restore drill passes; zero critical security/parity failures |

---

## 2. Non-Negotiable Architecture & Clinical Safety Rules

Every developer and AI agent working on this repository must obey these **10 invariant rules**:

1. **Deterministic Clinical & Nutrition Math (No LLM Arithmetic):** Fixed TypeScript domain functions compute **BMI**, **WHtR**, **HOMA-IR**, `mg/dL ↔ mmol/L` unit conversions, net carbs, macros, glycemic load, fasting durations, risk-scorecard bands, and weekly check-in averages. AI models **never** compute clinical figures; they only extract entities or write narrative summaries around pre-computed numbers.
2. **Clinician Gate on Enrollment & AI Outputs (Autonomy Ceiling Levels 2–4 Max):**
   - Newly onboarded members cannot access active program coaching/plans until a licensed clinician reviews and approves their enrollment.
   - Every AI Triage recommendation, proposed prescription/medication note, AI Coaching feedback draft, and Weekly/Monthly Curated Report is saved in a `pending_clinician_review` state and **never** delivered to the member until a clinician confirms, edits, or rejects it.
   - **Urgent Red Flags** (e.g., severe chest pain, neurological deficits, hypertensive crisis, critical hypo/hyperglycemia) trigger an immediate deterministic emergency warning to the member (*"Seek urgent emergency care now"*) **and** raise an immediate high-priority alert in the Clinician Triage Inbox.
3. **Contracts-First API & Event Design:** All REST endpoints live in `contracts/openapi/*.yaml` (OpenAPI 3.1) and all domain events live in `contracts/events/*.schema.json` (JSON Schema). TypeScript types, API clients, and Python Pydantic models are generated via `pnpm codegen`. Manual hand-typed API duplicates are forbidden; contract drift fails CI.
4. **Action Registry & 100% Action Parity:** Every mutation in the platform is registered as a named action (`/v1/actions/{object_type}/{action}`) with JSON Schema input validation, risk tier (`low`, `medium`, `high`), and RBAC policy rule. Every UI button/form maps to a registered action.
5. **Single Backend & Database Across Web and Mobile:** `apps/web` and `apps/mobile` share the exact same `apps/gateway-bff` and `apps/core-platform` APIs and Postgres database. Never build mobile-only backend routes or duplicate business rules in client code.
6. **Deny-by-Default Authorization & PostgreSQL RLS:** Every tenant/member-owned table enables PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`). Every request runs inside a DB transaction that executes `SET LOCAL app.tenant_id`, `SET LOCAL app.actor_id`, and `SET LOCAL app.actor_role`. Application code connects as `app_user` (never superuser); schema migrations run as `migration_user`.
7. **One Schema per Module (Modular Monolith):** Modules in `apps/core-platform` (`identity`, `tenant`, `clinical`, `nutrition`, `meal_plan`, `journal`, `triage`, `audit`, `outbox`) own distinct Postgres schemas. Cross-module reads/writes go strictly through exported module services or domain events—never by importing another module's repository.
8. **Transactional Outbox:** Every state change that emits an event inserts into `outbox.events` inside the **same database transaction** as the domain write. A dedicated background worker (`worker.ts`) relays outbox rows to NATS JetStream (`afyattude.{tenant_id}.{topic}`).
9. **Append-Only Immutable Audit Log:** Every login, record access (PHI read), mutation, AI draft generation, clinician approval/rejection, and data export/deletion writes a row to `audit.audit_log`. `app_user` has `INSERT` and `SELECT` privileges only—**never `UPDATE` or `DELETE`**.
10. **Idempotency on Every Write:** Every `POST`/`PUT`/`PATCH`/`DELETE` request accepts an `Idempotency-Key` header. Responses are cached in Redis/Postgres for 24 hours so offline mobile retries and double-taps never duplicate meal logs, approvals, or check-ins.

---

## 3. Locked Technology Stack

These choices are **LOCKED** across all phases to maximize delivery speed, type safety, and operational simplicity:

| Layer | Locked Technology | Rationale |
| :--- | :--- | :--- |
| **Monorepo & Build** | `pnpm 9.15` workspaces + `Turborepo` + `Node 22 LTS` | Single dependency graph, cached builds, shared `packages/*` across Web, Mobile, Website, and Backend. |
| **Public Website (`apps/website`)** | **Next.js 15** (App Router, Static/ISR, Tailwind CSS) | Fast SEO-friendly marketing site with clear CTAs to Web App Login and Android Play Store / APK download. |
| **Web App & BFF (`apps/web`)** | **Next.js 15** (App Router, React 19, Tailwind CSS, `shadcn/ui`, `Recharts`) | Unified responsive web app hosting Member Portal, Clinician Workspace, Admin Console, and BFF `/api/*` route handlers (`runtime = 'nodejs'`, SSE/WS proxy). |
| **Mobile App (`apps/mobile`)** | **React Native + Expo SDK 52** (Expo Router, `expo-camera` barcode/photo, `expo-sqlite`, `expo-secure-store`) | Single TypeScript codebase producing signed Android AAB (Play Store), direct Android APK fallback, and iOS builds, sharing `packages/api-client` and `packages/shared-types`. |
| **Core Backend (`apps/core-platform`)** | **NestJS 11 on Fastify** (TypeScript `strict: true`) + `worker.ts` entrypoint | High-throughput modular monolith holding all domain logic, deterministic calculators, action registry, outbox relay, and NATS consumers. |
| **AI Service (`apps/ai-service`)** | **Python 3.12 + FastAPI + Pydantic v2** (Phase 3) | Clean runtime for multimodal VLMs ("Snap & Verify"), Swahili/English NLP, AI Triage drafts, Coaching Copilot, and curated report narrative synthesis behind a zero-retention Model Gateway. |
| **Workflow Engine** | DB State Machine (Phases 1–2) → **Temporal** (Phase 3+) | Simple DB state machine gets onboarding approval and weekly check-ins live fast; Temporal handles durable 90-day schedules, missed-4-day alerts, and lab reminders in Phase 3. |
| **Primary Database** | **PostgreSQL 16 + `pgvector`** (via `pg` / `Drizzle ORM` or `Prisma` — **LOCKED: `Drizzle ORM` + raw SQL migrations**) | Explicit SQL migrations give full control over RLS policies, `NUMERIC` precision, check constraints, and `pgvector` embeddings for food matching & clinical notes. |
| **Cache & Idempotency** | **Redis 7 / Valkey** | Session store, idempotency key cache, USDA/OpenFoodFacts API response cache, rate limiting. |
| **Object Storage** | **S3-Compatible (MinIO locally; AWS S3 / Cloudflare R2 in prod)** | Stores meal photos, lab PDFs, consultation PDFs, APK artifacts (if self-hosted), and DPA export bundles via pre-signed URLs. |
| **Event Bus** | **NATS JetStream** | Lightweight, reliable pub/sub for outbox events, triage notifications, and SSE/WS fan-out. |
| **Authentication** | **Built-in `IdentityProvider` (Argon2id + EdDSA JWT + Refresh Sessions + SMTP Password Reset)**, pluggable for WorkOS/OIDC later | Zero external paid SaaS blocker on day one; full MFA/TOTP-ready and password recovery via email/SMTP. |
| **PDF Generation** | **Playwright / `@react-pdf/renderer`** inside Core Worker | Deterministic rendering of Consultation PDFs and Day-90 / Month-6 Clinical Transformation Reports. |

---

## 4. System Architecture & Request Flows

### 4.1 High-Level Deployment Topology

```mermaid
flowchart TB
    subgraph CLIENTS["Client Surfaces"]
        SITE["Public Website<br/>apps/website (Next.js 15)"]
        WEB["Web App (Member · Clinician · Admin)<br/>apps/web (Next.js 15 + BFF)"]
        MOB["Mobile App (Android / iOS)<br/>apps/mobile (Expo SDK 52 + SQLite)"]
    end

    subgraph CORE["Core Platform (apps/core-platform · NestJS 11 Fastify)"]
        ACT["Action Gateway & Parity Registry (/v1/actions/*)"]
        AUTH["Identity, Consent & Policy Guard"]
        DOM["Domain Modules: Onboarding · Clinical Math ·<br/>Nutrition · Households · Weekly Meal Plan · Journal"]
        WRK["worker.ts (Outbox Relay · NATS Consumers · PDF Renderer)"]
    end

    subgraph AI["AI Plane — Phase 3 (apps/ai-service · Python FastAPI)"]
        TRI["AI Triage Draft Engine + Red-Flag Screener"]
        COP["AI Coaching Copilot & Curated Report Writer"]
        VLM["Snap & Verify VLM + Text/Voice Parser"]
        MGW["Model Gateway (Zero-Retention LLM/VLM + Guardrails)"]
    end

    subgraph INFRA["Stateful Infrastructure"]
        PG[("PostgreSQL 16 + pgvector<br/>(RLS · Schema-per-Module · KFCT 2018)")]
        RD[("Redis / Valkey")]
        S3[("S3 / MinIO")]
        BUS[("NATS JetStream")]
        TMP[("Temporal (Phase 3+)")]
    end

    SITE -->|"Login / Download CTA"| WEB
    MOB -->|"HTTPS + Bearer JWT + Idempotency-Key"| WEB
    WEB -->|"Internal REST + Actor Context Headers"| ACT
    ACT --> AUTH --> DOM
    DOM --> PG & RD & S3
    WRK --> PG & BUS & S3
    CORE <-->|"Internal Service Token + Contracts"| AI
    AI --> MGW
    AI --> TMP
    BUS -.->|"SSE / WebSocket Notifications"| WEB
```

### 4.2 Request Lifecycle (Every Authenticated Request)
1. **Client → Gateway/BFF (`apps/web/src/app/api/**`):**
   - Web clients send an `httpOnly` session cookie; Mobile clients send `Authorization: Bearer <access_token>` plus `Idempotency-Key` on mutations.
2. **BFF Auth & Context Injection:**
   - BFF validates the token/session, checks account status (`pending_approval` users are restricted to allowed onboarding/status/educational read actions only), and forwards the request to `apps/core-platform` with signed internal headers (`X-Tenant-Id`, `X-Actor-Id`, `X-Actor-Role`, `X-Request-Id`).
3. **Core Platform Transaction + RLS + Policy:**
   - Fastify interceptor opens a Postgres transaction and executes:
     ```sql
     SELECT set_config('app.tenant_id', $1, true);
     SELECT set_config('app.actor_id', $2, true);
     SELECT set_config('app.actor_role', $3, true);
     ```
   - Policy Guard verifies role permission + resource ownership (e.g., member owns log OR member is in same household with sharing enabled OR clinician is assigned to member).
4. **Domain Execution + Audit + Outbox (Atomic):**
   - Domain service runs deterministic calculations, persists state, inserts an immutable row into `audit.audit_log`, and writes an event into `outbox.events` inside the **same Postgres transaction**.
5. **Async Relay & Live Notification:**
   - `worker.ts` polls/listens to `outbox.events`, validates JSON Schema, publishes to NATS JetStream, and updates SSE/push channels (e.g., notifying clinicians of new onboarding submissions or urgent triage flags).

---

## 5. Monorepo Setup & Local Infrastructure

### 5.1 Toolchain Versions (Pin These)
- **Node.js:** `22.12.0` (`.nvmrc`)
- **pnpm:** `9.15.0`
- **Python:** `3.12.x` (Phase 3 `apps/ai-service`, managed with `uv` or `poetry`)
- **Docker & Docker Compose:** v2.27+
- **Expo CLI / EAS CLI:** Latest compatible with Expo SDK 52

### 5.2 Target Repository Layout
```text
afyattude/
├── package.json                     # pnpm workspaces + turbo scripts
├── turbo.json
├── pnpm-workspace.yaml
├── .env.example
├── contracts/
│   ├── openapi/
│   │   ├── core.yaml                # Auth, onboarding, approvals, clinical, journal, admin
│   │   ├── nutrition.yaml           # Food search, KFCT/USDA/OFF, households, saved meals, weekly plans
│   │   └── ai.yaml                  # Triage drafts, coaching copilot, reports, snap & verify
│   └── events/
│       ├── member.onboarded.schema.json
│       ├── member.approved.schema.json
│       ├── meal.logged.schema.json
│       ├── triage.requested.schema.json
│       ├── triage.urgent_flagged.schema.json
│       ├── report.ready_for_review.schema.json
│       └── report.released.schema.json
├── packages/
│   ├── shared-types/                # Generated TS types from OpenAPI + JSON Schema
│   ├── api-client/                  # Isomorphic typed fetch client (Web + Mobile)
│   ├── clinical-math/               # Pure deterministic calculators (shared tests + backend)
│   └── ui-manifest/                 # Server-driven view specs & role workspace manifests
├── apps/
│   ├── website/                     # Next.js 15 public landing site (Phase 4)
│   ├── web/                         # Next.js 15 Web App + BFF (Member, Clinician, Admin)
│   ├── mobile/                      # Expo SDK 52 React Native App (Android + iOS)
│   ├── core-platform/               # NestJS 11 on Fastify + Drizzle + worker.ts
│   └── ai-service/                  # Python 3.12 FastAPI + Pydantic v2 (Phase 3)
├── infra/
│   ├── docker-compose.yml           # Postgres 16 + pgvector, Redis, MinIO, NATS, Mailpit, Temporal
│   ├── postgres/
│   │   └── init-roles.sql           # Creates migration_user and app_user roles
│   └── scripts/
│       ├── seed-kfct.ts             # Parses & seeds Kenya Food Composition Tables (2018)
│       └── parity-audit.ts          # CI check proving every UI action maps to registered API action
└── .github/
    └── workflows/
        └── ci.yml
```

### 5.3 `infra/docker-compose.yml`
```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    container_name: afyattude-postgres
    environment:
      POSTGRES_DB: afyattude
      POSTGRES_USER: migration_user
      POSTGRES_PASSWORD: dev_migration_password
    ports:
      - "5432:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./postgres/init-roles.sql:/docker-entrypoint-initdb.d/01-init-roles.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U migration_user -d afyattude"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: valkey/valkey:8-alpine
    container_name: afyattude-redis
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "valkey-cli", "ping"]
      interval: 5s
      retries: 5

  minio:
    image: minio/minio:latest
    container_name: afyattude-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: afyattude
      MINIO_ROOT_PASSWORD: afyattude_dev_password
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio_data:/data

  nats:
    image: nats:2.10-alpine
    container_name: afyattude-nats
    command: ["--jetstream", "--store_dir=/data", "-m", "8222"]
    ports:
      - "4222:4222"
      - "8222:8222"
    volumes:
      - nats_data:/data

  mailpit:
    image: axllent/mailpit:latest
    container_name: afyattude-mailpit
    ports:
      - "1025:1025"   # SMTP for local password recovery & alerts
      - "8025:8025"   # Web UI to inspect emails locally

volumes:
  pg_data:
  minio_data:
  nats_data:
```

`infra/postgres/init-roles.sql`:
```sql
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN PASSWORD 'dev_app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
```

---

## 6. Contracts-First Workflow & Action Parity

### 6.1 Codegen Pipeline (`pnpm codegen`)
Root `package.json` scripts:
```json
{
  "scripts": {
    "codegen": "pnpm codegen:ts && pnpm codegen:schemas",
    "codegen:ts": "openapi-typescript contracts/openapi/core.yaml -o packages/shared-types/src/core.d.ts && openapi-typescript contracts/openapi/nutrition.yaml -o packages/shared-types/src/nutrition.d.ts && openapi-typescript contracts/openapi/ai.yaml -o packages/shared-types/src/ai.d.ts",
    "codegen:schemas": "tsx infra/scripts/validate-event-schemas.ts",
    "parity:audit": "tsx infra/scripts/parity-audit.ts"
  }
}
```
- **Standard Error Envelope** (every endpoint, every phase):
  ```json
  {
    "error": {
      "code": "policy_denied | approval_required | member_pending_approval | validation_failed | not_found | conflict",
      "message": "Human-readable explanation",
      "trace_id": "req_01J..."
    }
  }
  ```
- **Standard Action Endpoint Pattern:**
  - `GET /v1/actions` — returns the caller's policy-filtered action catalog + JSON Schemas.
  - `POST /v1/actions/{object_type}/{action}` — single governed execution gate for all mutations across Web, Mobile, and AI agents.

### 6.2 Action Parity Matrix (Core Contract)
Every UI button/form in `apps/web` and `apps/mobile` declares a `data-action="{object_type}.{action}"` (or `actionId` prop). The CI script `infra/scripts/parity-audit.ts` scans all UI manifest definitions and components and verifies every referenced action exists in `apps/core-platform`'s Action Registry.

| Domain | Action IDs | Allowed Roles | Clinician Approval Gate? |
| :--- | :--- | :--- | :--- |
| **Auth & Profile** | `auth.register`, `auth.login`, `auth.request_password_reset`, `auth.reset_password`, `consent.record` | Public / Self | No |
| **Onboarding** | `onboarding.submit_baseline`, `scorecard.record_baseline`, `letter.lock_future_self` | Member | Triggers `pending_clinician_approval` |
| **Clinician Enrollment** | `enrollment.list_pending`, `enrollment.approve`, `enrollment.request_changes` | Clinician, Admin | Yes (Clinician action) |
| **Nutrition & Family** | `food.search`, `food.lookup_barcode`, `household.create`, `household.join`, `saved_meal.create`, `saved_meal.update`, `weekly_plan.upsert`, `weekly_plan.apply_template` | Member, Household Member | No |
| **Daily & Weekly Journal** | `meal_log.confirm_planned`, `meal_log.create_manual`, `meal_log.swap_planned`, `fasting.start`, `fasting.stop`, `journal.log_daily`, `checkin.submit_weekly`, `fertility.log_cycle` | Active Member | No (blocked if `pending_approval`) |
| **AI Triage & Coaching** | `triage.submit_request`, `triage.clinician_review`, `coach_draft.generate`, `coach_draft.approve_send` | Member (submit), Clinician (review/send) | **Mandatory** before member sees output |
| **Reports** | `report.generate_weekly`, `report.generate_monthly`, `report.clinician_approve_release`, `report.export_pdf` | System/Clinician | **Mandatory** before member sees report |
| **Clinician Controls** | `member.list_risk_flagged`, `member.update_protocol`, `lab_followup.schedule`, `consultation.export_pdf` | Clinician | No |
| **Admin** | `admin.user_upsert`, `admin.user_toggle_active`, `admin.food_upsert`, `admin.template_upsert`, `admin.audit_list`, `admin.consent_list` | Admin | No |
| **Kenya DPA** | `privacy.export_my_data`, `privacy.request_account_deletion` | Member, Admin | Soft-delete + 30-day anonymization |

---

## 7. Phase 1 — Kernel Core, Auth, Onboarding Approval Gate, Nutrition & Daily Journal

### 1.1 One-Sentence Goal
A user registers, gives Kenya DPA consent, completes onboarding (baseline profile, 7-marker risk scorecard with `mg/dL ↔ mmol/L` unit switching, meal track, weekly SMART goals, and Day-90 *Letter to Future Self*), waits in `pending_clinician_approval` until a clinician approves their enrollment, and then logs fasting windows, daily journal metrics, and meals using the unified KFCT (2018) + USDA + Open Food Facts food database—with every mutation audited and verified by Action Parity.

### 1.2 Phase 1 Scope
- **In Scope:**
  - Monorepo scaffold, Docker Compose infra, Contracts-first OpenAPI/JSON Schema codegen, Action Registry & Parity Audit.
  - Identity & RBAC: registration, Argon2id password hashing, EdDSA JWT + `httpOnly` cookie / Bearer sessions, password recovery via SMTP token, scoped roles (`member`, `clinician`, `coach`, `admin`).
  - Kenya DPA Consent Registry (versioned consent records).
  - Member Onboarding + **Post-Onboarding Clinician Enrollment Approval State Machine**.
  - Deterministic Clinical & Nutrition Engine (`packages/clinical-math`): BMI, WHtR, HOMA-IR, `mg/dL ↔ mmol/L` conversions, 7-Marker Risk Scorecard, fasting duration, net carbs/macros.
  - Tri-layer Food Database: KFCT (2018) internal seed + USDA FoodData Central REST client (cached) + Open Food Facts (`ke.openfoodfacts.org`) client.
  - Basic Daily Journal (<60s check-in), Fasting Timer (`14:10`, `16:8`, `18:6`, custom), Basic Manual Meal Logging, Letter to Future Self (locked until Day 90).
  - Clinician Enrollment Approval Queue screen + Member Portal screens in `apps/web`.
  - Append-only `audit.audit_log`, `outbox.events`, NATS relay worker (`worker.ts`).
- **Explicitly NOT in Phase 1:**
  - Family/household shared weekly meal scheduler (Phase 2).
  - Full Clinician Risk-Flagged Cohort Dashboard, Meal Audit Stream, Admin Console UI, and Expo Mobile App (Phase 2).
  - AI Triage, AI Coaching Copilot, Weekly/Monthly AI Reports, Snap & Verify VLM (Phase 3).
  - Public marketing website `apps/website` & Play Store/APK release (Phase 4).
  - Billing/payments (excluded).

### 1.3 Phase 1 Database Schema (PostgreSQL 16 + RLS)

Run migrations as `migration_user`. Grant `SELECT, INSERT, UPDATE, DELETE` (except `audit.audit_log`: `SELECT, INSERT` only) to `app_user`.

```sql
-- ============================================================
-- 001_extensions_and_schemas.sql
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS ltree;

CREATE SCHEMA IF NOT EXISTS tenant;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS clinical;
CREATE SCHEMA IF NOT EXISTS nutrition;
CREATE SCHEMA IF NOT EXISTS meal_plan;
CREATE SCHEMA IF NOT EXISTS journal;
CREATE SCHEMA IF NOT EXISTS triage;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS outbox;

-- Helper function for RLS
CREATE OR REPLACE FUNCTION tenant.current_tenant_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION identity.current_actor_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.actor_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION identity.current_actor_role() RETURNS TEXT AS $$
  SELECT NULLIF(current_setting('app.actor_role', true), '');
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- 002_tenancy_and_identity.sql
-- ============================================================
CREATE TABLE tenant.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  default_glucose_unit TEXT NOT NULL DEFAULT 'mmol_l' CHECK (default_glucose_unit IN ('mmol_l', 'mg_dl')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tenant.org_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  parent_id UUID REFERENCES tenant.org_units(id),
  path LTREE NOT NULL,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('institute', 'clinic', 'cohort')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_org_units_path ON tenant.org_units USING GIST (path);

CREATE TABLE identity.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  email TEXT NOT NULL,
  phone TEXT,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('member', 'clinician', 'coach', 'admin')),
  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'deactivated', 'deletion_pending', 'anonymized')),
  preferred_glucose_unit TEXT NOT NULL DEFAULT 'mmol_l' CHECK (preferred_glucose_unit IN ('mmol_l', 'mg_dl')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);

CREATE TABLE identity.password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE identity.consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('dpa_health_data', 'ai_draft_processing', 'fertility_tracking', 'terms_of_service')),
  policy_version TEXT NOT NULL,
  granted BOOLEAN NOT NULL,
  ip_address INET,
  user_agent TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 003_member_profiles_approval_and_clinical.sql
-- ============================================================
CREATE TABLE clinical.meal_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  code TEXT NOT NULL CHECK (code IN ('liberal', 'moderate', 'strict')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  default_daily_carb_max_g NUMERIC(6,2) NOT NULL,
  default_daily_protein_g NUMERIC(6,2) NOT NULL,
  default_fasting_protocol TEXT NOT NULL DEFAULT '16:8',
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);

CREATE TABLE clinical.member_profiles (
  user_id UUID PRIMARY KEY REFERENCES identity.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  org_unit_id UUID REFERENCES tenant.org_units(id),
  assigned_clinician_id UUID REFERENCES identity.users(id),
  enrollment_status TEXT NOT NULL DEFAULT 'onboarding_incomplete'
    CHECK (enrollment_status IN (
      'onboarding_incomplete',
      'pending_clinician_approval',
      'changes_requested',
      'approved_active',
      'paused'
    )),
  program_start_date DATE,
  day_90_unlock_date DATE,
  age INTEGER CHECK (age BETWEEN 13 AND 120),
  biological_sex TEXT CHECK (biological_sex IN ('female', 'male', 'other')),
  height_cm NUMERIC(5,2) NOT NULL,
  baseline_weight_kg NUMERIC(5,2) NOT NULL,
  baseline_waist_cm NUMERIC(5,2) NOT NULL,
  medical_conditions TEXT[] NOT NULL DEFAULT '{}',
  medications_supplements JSONB NOT NULL DEFAULT '[]',
  support_system TEXT,
  fertility_module_enabled BOOLEAN NOT NULL DEFAULT false,
  selected_track_code TEXT NOT NULL DEFAULT 'moderate' CHECK (selected_track_code IN ('liberal', 'moderate', 'strict')),
  custom_carb_target_g NUMERIC(6,2),
  custom_protein_target_g NUMERIC(6,2),
  custom_fasting_protocol TEXT,
  weekly_smart_goals JSONB NOT NULL DEFAULT '[]',
  clinician_review_notes TEXT,
  approved_by UUID REFERENCES identity.users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clinical.scorecard_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  marker_code TEXT NOT NULL CHECK (marker_code IN (
    'waist_circumference', 'blood_pressure', 'fasting_blood_sugar',
    'hba1c', 'fasting_insulin', 'triglycerides', 'hdl'
  )),
  biological_sex TEXT NOT NULL DEFAULT 'all' CHECK (biological_sex IN ('all', 'female', 'male')),
  unit TEXT NOT NULL,
  low_risk_rule JSONB NOT NULL,
  moderate_risk_rule JSONB NOT NULL,
  highest_risk_rule JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (tenant_id, marker_code, biological_sex, version)
);

CREATE TABLE clinical.biomarker_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('baseline', 'day_30', 'day_60', 'day_90', 'month_6', 'adhoc')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  weight_kg NUMERIC(5,2),
  waist_cm NUMERIC(5,2),
  systolic_bp INTEGER,
  diastolic_bp INTEGER,
  fasting_glucose_mmol NUMERIC(6,3),     -- Canonical SI storage; converted for mg/dL views
  hba1c_percent NUMERIC(4,2),
  fasting_insulin_uiu_ml NUMERIC(6,2),
  triglycerides_mmol NUMERIC(6,3),
  hdl_mmol NUMERIC(6,3),
  -- Deterministic computed fields (written exclusively by server calculator)
  computed_bmi NUMERIC(5,2),
  computed_whtr NUMERIC(5,3),
  computed_homa_ir NUMERIC(6,2),
  risk_bands JSONB NOT NULL DEFAULT '{}', -- { marker_code: 'low' | 'moderate' | 'highest' }
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clinical.future_self_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL UNIQUE REFERENCES identity.users(id) ON DELETE CASCADE,
  letter_text TEXT,
  audio_object_key TEXT,
  unlock_date DATE NOT NULL,
  is_unlocked BOOLEAN NOT NULL DEFAULT false,
  revisited_month_6_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 004_nutrition_and_daily_journal.sql
-- ============================================================
CREATE TABLE nutrition.foods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenant.tenants(id), -- NULL = global shared KFCT/USDA/OFF row; non-null = admin custom food
  source TEXT NOT NULL CHECK (source IN ('kfct_2018', 'usda_fdc', 'open_food_facts', 'admin_custom')),
  external_id TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  local_names TEXT[] NOT NULL DEFAULT '{}',       -- e.g. {'sukuma wiki', 'collard greens'}
  category TEXT NOT NULL,
  afyattude_group TEXT NOT NULL DEFAULT 'approved'
    CHECK (afyattude_group IN ('approved', 'moderate_limit', 'avoid')),
  serving_unit TEXT NOT NULL DEFAULT '100g',
  serving_grams NUMERIC(8,2) NOT NULL DEFAULT 100,
  household_measure TEXT,                         -- e.g. '1 cup cooked (180g)'
  kcal_per_100g NUMERIC(8,2) NOT NULL,
  carbs_g_per_100g NUMERIC(8,2) NOT NULL,
  fiber_g_per_100g NUMERIC(8,2) NOT NULL DEFAULT 0,
  net_carbs_g_per_100g NUMERIC(8,2) GENERATED ALWAYS AS (GREATEST(carbs_g_per_100g - fiber_g_per_100g, 0)) STORED,
  protein_g_per_100g NUMERIC(8,2) NOT NULL,
  fat_g_per_100g NUMERIC(8,2) NOT NULL,
  sugar_g_per_100g NUMERIC(8,2) NOT NULL DEFAULT 0,
  glycemic_index INTEGER,
  is_verified BOOLEAN NOT NULL DEFAULT true,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(name, '') || ' ' || array_to_string(local_names, ' '))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_foods_search ON nutrition.foods USING GIN (search_vector);
CREATE INDEX idx_foods_barcode ON nutrition.foods (barcode) WHERE barcode IS NOT NULL;

CREATE TABLE journal.fasting_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  protocol TEXT NOT NULL DEFAULT '16:8',
  target_hours NUMERIC(4,1) NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  computed_duration_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE journal.daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  fasting_glucose_mmol NUMERIC(6,3),
  post_meal_glucose_mmol NUMERIC(6,3),
  weight_kg NUMERIC(5,2),
  waist_cm NUMERIC(5,2),
  movement_minutes INTEGER NOT NULL DEFAULT 0,
  movement_type TEXT,
  steps_count INTEGER NOT NULL DEFAULT 0,
  hydration_cups INTEGER NOT NULL DEFAULT 0,
  sleep_hours NUMERIC(4,2),
  sleep_quality INTEGER CHECK (sleep_quality BETWEEN 1 AND 5),
  energy_level INTEGER CHECK (energy_level BETWEEN 1 AND 10),
  stress_level INTEGER CHECK (stress_level BETWEEN 1 AND 10),
  coping_strategies TEXT[] NOT NULL DEFAULT '{}',
  digestive_notes TEXT,
  symptoms_noticed TEXT[] NOT NULL DEFAULT '{}',
  reflection_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, log_date)
);

CREATE TABLE journal.meal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2')),
  logging_method TEXT NOT NULL CHECK (logging_method IN ('manual', 'saved_meal', 'weekly_plan_confirm', 'weekly_plan_swap', 'barcode', 'typed_text', 'snap_verify')),
  saved_meal_id UUID,
  weekly_slot_id UUID,
  title TEXT NOT NULL,
  items_snapshot JSONB NOT NULL,                  -- [{food_id, name, grams, household_qty, kcal, carbs_g, fiber_g, net_carbs_g, protein_g, fat_g}]
  total_kcal NUMERIC(8,2) NOT NULL,
  total_carbs_g NUMERIC(8,2) NOT NULL,
  total_fiber_g NUMERIC(8,2) NOT NULL,
  total_net_carbs_g NUMERIC(8,2) NOT NULL,
  total_protein_g NUMERIC(8,2) NOT NULL,
  total_fat_g NUMERIC(8,2) NOT NULL,
  photo_object_key TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 005_audit_and_outbox.sql
-- ============================================================
CREATE TABLE audit.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  actor_id UUID,
  actor_role TEXT,
  action_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'deny')),
  request_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
REVOKE UPDATE, DELETE ON audit.audit_log FROM app_user;

CREATE TABLE outbox.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  topic TEXT NOT NULL,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_unpublished ON outbox.events (created_at) WHERE published_at IS NULL;

-- ============================================================
-- 006_rls_policies.sql
-- ============================================================
ALTER TABLE clinical.member_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.member_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY member_profiles_isolation ON clinical.member_profiles
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      user_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.daily_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY daily_logs_isolation ON journal.daily_logs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );
-- Apply identical tenant + member/clinician RLS pattern to biomarker_assessments,
-- future_self_letters, fasting_sessions, meal_logs, and consent_records.
```

### 1.4 Deterministic Clinical & Nutrition Engine (`packages/clinical-math`)
Every formula below must live in pure, side-effect-free TypeScript functions with 100% unit-test coverage:

1. **Unit Conversions (`mg/dL ↔ mmol/L`):**
   - Glucose: `mmol/L = mg/dL / 18.0182`, `mg/dL = mmol/L * 18.0182`
   - Triglycerides: `mmol/L = mg/dL / 88.57`, `mg/dL = mmol/L * 88.57`
   - HDL Cholesterol: `mmol/L = mg/dL / 38.67`, `mg/dL = mmol/L * 38.67`
2. **Body Mass Index (BMI):**
   $$\text{BMI} = \frac{\text{weight\_kg}}{(\text{height\_cm} / 100)^2}$$
3. **Waist-to-Height Ratio (WHtR):**
   $$\text{WHtR} = \frac{\text{waist\_cm}}{\text{height\_cm}} \quad (\text{Target: } < 0.50)$$
4. **HOMA-IR (Homeostatic Model Assessment of Insulin Resistance):**
   $$\text{HOMA-IR} = \frac{\text{Fasting Glucose [mg/dL]} \times \text{Fasting Insulin [}\mu\text{IU/mL]}}{405} = \frac{\text{Fasting Glucose [mmol/L]} \times \text{Fasting Insulin [}\mu\text{IU/mL]}}{22.5}$$
5. **7-Marker Risk Scorecard (`clinical.scorecard_thresholds`):**
   Evaluates all 7 markers (`waist_circumference`, `blood_pressure`, `fasting_blood_sugar`, `hba1c`, `fasting_insulin`, `triglycerides`, `hdl`) against versioned, sex-aware thresholds stored in `clinical.scorecard_thresholds` (default reference cutoffs seeded at boot and configurable by the Medical Director):
   - Outputs `{ marker: 'low' | 'moderate' | 'highest' }` plus overall summary count.
6. **Nutrition & Net Carbs:**
   - For any food item with `grams`: `nutrient = (per_100g * grams) / 100`.
   - `net_carbs_g = max(total_carbs_g - total_fiber_g, 0)`.

### 1.5 Post-Onboarding Clinician Approval Gate
```mermaid
stateDiagram-v2
    [*] --> onboarding_incomplete: Register + DPA Consent
    onboarding_incomplete --> pending_clinician_approval: Submit Baseline + 7-Marker Scorecard + Letter
    pending_clinician_approval --> approved_active: Clinician Approves (sets track & targets)
    pending_clinician_approval --> changes_requested: Clinician Requests Clarification
    changes_requested --> pending_clinician_approval: Member Resubmits Baseline
    approved_active --> paused: Clinician / Admin Pauses
    paused --> approved_active: Clinician Reactivates
```
- While in `pending_clinician_approval`:
  - Member sees a calm **"Awaiting Clinician Review"** screen showing their submitted baseline, 7-marker scorecard, and educational *Insulin IQ Method* overview.
  - All daily logging, meal logging, and triage submission endpoints enforce `enrollment_status = 'approved_active'` (returning `403 member_pending_approval` otherwise).
  - Clinicians receive an immediate inbox notification (`member.onboarded` event) to review and approve.

### 1.6 Phase 1 Build Order & Exit Test
1. **Build Order:** M0 Monorepo + Docker Compose + Contracts → M1 Core Auth + Password Reset + Consent → M2 Onboarding + Deterministic Calculators + Scorecard → M3 Clinician Enrollment Approval Queue → M4 Tri-Layer Food DB (KFCT 2018 seed + USDA + Open Food Facts) → M5 Basic Daily Journal + Fasting Timer + Letter Lock → M6 Web Member & Clinician Portal + Parity Audit.
2. **Phase 1 Exit Test (Mandatory CI + Manual Walkthrough):**
   - Register member → record DPA consent → submit baseline in `mmol/L` (verify automatic `mg/dL` toggle matches deterministic math) → lock Letter to Future Self → verify member receives `403 member_pending_approval` if attempting to log a meal.
   - Clinician logs in → views pending enrollment → approves member & assigns `strict` track → member logs in → starts `16:8` fast → searches `"sukuma wiki"` (KFCT) and logs a meal → logs daily journal entry.
   - Verify RLS blocks member A from reading member B's logs, verify `audit.audit_log` recorded every read/write/approval, and run `pnpm parity:audit` with zero failures.

---

## 8. Phase 2 — Family Saved Meals, Weekly Meal Scheduler, Clinician Workspace, Admin Console & Mobile App

### 2.1 One-Sentence Goal
Families/households create shared saved meals and weekly meal schedules (set once, confirm or swap in 1 tap daily), members complete auto-pre-filled weekly check-ins and track progress across Web and the Expo Mobile App (with barcode scanning and offline queue), clinicians use the full risk-flagged Cohort Workspace, and admins manage accounts, food entries, templates, audits, and consents.

### 2.2 Phase 2 Scope
- **In Scope:**
  - **Family / Household Meal System:** Create/join households, share saved meals/custom recipes, and share weekly meal schedules (`Mon–Sun`, `breakfast/lunch/dinner/snack_1/snack_2`).
  - **Set-Once, Confirm-Daily Meal Workflow:** Pre-populates Today's Planned Meals from the active weekly schedule; members 1-tap **Confirm** or **Swap** (without re-entering recipes daily).
  - **4 Meal Logging Methods Active:** Manual search, Favorites/Saved Recipes (personal + family), Barcode Scanner (Open Food Facts + KFCT/USDA fallback), and Typed Text entry.
  - **Automated Weekly Check-Ins & 12 Weekly Educational Themes:** Pre-fills weight, waist, average fasting glucose, true average daily carb intake (`g/day`), and average steps from daily logs; renders Week 1–12 Afyattude curriculum cards + milestone badges.
  - **Member Progress Charts:** Longitudinal charts for fasting glucose, WHtR, BMI, HOMA-IR, and daily net carbs.
  - **Full Clinician Workspace (`apps/web`):**
    - Risk-Flag Prioritisation Inbox (rising fasting glucose trend, `>= 4` missed daily check-ins in 7 days, severe symptoms, stress `>= 8`, Day 30/60/90 lab re-tests due within 7 days).
    - Member Wellness Longitudinal View (multi-series overlay: WHtR, weight, fasting glucose, HOMA-IR, carb intake, fasting hours, sleep).
    - Meal Audit Stream (chronological view of confirmed/logged meals and Afyattude food-group alignment).
    - Protocol & Plan Controls (switch `liberal / moderate / strict`, custom carb/protein/fasting targets, schedule lab follow-ups, generate Consultation PDF).
  - **Full Admin Console (`apps/web`):**
    - User account CRUD (add, edit, deactivate, trigger password reset).
    - Food Database manager (add custom Kenyan foods, edit local names/macros/Afyattude groups).
    - Meal Track & Meal Plan Template manager (publish weekly templates members/families can clone in 1 tap).
    - Platform Overview metrics, Audit Log viewer, and Member Consent viewer.
  - **Expo Mobile App (`apps/mobile`):**
    - Full feature parity with Web Member Portal, camera barcode scanner, local `expo-sqlite` offline queue with UUID `Idempotency-Key` sync on reconnect.
- **Explicitly NOT in Phase 2:** AI Triage Assistant, AI Coaching Copilot drafts, AI Weekly/Monthly narrative reports, and Photo "Snap & Verify" VLM (Phase 3).

### 2.3 Phase 2 Database Additions (Family Households, Saved Meals & Weekly Scheduler)

```sql
-- ============================================================
-- 007_households_saved_meals_and_weekly_plans.sql
-- ============================================================
CREATE TABLE nutrition.households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  name TEXT NOT NULL,                             -- e.g. 'Mwangi Family'
  invite_code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE nutrition.household_members (
  household_id UUID NOT NULL REFERENCES nutrition.households(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  share_saved_meals BOOLEAN NOT NULL DEFAULT true,
  share_weekly_schedule BOOLEAN NOT NULL DEFAULT true,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE nutrition.saved_meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  owner_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES nutrition.households(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'family', 'admin_template')),
  name TEXT NOT NULL,                             -- e.g. '2 Boiled Eggs + Avocado + Sukuma Wiki'
  description TEXT,
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  -- Deterministic precomputed totals for 1 standard serving (recomputed on item edit)
  serving_kcal NUMERIC(8,2) NOT NULL,
  serving_carbs_g NUMERIC(8,2) NOT NULL,
  serving_fiber_g NUMERIC(8,2) NOT NULL,
  serving_net_carbs_g NUMERIC(8,2) NOT NULL,
  serving_protein_g NUMERIC(8,2) NOT NULL,
  serving_fat_g NUMERIC(8,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE nutrition.saved_meal_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saved_meal_id UUID NOT NULL REFERENCES nutrition.saved_meals(id) ON DELETE CASCADE,
  food_id UUID NOT NULL REFERENCES nutrition.foods(id),
  grams NUMERIC(8,2) NOT NULL CHECK (grams > 0),
  household_qty_label TEXT                        -- e.g. '1.5 cups' or '2 pieces'
);

CREATE TABLE meal_plan.weekly_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  owner_user_id UUID REFERENCES identity.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES nutrition.households(id) ON DELETE CASCADE,
  track_code TEXT CHECK (track_code IN ('liberal', 'moderate', 'strict')),
  is_admin_template BOOLEAN NOT NULL DEFAULT false,
  name TEXT NOT NULL,                             -- e.g. 'Family Week A — Moderate Kenyan'
  is_active BOOLEAN NOT NULL DEFAULT true,
  auto_rollover BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (owner_user_id IS NOT NULL OR household_id IS NOT NULL OR is_admin_template = true)
);

CREATE TABLE meal_plan.schedule_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES meal_plan.weekly_schedules(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7), -- 1=Mon .. 7=Sun
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2')),
  saved_meal_id UUID REFERENCES nutrition.saved_meals(id) ON DELETE SET NULL,
  custom_food_id UUID REFERENCES nutrition.foods(id) ON DELETE SET NULL,
  portion_multiplier NUMERIC(5,2) NOT NULL DEFAULT 1.0 CHECK (portion_multiplier > 0),
  notes TEXT,
  UNIQUE (schedule_id, day_of_week, meal_slot)
);

-- ============================================================
-- 008_weekly_checkins_themes_and_lab_followups.sql
-- ============================================================
CREATE TABLE journal.weekly_themes (
  week_number SMALLINT PRIMARY KEY CHECK (week_number BETWEEN 1 AND 12),
  stage_name TEXT NOT NULL CHECK (stage_name IN ('Discovery', 'Commitment', 'Level Up', 'Optimise', 'Freedom')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  reflection_prompt TEXT NOT NULL,
  daily_affirmation TEXT NOT NULL
);

CREATE TABLE journal.weekly_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 52),
  week_start_date DATE NOT NULL,
  -- Server-computed pre-filled metrics
  prefilled_weight_kg NUMERIC(5,2),
  prefilled_waist_cm NUMERIC(5,2),
  prefilled_avg_fasting_glucose_mmol NUMERIC(6,3),
  prefilled_avg_daily_net_carbs_g NUMERIC(7,2),
  prefilled_avg_daily_steps INTEGER,
  -- Member-confirmed/edited values & reflections
  confirmed_weight_kg NUMERIC(5,2),
  confirmed_waist_cm NUMERIC(5,2),
  wins TEXT,
  challenges TEXT,
  next_week_adjustments TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, week_number)
);

CREATE TABLE clinical.lab_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  clinician_id UUID NOT NULL REFERENCES identity.users(id),
  milestone TEXT NOT NULL CHECK (milestone IN ('day_30', 'day_60', 'day_90', 'month_6', 'custom')),
  due_date DATE NOT NULL,
  ordered_markers TEXT[] NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'overdue')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS for Family Saved Meals & Weekly Schedules
ALTER TABLE nutrition.saved_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition.saved_meals FORCE ROW LEVEL SECURITY;
CREATE POLICY saved_meals_isolation ON nutrition.saved_meals
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      scope = 'admin_template'
      OR owner_user_id = identity.current_actor_id()
      OR (
        scope = 'family'
        AND EXISTS (
          SELECT 1 FROM nutrition.household_members hm
          WHERE hm.household_id = nutrition.saved_meals.household_id
            AND hm.user_id = identity.current_actor_id()
            AND hm.share_saved_meals = true
        )
      )
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE meal_plan.weekly_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_plan.weekly_schedules FORCE ROW LEVEL SECURITY;
CREATE POLICY weekly_schedules_isolation ON meal_plan.weekly_schedules
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      is_admin_template = true
      OR owner_user_id = identity.current_actor_id()
      OR EXISTS (
        SELECT 1 FROM nutrition.household_members hm
        WHERE hm.household_id = meal_plan.weekly_schedules.household_id
          AND hm.user_id = identity.current_actor_id()
          AND hm.share_weekly_schedule = true
      )
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );
```

### 2.4 Family Weekly Meal Schedule & Daily 1-Tap Confirm/Swap Flow
```mermaid
sequenceDiagram
    autonumber
    participant M1 as Family Member A (Creator)
    participant API as Core Platform
    participant M2 as Family Member B (Spouse/Member)
    participant DB as PostgreSQL

    M1->>API: POST /v1/actions/household/create ("Mwangi Family")
    M1->>API: POST /v1/actions/saved_meal/create (scope: "family", items: [Eggs, Avocado, Sukuma])
    M1->>API: POST /v1/actions/weekly_plan/upsert (Mon-Sun slots -> saved_meal_ids)
    M2->>API: POST /v1/actions/household/join (invite_code)
    Note over M2,DB: Next Morning — Member B opens Daily Journal (Web or Mobile)
    M2->>API: GET /v1/journal/today
    API->>DB: Resolve active household/personal weekly_schedule for day_of_week
    API-->>M2: Today's Planned Meals (status: "unconfirmed") + 1-Tap Confirm / Swap buttons
    M2->>API: POST /v1/actions/meal_log/confirm_planned (weekly_slot_id, portion_multiplier: 1.0)
    API->>DB: Insert meal_logs snapshot + deterministic macros + audit + outbox
```
- **Swap Rule:** If Member B eats something else (e.g., swaps Tuesday Dinner to another family saved meal or searches KFCT), `meal_log.swap_planned` logs the actual meal for that day **without overwriting the shared family weekly schedule**, unless they explicitly check *"Save this swap to our weekly schedule"*.

### 2.5 Mobile App Offline Architecture (`apps/mobile`)
- Uses `expo-sqlite` local database mirroring: `foods_cache`, `saved_meals_cache`, `weekly_schedule_cache`, and `pending_mutations_queue (idempotency_key, action_id, payload_json, created_at, sync_status)`.
- When offline:
  - Fasting timer runs locally using device UTC timestamps.
  - Member can confirm planned meals, log saved meals, or record daily check-in metrics locally.
  - On network reconnect (`NetInfo`), a background sync worker drains `pending_mutations_queue` sequentially using each row's UUID `Idempotency-Key`, guaranteeing zero duplicate meal logs or check-ins.

### 2.6 Phase 2 Exit Test
1. Member A creates a family household, builds 2 family saved meals from KFCT/USDA foods, and assigns a 7-day weekly meal schedule (or clones an Admin Meal Plan Template).
2. Member B joins the household via invite code on `apps/mobile`, views Today's Planned Meals, **1-tap Confirms** Breakfast offline, reconnects to network, and verifies Breakfast appears once in both Mobile and Web Meal Audit Stream (idempotency verified).
3. Member B **Swaps** Lunch via barcode scan (Open Food Facts), submits an auto-pre-filled Weekly Check-In, and verifies averages match deterministic calculations.
4. Clinician opens `apps/web` Clinician Workspace, verifies risk-flagged prioritization, views the multi-series Member Wellness chart, switches Member B's meal track, schedules a Day-30 lab follow-up, and exports a Consultation PDF.
5. Admin creates a custom Kenyan food item, creates a meal plan template, and verifies the append-only Audit Log and Consent viewer.

---

## 9. Phase 3 — AI Triage Assistant, Coaching Copilot, Curated Reports, Snap & Verify & Kenya DPA Exports

### 3.1 One-Sentence Goal
Members submit symptom triage requests, log meals via "Snap & Verify" photos or natural English/Swahili text, optionally correlate PCOS/fertility cycles, and receive curated weekly/monthly progress reports—while **every AI triage output, proposed prescription/recommendation, coaching draft, and progress report is held for mandatory clinician confirmation before reaching the member**, and members gain full Kenya DPA (2019) export and deletion rights.

### 3.2 Phase 3 Scope
- **In Scope:**
  - **Python AI Service (`apps/ai-service` — FastAPI + Pydantic v2)** + **Model Gateway** (zero-retention BAA/private model routing, `untrusted_external_input` prompt-injection tagging, token budgets).
  - **Temporal Workflows:** Automated weekly report generation (every Sunday night), monthly report generation (Day 30/60/90), missed-4-day inactivity escalation, lab follow-up reminders, and Day-90 *Letter to Future Self* unlock.
  - **AI Triage Assistant (Strict Clinician Gate):**
    - Deterministic red-flag pre-screener runs *before* the LLM (e.g., chest pain, shortness of breath, fainting, severe dizziness, suicidal ideation, fasting glucose `< 3.0 mmol/L` or `> 16.7 mmol/L`, BP `>= 180/120 mmHg`).
    - If urgent red flags match: member immediately sees a deterministic urgent-care banner (*"Urgent warning signs detected — please seek immediate emergency medical attention"*), and `triage.urgent_flagged` fires an immediate high-priority alert to clinicians.
    - Every AI first-level triage response and any proposed recommendation/prescription is stored as `status = 'pending_clinician_review'`. **Nothing AI-generated is released to the member until the clinician confirms, edits, or rejects it.**
  - **AI Coaching Copilot (Clinician Workspace):** Generates weekly check-in feedback drafts, culturally grounded Kenyan meal swaps (*ugali/white rice → millet/cauliflower/nduma*), and pre-visit clinician summaries with a **Verification Diff UI** linking claims to actual member logs.
  - **Curated Weekly & Monthly Progress Reports:**
    - Step 1 (Deterministic): Core Platform computes exact metrics (fasting window adherence, glucose trend delta, waist/weight change, avg daily net carbs, sleep, energy, stress, check-in completion rate).
    - Step 2 (AI Narrative): `apps/ai-service` writes supportive narrative + suggested focus areas using *only* the locked pre-computed JSON figures.
    - Step 3 (Clinician Gate): Held in Clinician **Report Review** queue until clinician approves release to the member.
  - **AI "Snap & Verify" Meal Logging & Swahili/English Text Parsing:**
    - Multimodal VLM identifies plate/bowl items and volume ranges → matches deterministically to KFCT/USDA/OFF → asks max **1–2 clarifying quick-taps** (hidden oil, sugar, honey, milk) → member reviews and confirms editable breakdown.
  - **Optional PCOS & Fertility Module:** Cycle day, cycle regularity, ovulation indicators, BBT, and PCOS symptoms overlaid on metabolic timelines.
  - **Kenya DPA (2019) Data Export & Deletion:** Self-service JSON + PDF archive download via S3 pre-signed URL, and verified deletion/anonymization workflow preserving anonymized/legal audit integrity.

### 3.3 Phase 3 Database Additions (AI Triage, Reports, Fertility & DPA Requests)

```sql
-- ============================================================
-- 009_ai_triage_coaching_and_reports.sql
-- ============================================================
CREATE TABLE triage.triage_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  symptoms_text TEXT NOT NULL,
  structured_vitals JSONB NOT NULL DEFAULT '{}',  -- latest glucose, BP, temp if provided
  is_urgent_red_flag BOOLEAN NOT NULL DEFAULT false,
  red_flag_reasons TEXT[] NOT NULL DEFAULT '{}',
  -- AI Draft (NEVER directly visible to member until clinician_status = 'confirmed' or 'edited_confirmed')
  ai_draft_assessment TEXT,
  ai_draft_recommendations TEXT,
  ai_draft_proposed_prescription TEXT,
  ai_model_id TEXT,
  -- Clinician Gate
  clinician_status TEXT NOT NULL DEFAULT 'pending_clinician_review'
    CHECK (clinician_status IN ('pending_clinician_review', 'confirmed', 'edited_confirmed', 'rejected')),
  clinician_id UUID REFERENCES identity.users(id),
  final_member_response TEXT,
  final_prescription_note TEXT,
  clinician_internal_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE triage.coaching_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  draft_type TEXT NOT NULL CHECK (draft_type IN ('weekly_feedback', 'kenyan_meal_swap', 'pre_visit_summary')),
  evidence_refs JSONB NOT NULL DEFAULT '[]',       -- [{log_id, date, metric}]
  ai_draft_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved_sent', 'discarded')),
  reviewed_by UUID REFERENCES identity.users(id),
  final_sent_text TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clinical.progress_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  report_period TEXT NOT NULL CHECK (report_period IN ('weekly', 'monthly', 'day_90', 'month_6')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  -- Deterministic computed summary JSON (immutable source of truth for numbers)
  computed_metrics JSONB NOT NULL,
  -- AI-written narrative around computed_metrics
  ai_narrative_draft TEXT NOT NULL,
  -- Clinician Release Gate
  review_status TEXT NOT NULL DEFAULT 'pending_clinician_review'
    CHECK (review_status IN ('pending_clinician_review', 'approved_released', 'rejected')),
  reviewed_by UUID REFERENCES identity.users(id),
  final_narrative TEXT,
  pdf_object_key TEXT,
  released_to_member_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE journal.fertility_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  member_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  cycle_day INTEGER CHECK (cycle_day BETWEEN 1 AND 180),
  menstrual_flow TEXT CHECK (menstrual_flow IN ('none', 'spotting', 'light', 'medium', 'heavy')),
  ovulation_indicator TEXT CHECK (ovulation_indicator IN ('none', 'lh_surge', 'cervical_mucus', 'confirmed')),
  basal_body_temp_c NUMERIC(4,2) CHECK (basal_body_temp_c BETWEEN 34.0 AND 41.0),
  pcos_symptoms TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, log_date)
);

CREATE TABLE identity.privacy_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id),
  user_id UUID NOT NULL REFERENCES identity.users(id),
  request_type TEXT NOT NULL CHECK (request_type IN ('data_export', 'account_deletion')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  export_object_key TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS for Triage, Reports, Fertility & Privacy Requests
ALTER TABLE triage.triage_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE triage.triage_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY triage_requests_isolation ON triage.triage_requests
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE clinical.progress_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.progress_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY progress_reports_isolation ON clinical.progress_reports
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      (member_id = identity.current_actor_id() AND review_status = 'approved_released')
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );

ALTER TABLE journal.fertility_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal.fertility_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY fertility_logs_isolation ON journal.fertility_logs
  USING (
    tenant_id = tenant.current_tenant_id()
    AND (
      member_id = identity.current_actor_id()
      OR identity.current_actor_role() IN ('clinician', 'coach', 'admin')
    )
  );
```

### 3.4 AI Triage & Curated Report Safety Flow
```mermaid
flowchart TB
    M["Member Submits Symptoms (Web / Mobile)"] --> RF["Deterministic Red-Flag Screener"]
    RF -->|"Critical Vitals or Emergency Symptom"| URG["Immediate Member Emergency Banner +<br/>Urgent Clinician Push/SSE Alert"]
    RF -->|"Non-Emergency or Post-Flag"| AI["apps/ai-service (Python)<br/>Drafts Assessment + Recommendations"]
    AI --> HOLD["Stored in triage.triage_requests<br/>status = pending_clinician_review<br/>(HIDDEN from Member)"]
    HOLD --> INBOX["Clinician Triage Inbox"]
    INBOX -->|"Confirm / Edit & Confirm"| REL["final_member_response Released to Member + Audited"]
    INBOX -->|"Reject / Request Visit"| REJ["Clinician Sends Safe Redirect Message"]
```

### 3.5 AI "Snap & Verify" Photo Pipeline
1. Client uploads food photo directly to MinIO/S3 via pre-signed `PUT` URL (`max 8 MB`, JPEG/PNG/WebP).
2. `apps/core-platform` passes the object key to `apps/ai-service` (`/internal/v1/vision/analyze-meal`).
3. VLM returns candidate foods + estimated household units (`"1.5 cups millet uji"`, `"2 boiled eggs"`).
4. **Database Grounding:** Core Platform queries `nutrition.foods` (KFCT/USDA/OFF) via full-text + `pgvector` semantic similarity and binds each detected item to real database rows—never inventing nutrition numbers.
5. **1–2 Clarifying Quick-Taps:** Client displays detected items + confidence badges + at most 2 toggles (e.g., *"Added sugar or honey?"*, *"Cooked with oil/butter/ghee?"*).
6. Member edits quantities if needed and taps **Confirm** → writes `journal.meal_logs` (`logging_method = 'snap_verify'`).

### 3.6 Phase 3 Exit Test
1. **Safety Gate Proof:** Member submits a triage request describing high fasting glucose (`17.2 mmol/L`) and dizziness. Verify:
   - Member immediately receives the deterministic urgent-care notice.
   - Clinician receives an urgent SSE/inbox notification immediately.
   - Member polling `GET /v1/triage/my-requests` sees `status: "pending_clinician_review"` and **null** `final_member_response` (AI draft is never leaked).
   - Clinician edits and confirms the draft → Member now receives `final_member_response` and `audit.audit_log` records the confirmation.
2. **Curated Report Proof:** Temporal triggers weekly report generation → verify numbers in `computed_metrics` match fixed formulas → verify report stays hidden from member until clinician clicks **Approve & Release**.
3. **Snap & Verify Proof:** Upload a meal photo → verify editable breakdown with KFCT/USDA food rows + clarifying quick-tap → confirm saves exact deterministic macros.
4. **Kenya DPA Proof:** Member triggers `privacy.export_my_data` → downloads ZIP (JSON + PDF); triggers `privacy.request_account_deletion` → verifies PII anonymization and audit log retention.

---

## 10. Phase 4 — Public Next.js Website, Android Play Store / APK Release & Production Hardening

### 4.1 One-Sentence Goal
Launch the public Next.js marketing website (`apps/website`), distribute the signed Android app via Google Play Store and direct APK fallback, harden backups/observability/security, and deploy Afyattude cleanly to production.

### 4.2 Public Website Specification (`apps/website` — Next.js 15)
Built in Next.js 15 App Router + Tailwind CSS, sharing brand tokens with `apps/web`:
1. **Home (`/`):** Introduction to Afyattude, value proposition (90-day insulin resistance reversal + fertility/metabolic wellness), primary CTAs: **"Log in to Web App"** (`https://app.afyattude.org`) and **"Get the Android App"** (Google Play Store badge + direct **Download APK** button).
2. **Our Method (`/method`):** Deep dive into the **Insulin IQ** approach and the five-stage Afyattude framework (**Discovery, Commitment, Level Up, Optimise, Freedom**), plus why WHtR, HOMA-IR, and Kenyan foods matter.
3. **About the Founder (`/founder`):** Dr. / Coach Joseph Ndiang’ui Githinji — biography, Afya Watch Institute mission, clinical philosophy, and credentials.
4. **How It Works (`/how-it-works`):** Step-by-step 90-day journey (Onboarding & 7-Marker Scorecard → Clinician Approval → Daily <60s Check-In & Family Weekly Meal Confirmation → Weekly Reports & Day-90 Letter Reveal).
5. **Success Stories (`/stories`):** Curated member transformation stories (Sammy, Tabitha, Leah, Martin — static/CMS-managed with anonymized outcome metrics and medical disclaimers).
6. **Contact & Download (`/contact`, `/download`):** Clinic inquiry form (rate-limited, forwarded via SMTP/NATS to admin/care coordinator), clinic address/WhatsApp contact, and Play Store + checksum-verified `.apk` download page (`SHA-256` displayed).

### 4.3 Android Play Store & Direct APK Distribution (`apps/mobile`)
- Configure `eas.json` with two production profiles:
  - `production-aab`: Builds signed `.aab` (`app-release.aab`) for Google Play Console upload.
  - `production-apk`: Builds signed `.apk` (`afyattude-vX.Y.Z.apk`), uploaded to S3/CDN (`https://downloads.afyattude.org/android/afyattude-latest.apk`) with SHA-256 checksum for users without Play Store access.
- Both builds point to `EXPO_PUBLIC_API_URL=https://app.afyattude.org/api`.

### 4.4 CI/CD, Observability & Production Hardening
- **GitHub Actions (`.github/workflows/ci.yml`):**
  1. `pnpm codegen` + `git diff --exit-code` (fails on contract drift).
  2. `pnpm parity:audit` (fails if any UI action lacks a registered backend action).
  3. Unit tests (`packages/clinical-math` 100% coverage on formulas).
  4. Integration tests against ephemeral Postgres 16 + Redis + NATS (RLS cross-tenant/member isolation, pending-approval enforcement, triage hold gate, idempotency replay).
  5. Build checks for `apps/website`, `apps/web`, `apps/core-platform`, `apps/ai-service`, and Expo TypeScript check.
- **Observability:** OpenTelemetry traces (`trace_id` propagated across BFF → Core Platform → AI Service), structured JSON logs (scrubbed of PHI), Prometheus/Grafana or cloud metrics for API p95 latency, outbox lag, and AI draft queue depth.
- **Backup & Recovery (Kenya DPA Compliance):**
  - Encrypted daily PostgreSQL base backups + continuous WAL archiving (PITR) to regional object storage with 30-day retention.
  - TLS 1.3 in transit; AES-256 KMS encryption at rest for Postgres and S3/MinIO buckets.
  - Monthly automated restore drill to staging DB verifying zero data loss.

### 4.5 Phase 4 Exit Test (Production Launch Gate)
1. Public website loads cleanly at `/` with working navigation across all 6 content sections, Web App Login redirect, and working Play Store + APK download links.
2. Fresh Android device installs the signed APK fallback, registers, completes onboarding, receives clinician approval, and logs a meal via weekly schedule confirmation.
3. All CI gates (`codegen`, `parity:audit`, `clinical-math`, RLS tests, triage-hold tests) pass on `main`.
4. Backup PITR restore drill succeeds on staging; TLS and security headers (`CSP`, `HSTS`, `X-Frame-Options`) verified.

---

## 11. Appendix: Environment Variables, Commands, Seed Fixtures & Glossary

### 11.1 `.env.example`
```bash
# Database
DATABASE_URL=postgresql://app_user:dev_app_password@localhost:5432/afyattude
MIGRATION_DATABASE_URL=postgresql://migration_user:dev_migration_password@localhost:5432/afyattude

# Infra
REDIS_URL=redis://localhost:6379
NATS_URL=nats://localhost:4222
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=afyattude
S3_SECRET_KEY=afyattude_dev_password
S3_BUCKET=afyattude-media

# Auth & Internal Service Security
JWT_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
JWT_PUBLIC_KEY_PEM="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
INTERNAL_SERVICE_SECRET=replace_with_32_byte_random_secret
APP_BASE_URL=http://localhost:3000
WEBSITE_BASE_URL=http://localhost:3001

# Email / Password Recovery
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_FROM=noreply@afyattude.org

# External Nutrition APIs
USDA_FDC_API_KEY=DEMO_KEY
OPEN_FOOD_FACTS_BASE_URL=https://ke.openfoodfacts.org

# Phase 3 AI Service (Zero-Retention BAA / Private Inference)
AI_SERVICE_URL=http://localhost:8000
MODEL_GATEWAY_PROVIDER=openai_compatible
MODEL_GATEWAY_BASE_URL=https://api.openai.com/v1
MODEL_GATEWAY_API_KEY=replace_with_baa_key
TEMPORAL_ADDRESS=localhost:7233
```

### 11.2 Daily Developer Commands
```bash
# 1. Start local Postgres, Redis, MinIO, NATS, Mailpit
docker compose -f infra/docker-compose.yml up -d

# 2. Install dependencies & generate contract types
pnpm install
pnpm codegen

# 3. Run database migrations & seed KFCT (2018), tracks, themes, and demo users
pnpm --filter @afyattude/core-platform db:migrate
pnpm --filter @afyattude/core-platform db:seed

# 4. Run all apps in dev mode (Web App :3000, Website :3001, Core API :4000)
pnpm dev

# 5. Run Action Parity Audit & full test suite
pnpm parity:audit
pnpm test
```

### 11.3 Required Seed Data (`db:seed`)
1. **Default Tenant:** `afya-watch-institute` (`default_glucose_unit: 'mmol_l'`).
2. **3 Meal Tracks:** `liberal`, `moderate`, `strict` with carb/protein/fasting defaults.
3. **7-Marker Scorecard Thresholds:** Initial clinical bands for all 7 markers (`waist_circumference`, `blood_pressure`, `fasting_blood_sugar`, `hba1c`, `fasting_insulin`, `triglycerides`, `hdl`).
4. **12 Weekly Educational Themes:** Weeks 1–12 mapped to *Discovery, Commitment, Level Up, Optimise, Freedom*.
5. **KFCT (2018) Starter Dataset:** Minimum 200 core Kenyan staples (*ugali, sukuma wiki, nduma/arrowroot, fermented millet uji, mursik, githeri, mukimo, omena, tilapia, nyama choma, matoke, green grams/ndengu, cowpeas, avocado, eggs, chai*) with verified per-100g macros and household measures.
6. **3 Admin Meal Plan Templates:** Weekly Mon–Sun templates for `liberal`, `moderate`, and `strict` Kenyan eating patterns.
7. **Demo Accounts:** 1 Admin, 1 Clinician (`Dr. Joseph`), 1 Coach, 1 Active Family Household (2 members with shared weekly plan), and 1 `pending_clinician_approval` Member.

### 11.4 Glossary
- **Action Parity:** Guarantee that every UI mutation has an identical, schema-validated, policy-enforced backend action at `/v1/actions/{object_type}/{action}`.
- **HOMA-IR:** Homeostatic Model Assessment of Insulin Resistance calculated deterministically from fasting glucose and fasting insulin.
- **KFCT (2018):** Kenya Food Composition Tables published by the Kenya Ministry of Health and FAO.
- **RLS (Row-Level Security):** PostgreSQL database-level isolation enforcing that queries can only read/write rows belonging to the active tenant and authorized actor.
- **Snap & Verify:** Assisted food-photo logging where AI identifies candidate foods and volumes, grounds them to real nutrition database rows, and requires member confirmation before saving.
- **WHtR:** Waist-to-Height Ratio (`waist_cm / height_cm`), a primary anthropometric predictor of visceral adiposity and insulin resistance.
