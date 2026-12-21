# Afyattude Metabolic Wellness Platform

Afyattude is a clinician-governed metabolic wellness monorepo for Afya Watch Institute members, clinicians, and administrators.

## Applications

| Application | Local URL | Purpose |
| --- | --- | --- |
| `apps/web` | `http://localhost:3000` | Member, clinician, and admin web portal |
| `apps/website` | `http://localhost:3001` | Public marketing website |
| `apps/core-platform` | `http://localhost:4000` | NestJS/Fastify core API |
| `apps/ai-service` | `http://localhost:8000` | FastAPI model gateway and AI drafting service |
| `apps/mobile` | Expo | Android-first Expo member app |

## Quick start

No Docker is required for local development.

```powershell
pnpm install --frozen-lockfile
pnpm --filter "./packages/*" build
pnpm codegen
pnpm --filter @afyattude/core-platform db:migrate
pnpm --filter @afyattude/core-platform db:seed
pnpm dev
```

The core platform uses PGlite plus in-process cache, event-bus, storage, and mail adapters when local production-style services are not configured.

## Demo accounts

All seeded accounts use `AfyattudeDemo123!`:

- `amina.member@afyattude.org` - member
- `dr.wanjiku@afyattude.org` - clinician
- `admin@afyattude.org` - admin

## Safety and architecture

- Clinical and nutrition arithmetic lives in `packages/clinical-math`.
- AI triage, coaching, and reports are hidden from members until clinician release.
- The deterministic red-flag screener runs before AI calls.
- Mutations use the action registry and idempotency keys.
- Tenant/member isolation uses PostgreSQL RLS.
- UI surfaces prohibit partially transparent backgrounds.

## Verification

```powershell
pnpm build
pnpm typecheck
pnpm test
pnpm codegen
git diff --exit-code
pnpm parity:audit
pnpm ui:opacity-audit
pnpm --filter @afyattude/ai-service test
```

See `docs/local-development.md`, `docs/testing.md`, `docs/api-reference.md`, `docs/operations.md`, and `docs/deployment.md` for details.
