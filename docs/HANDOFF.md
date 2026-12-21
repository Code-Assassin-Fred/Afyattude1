# Handoff: work remaining (as of 2026-12-21)

Branch: `feat/complete-platform`. The last commit is a **work-in-progress checkpoint**. Parallel agents were stopped mid-task, so parts of it **do not compile and have not been verified**. Specs: [`Afyattude_Execution_Phases.md`](../Afyattude_Execution_Phases.md) and the implementation plan (Milestones 0–5, test matrix §5). Docs written so far: [architecture](architecture.md), [AI providers](ai-providers.md), [UI guidelines](ui-guidelines.md).

## Environment notes (Windows machine)
- Node 26, pnpm 9.15 and Python 3.12 are installed. Python is at `%LOCALAPPDATA%\Programs\Python\Python312\python.exe` and is not on PATH.
- Build the shared packages before typechecking the apps, because packages resolve to `dist/`: `pnpm --filter "./packages/*" build`.
- No Docker. Locally the backend uses embedded PGlite plus in-process adapters.

## Status by area

| Area | State | Remaining |
| --- | --- | --- |
| `packages/clinical-math` | Done. 39 tests pass | none |
| `packages/api-client` | Done. 10 tests pass, typecheck clean after build | Add methods if dashboards need them |
| `packages/shared-types`, `ui-tokens` | Build OK | none |
| `apps/core-platform` | **WIP.** Baseline had 366 type errors, mostly wrong relative imports (`../db/...` should be `../../db/...` under `modules/*`) and TS1272 (`import type` needed in decorated signatures). A partial fix pass touched most files. Migrations 001/004 were being adapted for PGlite (extensions `vector` / `ltree` / `pgcrypto`, role `app_user`). It has never been booted. | 1) Zero type errors. 2) Migrations apply on PGlite and `db:seed` runs; demo logins `amina.member@afyattude.org`, `dr.wanjiku@afyattude.org`, `admin@afyattude.org` / `AfyattudeDemo123!` must exist. 3) API boots on :4000 (`/health`, `/v1/auth/login`). 4) Write **all** tests (none exist): service unit tests + PGlite integration tests: RLS isolation, audit UPDATE/DELETE denied, idempotency replay, Phase 1 exit flow, triage hold gate, report hold gate (plan §5.2, §5.5). |
| `apps/ai-service` | Code exists (4 provider adapters, gateway, services, 3 pytest files). **Never run.** | Create `.venv`, `pip install -e ".[dev]"`, make pytest pass. Add an offline/mock mode for when no API keys are set. Check that endpoint payloads match `core-platform/src/common/ai-service.client.ts`. Remove the committed `src/afyattude_ai.egg-info/` and git-ignore it. Make the `package.json` test script work from turbo on Windows. |
| `.github/workflows/ci.yml` | Missing | install → build packages → `codegen` + `git diff --exit-code` → `parity:audit` → `ui:opacity-audit` → typecheck → `pnpm test` → pytest |
| `apps/web` shared | Shared UI kit `src/components/ui/index.tsx` (solid colours only) and test setup `src/__tests__/setup.ts` done. `lib/api.ts`, `lib/bff.ts` and the proxy route were being edited (WIP). | Verify the BFF still works |
| `apps/web` `/member` | **Not started** | Whole member dashboard: approval-pending screen, fasting timer, daily check-in, planned meals Confirm/Swap, meal logger, household + weekly grid, weekly check-in + themes + charts, triage (urgent banner, never show AI drafts), released reports, Day-90 letter, privacy export/delete, fertility (optional). Plus tests (plan §5.4). |
| `apps/web` `/clinician` | **Partial** (`app/clinician`, `components/clinician` started) | Enrollment queue, risk cohort, member wellness overlay chart, meal audit, protocol/lab/PDF, triage inbox (confirm/edit/reject), coaching drafts with verification diff, report review/release. Plus tests. |
| `apps/web` `/admin` | **Not started** | KPIs, users, food DB, templates, **AI provider settings for 4 independent scopes (global, client_triage, admin_copilot, reports) × 4 providers (OpenAI, DeepSeek, Anthropic, Google)**, audit log, consents. Plus tests. |
| `apps/mobile` | **WIP.** Baseline had 211 type errors from a React 18 vs 19 `@types/react` clash. An `expo-ambient.d.ts` was deleted and `sqlite-store.ts` edited mid-fix. Only login/register/onboarding screens exist. | Fix the types properly (pin `@types/react` ~18.3 for mobile). Build the member tab screens with web parity, Snap & Verify camera, barcode, and the offline queue (FIFO drain, remove only on 2xx or non-retryable 4xx; 5xx, 408, 429 and network errors are retryable). `eas.json` needs `production-aab` + `production-apk` profiles. Tests. |
| `apps/website` | **Partial.** Package and config files plus early `src/` pages | Pages `/`, `/method`, `/founder`, `/how-it-works`, `/stories`, `/contact` (+ `/api/inquiry` with validation and rate limit), `/download` (APK SHA-256), sitemap/robots. **Founder bio and stories must be marked placeholders**: no invented credentials or results. Make sure `infra/scripts/ui-opacity-audit.ts` also scans `apps/website`. Tests. |
| Docs | architecture, ai-providers, ui-guidelines done | local-development, testing, API reference, operations (worker schedules standing in for Temporal), deployment (Play Store/APK, backups/PITR), root README |

## Hard rules (from the client)
- **No partially transparent backgrounds** anywhere: no `bg-x/10`, `bg-opacity-*`, `backdrop-blur-*`, or rgba/hsla with alpha < 1. `pnpm ui:opacity-audit` must pass.
- Every mutation control carries a registered action id (`actionId` / `data-action`). `pnpm parity:audit` must pass.
- Thin shells: no business logic in web or mobile; it lives in core-platform services. Don't over- or under-modularize.
- Tests are the definition of done for every area.
- Billing/payments are out of scope. No Docker for now.

## Final gate
`pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm parity:audit`, `pnpm ui:opacity-audit`, ai-service `pytest`, and `npx @enmera/ai-design-check` on web/mobile/website.
