# Testing

## Full TypeScript and infrastructure gates

```powershell
pnpm --filter "./packages/*" build
pnpm build
pnpm typecheck
pnpm test
pnpm codegen
git diff --exit-code
pnpm parity:audit
pnpm ui:opacity-audit
```

## AI service

```powershell
pnpm --filter @afyattude/ai-service test
pnpm --filter @afyattude/ai-service lint
```

## Core safety coverage

Core Vitest tests cover PGlite migrations and seed, cross-member RLS isolation, append-only audit privileges, idempotency replay, pending-approval holds, triage draft concealment, and report release isolation.

## Exit walkthroughs

1. Register or use `amina.member@afyattude.org`; submit onboarding and confirm a blocked active action.
2. Log in as `dr.wanjiku@afyattude.org`; approve enrollment and verify the member can log.
3. Log fasting and a meal, then verify the daily and meal audit views.
4. Submit a red-flag triage request and verify it remains `pending_clinician_review`; release it only after clinician confirmation.
5. Generate a progress report and verify it is invisible to a member until clinician release.
