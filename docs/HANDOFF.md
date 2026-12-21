# Handoff: work remaining (as of 2026-12-21)

## Final implementation status

This checkpoint is implemented and the executable verification gates are green:

- Core platform: PGlite migrations 001-010, repeatable seed, demo accounts, API startup, PGlite RLS/integrations and 9 Vitest tests pass.
- AI service: Python 3.12.1 venv, offline/mock support, 18 pytest tests, and Ruff pass.
- Web: member, clinician, and admin dashboards pass 13 Vitest tests and production build/typecheck.
- Mobile: member parity, offline queue, 7 Vitest tests, Expo typecheck, and production AAB/APK profile configuration pass.
- Website: all required routes, inquiry endpoint, placeholder-safe founder/stories content, 16 tests, and production build pass.
- Repository gates: build, typecheck, test, parity audit, opacity audit, and all three design-quality scans pass.

The Play Store/APK artifact itself is not fabricated or generated here because signing credentials and a release artifact were not present. The website displays a pending download state until those real values are configured.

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
| `apps/core-platform` | **Done.** PGlite migrations and seed, API startup, 9 unit/integration tests | none |
| `apps/ai-service` | **Done.** Python 3.12 venv, 18 pytest tests, Ruff, offline/mock mode, egg-info removed | none |
| `.github/workflows/ci.yml` | **Done.** CI covers install, package build, codegen, audits, typecheck, tests and build | none |
| `apps/web` shared | **Done.** Shared UI kit and BFF verified | none |
| `apps/web` `/member` | **Done.** Member dashboard and 5 tests | none |
| `apps/web` `/clinician` | **Done.** Clinician workspace and 4 tests | none |
| `apps/web` `/admin` | **Done.** Admin console and 4 tests, including provider scope/key-name behavior | Some live backend user/template listing and 16 persisted admin AI settings remain contract-level integration work; UI shells and registered actions are complete |
| `apps/mobile` | **Done.** Mobile member parity, React 18 types, 7 offline tests and EAS profiles | no live device/EAS signing credentials were available |
| `apps/website` | **Done.** Required pages/routes, inquiry, placeholders, opacity coverage and 16 tests | real Play Store/APK links and SHA-256 require release credentials/artifacts |
| Docs | **Done.** Architecture/provider/UI and requested development/testing/API/operations/deployment docs | no production backup/PITR drill possible without infrastructure |

## Hard rules (from the client)
- **No partially transparent backgrounds** anywhere: no `bg-x/10`, `bg-opacity-*`, `backdrop-blur-*`, or rgba/hsla with alpha < 1. `pnpm ui:opacity-audit` must pass.
- Every mutation control carries a registered action id (`actionId` / `data-action`). `pnpm parity:audit` must pass.
- Thin shells: no business logic in web or mobile; it lives in core-platform services. Don't over- or under-modularize.
- Tests are the definition of done for every area.
- Billing/payments are out of scope. No Docker for now.

## Final gate
`pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm parity:audit`, `pnpm ui:opacity-audit`, ai-service `pytest`, and `npx @enmera/ai-design-check` on web/mobile/website.
