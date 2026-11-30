# 0010 — Ports & adapters for every vendor; local emulation strategy (incl. Floci)
- Status: Accepted
- Date: 2026-11-10
- Spec refs: §9.6, §9.7, §9.11, §14

## Context
The platform depends on many external services: Stripe, Twilio, Expo push, email, object storage,
postcodes.io, Sentry, PostHog, and (depending on ADR-0012) cloud-managed Postgres/Redis/secrets.
For long-term maintainability we need to (a) swap vendors without touching domain code, (b) run the whole
system offline on a laptop and in CI, and (c) test failure modes deterministically.
The founder found **Floci** (floci.io): a free, MIT-licensed, open-source local emulator suite for AWS (port 4566),
Azure, GCP and OCI, positioned as a lightweight LocalStack alternative, with Testcontainers modules.

## Decision
1. Every vendor is accessed only through a **port** (TS interface) in the API, e.g. `PaymentsPort`, `OtpPort`,
   `SmsPort`, `PushPort`, `EmailPort`, `ObjectStoragePort`, `GeocodingPort`, `AnalyticsPort`.
2. Each port has: a **real adapter**, a **fake adapter** (in-memory, deterministic, used in unit/integration tests
   and offline dev), and where possible an **emulator-backed** configuration for local/CI.
3. Adapter selection is by environment config (zod-validated), never by `if (process.env.NODE_ENV)` scattered in code.
4. Local/CI emulation matrix (details in `docs/LOCAL-DEV.md`):
   - Postgres+PostGIS and Redis: **real containers** (`postgis/postgis`, `redis`) — version parity matters more than cloud emulation.
   - Object storage (S3 API): **Floci S3** — works for any S3-compatible target (Cloudflare R2 or AWS S3).
   - Email: **Floci SES** if production uses SES; otherwise Mailpit (SMTP catcher).
   - Secrets/IaC: Floci only if hosting lands on AWS (ADR-0012) — then Terraform/OpenTofu plans are applied to Floci in CI.
   - Stripe: Stripe **test mode** + `stripe listen --forward-connect-to` for webhooks; `stripe-mock` for offline tests.
   - Twilio, Expo push, postcodes.io: fake adapters locally; Twilio test credentials in staging; postcodes.io can be self-hosted in Docker if needed.
5. Pin emulator image versions (no `:latest`) and treat emulators as a convenience, **not proof**: every
   integration must also be verified in staging against the real service before release.

## Consequences
- Domain logic is vendor-free; switching email provider or storage is an adapter change.
- New developers/agents can run everything with one `docker compose up` and no cloud accounts.
- Floci is a young project; if it stalls, LocalStack or MinIO/Mailpit replace it without code changes (adapters talk standard S3/SES APIs).
- We deliberately avoid AWS-only primitives in the core (no DynamoDB/Lambda/SQS): queues are BullMQ on Redis per the Spec.

