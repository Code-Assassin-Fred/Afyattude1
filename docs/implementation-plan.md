# Afyattude Platform Completion Plan

**Status:** Proposed — awaiting approval; no application code has been changed.  
**Branch:** `develop`  
**Planning inputs:** `docs/HANDOFF.md`, `Afyattude_Execution_Phases.md`, the supplied Milestones 0–5 plan and §5 test matrix, plus `docs/architecture.md`, `docs/ai-providers.md`, and `docs/ui-guidelines.md`.

## 1. Objective and scope

Finish and verify every incomplete area listed in `docs/HANDOFF.md`, using the execution phases as the product and safety source of truth. Deliver the backend, AI service, web member/clinician/admin portals, Expo member app, public site, CI gates, and requested documentation. Do not expand scope into payments or billing.

The local-development design remains Docker-free: use embedded PGlite and the existing in-process cache, event bus, storage, and mail adapters. Keep their adapter boundaries intact for later Postgres/Redis/NATS/S3 deployments. Do not replace or reimplement work already verified in `clinical-math`, `api-client`, `shared-types`, `ui-tokens`, or the shared web UI kit without a demonstrated defect.

## 2. Repository findings and verified baseline

- The working tree was clean on `develop`, at checkpoint `b262e2c` (`wip: partial core-platform fixes, clinician dashboard, website scaffold, docs + handoff (unverified)`). `develop` is the current branch; no branch switch is needed.
- `docs/HANDOFF.md` is the more accurate work inventory. `docs/architecture.md` describes Phases 1–4 as implemented, which conflicts with the handoff and current files; reconcile that documentation only after implementation is verified.
- `pnpm --filter "./packages/*" build` passed.
- `apps/core-platform` and `apps/web` typechecks passed at baseline.
- `pnpm parity:audit` passed: 40 scanned files, 21 action references, 54 registered actions.
- `pnpm ui:opacity-audit` passed: 42 scanned files, but the default scan directories omit `apps/website`; passing is not proof that all surfaces comply.
- `apps/mobile` and `apps/website` typechecks could not be meaningfully evaluated: their local `node_modules` are missing, with module-not-found diagnostics. Resolve dependencies using the frozen lockfile after approval, then rerun before treating any remaining diagnostics as code issues.
- The test-file inventory contains existing tests for `clinical-math`, `api-client`, and infra scripts, but no core-platform, web, mobile, or website tests. The AI service has three test modules, as reported in the handoff.
- All ten SQL migration files exist (`001`–`010`), but migration/seed execution and API startup remain unverified. The AI service egg-info files are tracked. `.github/workflows/ci.yml` and most requested completion docs are absent.
- The attempted root `pnpm typecheck` was interrupted and is not treated as a result. No app behavior, migration, seed, server, or Python test has been claimed as passing from this baseline.

## 3. Invariants applied to every workstream

1. Clinical calculations remain deterministic in `packages/clinical-math`; client apps are presentation/API shells only.
2. The deterministic red-flag screener runs before any AI request. AI triage, coaching, and reports remain clinician-held; members can only read released content.
3. Use the contracts and generated types as the API source of truth. Every data-changing UI control maps to a registered action.
4. Preserve deny-by-default RLS, tenant/member isolation, append-only audit permissions, atomic audit/outbox writes, and idempotent mutation behavior.
5. No partially transparent backgrounds, Tailwind background opacity modifiers, or backdrop blur. Use solid UI tokens; include `apps/website` in the opacity audit.
6. Preserve quality requirements: responsive down to 360px, keyboard-visible focus, WCAG AA contrast, consistent design tokens, and real loading/empty/error states.
7. Founder bio and success-story content must be explicitly identified as placeholders. Do not invent credentials, quotations, or patient outcomes.
8. No Docker-dependent local workflow; no credentials or provider keys are required for tests or offline development.

## 4. Dependency-ordered implementation and acceptance gates

Each phase is a stop/go gate: fix root causes and pass that phase's targeted checks before building dependent work on it. Keep changes surgical, update directly related docs, and never weaken tests to make a gate pass.

### Phase 0 — Establish a reproducible baseline

1. Verify the frozen workspace install (`pnpm install --frozen-lockfile`) and tool versions. If the lockfile is inconsistent, stop and resolve that explicitly rather than silently regenerating it.
2. Rebuild shared packages, then rerun app typechecks and existing unit tests to separate genuine code defects from missing dependencies.
3. Run codegen followed by `git diff --exit-code` to verify committed generated outputs.
4. Record any newly exposed blockers and update the remaining-work sequence before changing source.

**Gate:** dependency install, shared builds, current generated contracts, and baseline test results are reproducible without modifying generated output.

### Phase 1 — Core platform: migrations, seed, API, and tests

1. Confirm the strict TypeScript build and repair only errors surfaced by the actual compiler.
2. Apply migrations `001`–`010` on a fresh in-memory PGlite database; fix PostgreSQL/PGlite incompatibilities at the migration or adapter boundary, preserving production PostgreSQL semantics and least privilege.
3. Test RLS and permissions in PGlite, including cross-member and cross-tenant access denial and denied `UPDATE`/`DELETE` against `audit.audit_log` as `app_user`.
4. Make `db:seed` repeatable and verify the specified demo logins/passwords, tenant, tracks, scorecard thresholds, weekly themes, required food starter data, and any fixtures required by the product exit tests. Never print seeded passwords or key material in logs.
5. Verify the API boots on port 4000, `/health` responds, and `/v1/auth/login` accepts the expected demo account and rejects invalid credentials.
6. Add focused service-unit coverage for identity/password reset/consent, onboarding and approval, journal/nutrition, meal planning/households, clinician prioritization, admin/AI configuration, triage/coaching/report gates, privacy requests, actions, audit/outbox, and idempotency. Use mocked ports/repositories for unit isolation.
7. Add PGlite integration coverage for RLS isolation, audit immutability, idempotency replay without duplicate writes, the full Phase 1 member-to-clinician-approval-to-journal flow, pending-approval mutation denial, red-flag triage hold, and unreleased-report hold.
8. Verify AI red-flag screening order and member response serialization at service/API boundaries; a pending record must not expose AI draft fields.

**Gate:** core-platform build/typecheck and all focused unit/integration tests pass; migrations and seed work from a clean database; local API health and login checks pass.

### Phase 2 — AI service and contract alignment

1. Create the Python 3.12 virtual environment and install the project with its declared dev extras. Make pytest and Ruff run through the repository's Windows-compatible package scripts.
2. Compare each endpoint request/response model in `apps/ai-service` with `apps/core-platform/src/common/ai-service.client.ts` and the OpenAPI contract; correct drift at the contract/client/model boundary.
3. Implement and test deterministic offline/mock responses when provider credentials are absent. Tests must not call public providers or require API keys.
4. Test all four provider adapters with mocked HTTP responses, routing/resolution, errors and key redaction; test prompt-boundary handling, strict schemas, report-metric integrity, and Snap & Verify limits.
5. Remove tracked generated `afyattude_ai.egg-info` artifacts and add the appropriate ignore rule without deleting source or unrelated user files.

**Gate:** pytest and Ruff pass; service can start without provider keys; mocked endpoint payloads round-trip with the core client; no secrets are returned or logged.

### Phase 3 — Web BFF and role portals

1. Validate and test BFF proxy/auth/session behavior against the core API; fix only behavior that fails acceptance tests.
2. Finish the partial clinician workspace: enrollment queue; risk cohort; wellness timeline; meal audit; protocol/lab/PDF controls; triage review; coaching draft evidence/verification; and report review/release.
3. Implement the member portal: pending-approval state; onboarding/scorecard/Day-90 letter; fasting and daily check-in; planned meal confirm/swap and logging; household/saved meals/weekly schedule; weekly check-in/themes/charts; urgent triage state; released-only report view; privacy export/deletion; optional fertility if supported by backend contracts.
4. Implement the admin portal: KPIs, accounts, food records, tracks/templates, append-only audit and consent views, and independent AI configuration for all 4 scopes (`global`, `client_triage`, `admin_copilot`, `reports`) × all 4 providers (OpenAI, DeepSeek, Anthropic, Google). Store/display only env-var names, never secret values. Verify scope fallback and connection-test behavior through the backend.
5. Add role/component tests for pending approval, scorecard unit conversion, action dispatch, confirm/swap idempotency, clinician-only AI draft access, release gating, scope/provider independence, secret non-disclosure, and loading/empty/error states.
6. Check every mutation component against canonical action IDs and maintain thin-shell boundaries.

**Gate:** `apps/web` typecheck, build, and Vitest pass; manual role-route review passes; no draft leakage; parity and opacity audits pass.

### Phase 4 — Expo mobile and offline queue

1. Resolve the Expo SDK 52 / React 18 type dependency tree using compatible Expo packages and a single compatible `@types/react` 18.3 version. Do not mask declaration conflicts with ambient declarations or broad casts.
2. Implement the member feature set in parity with web: auth/onboarding/approval, fasting, daily/weekly check-ins, planned meals/households, food search/logging, barcode and photo flows, triage, released reports, charts, and privacy actions as supported by core APIs.
3. Complete the SQLite queue with stable persisted idempotency keys and FIFO draining. Remove an item only on 2xx or a non-retryable 4xx; keep it on 5xx, 408, 429, and network errors. Do not reorder later writes around a retryable failure.
4. Add unit tests for queue ordering, key stability, each response class, reconnect/retry behavior, and relevant screens/action IDs. Use deterministic SQLite/network mocks.
5. Add `production-aab` and `production-apk` EAS profiles with correct artifact types and documented environment configuration.

**Gate:** Expo typecheck, tests, and an available platform build pass; queue behavior meets every specified HTTP/network outcome. If Android SDK, EAS credentials, or device access is unavailable, record that limitation and do not claim a signed-device walkthrough.

### Phase 5 — Public website and content integrity

1. Implement all required Phase 4 routes: `/`, `/method`, `/founder`, `/how-it-works`, `/stories`, `/contact`, and `/download`, plus metadata, sitemap, and robots.
2. Keep founder credentials and member stories visibly marked as placeholders until verified source content is supplied. Include no invented clinical claims or results.
3. Verify inquiry validation and rate limiting; verify download configuration and SHA-256 display behavior without claiming a release artifact exists if it does not.
4. Add tests for route/content presence, placeholder labels, inquiry validation/rate limiting, and checksum presentation.
5. Extend `ui:opacity-audit` to scan website source and exercise the expanded scan in the existing audit tests.

**Gate:** website build/typecheck/tests pass, all pages are reachable, and the opacity audit covers all three surfaces.

### Phase 6 — CI, documentation, and final verification

1. Add `.github/workflows/ci.yml` for dependency install, package builds, codegen drift (`pnpm codegen` then `git diff --exit-code`), parity audit, opacity audit, typecheck, tests, Python pytest/Ruff, and app builds. Configure appropriate Node/Python versions and cache without requiring provider secrets or Docker.
2. Write/update the root README and docs for local development, testing, API reference, operations/worker schedules (Temporal is not assumed to be installed), and deployment (AAB/APK, backup/PITR, environment/secrets). Reconcile architecture and handoff status with verified outcomes only.
3. Run all requested gates from the repository root, rebuilding shared packages first:
   - `pnpm build`
   - `pnpm typecheck`
   - `pnpm test`
   - `pnpm codegen` followed by `git diff --exit-code`
   - `pnpm parity:audit`
   - `pnpm ui:opacity-audit`
   - AI service pytest (and Ruff)
   - `npx @enmera/ai-design-check` against `apps/web`, `apps/mobile`, and `apps/website`
4. Start the API and both Next.js apps locally, then walk through Phase 1, 2, and 3 exit tests against the running system. Include only tests that can be performed with the available machine/devices; list any device/store/credential-dependent test that cannot be honestly completed.
5. Re-run `git status` and the full relevant gates after documentation and CI edits. Generated code must remain clean after codegen.

**Gate:** every executable gate passes, each exception is explicitly evidenced and reported, and `docs/HANDOFF.md` reflects verified final status rather than intended status.

## 5. Commit and review strategy

- Wait for approval of this plan before making application-code changes.
- Work only on `develop`; do not push to `master`.
- After approval, make small, logical commits only when the corresponding phase gate is green (foundation, backend, AI, web, mobile, website/CI/docs as appropriate). Never commit a red or unverified checkpoint.
- Do not commit generated secrets, local databases, virtual environments, build output, or APK/AAB signing material.
- Do not overwrite or discard unrelated work if the worktree becomes dirty. Reassess any conflict before touching it.
- At completion, report test counts by package, each gate result, local run commands/ports, commit references, and any uncompleted item with its concrete reason.

## 6. Approval checkpoint

This document is the proposed execution plan, not authorization to begin implementation. No source changes, dependency installs, database setup, branch changes, or commits have been made for the implementation work. Begin only after the user approves this plan.
