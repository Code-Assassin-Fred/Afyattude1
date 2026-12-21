# Operations

## Local adapters

The core platform uses in-process adapters by default:

| Concern | Local adapter | Production replacement |
| --- | --- | --- |
| Database | PGlite | PostgreSQL |
| Cache/idempotency | In-process memory | Redis/Valkey |
| Event bus | In-process | NATS JetStream |
| Storage | Local disk | S3-compatible object storage |
| Mail | Console/local mail | SMTP |

## Worker schedules

`apps/core-platform/src/worker.ts` is the local stand-in for Temporal. It polls outbox events and can run scheduled domain jobs until Temporal is deployed.

Operationally, it owns:

- Outbox relay
- Weekly report triggers
- Missed-check-in reminders
- Lab follow-up reminders
- Day-90 letter unlock work

## Audit and safety

Every mutation should produce an append-only audit row and a transactional outbox event. `audit.audit_log` grants `SELECT` and `INSERT` only to `app_user`. Triage and report services must continue to hide unreleased AI content from member responses.
