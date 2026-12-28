# Deployment

## Web and website

Deploy `apps/web` and `apps/website` with Next.js-compatible Node hosting. Set all environment variables from a secret manager. The web app expects the core API at `:4000` or through its BFF.

## Core API and AI service

Run the core API and AI service with TLS termination in front of both. Use PostgreSQL, Redis/Valkey, NATS JetStream, and S3-compatible storage in production. Keep migration credentials separate from runtime `app_user` credentials.

For the core API, configure `DATABASE_URL` with the production PostgreSQL connection string and set `NODE_ENV=production`. The API applies pending migrations during startup, before it opens the port supplied by `PORT`; a database that is unreachable or missing will prevent the health check from succeeding. PostgreSQL connection attempts time out after 10 seconds.

## Android

Configure Expo EAS production profiles:

- `production-aab`: Android App Bundle for Google Play
- `production-apk`: direct APK distribution

Set `EXPO_PUBLIC_API_URL` to the production web/BFF origin.

Signing credentials must remain in the EAS or secret store; never commit keystores or passwords.

## Backups and recovery

- Use PostgreSQL base backups and continuous WAL archiving.
- Encrypt backup archives and regional storage.
- Retain backups according to Kenya DPA and legal requirements.
- Run restore/PITR drills monthly against a non-production environment.
- Verify row counts and critical account integrity after every restore.
