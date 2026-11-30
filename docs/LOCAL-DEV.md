# Local Development & Cloud Emulation (incl. Floci)

Goal: run the entire Rally stack on a laptop or in CI with **no cloud accounts**, while keeping production
vendors swappable (ADR-0010). This document is the plan; files are created in S0.

## 1. What Floci is (and isn't)
**Floci** (https://floci.io) is a free, MIT-licensed, open-source family of local cloud emulators (AWS on port 4566,
plus Azure, GCP and OCI images), built as a fast, lightweight LocalStack alternative. It speaks the real cloud wire
protocols, so the normal AWS SDK works by pointing `endpoint` at `http://localhost:4566`. It ships
Testcontainers modules (a Node package is advertised — verify the exact package name and API at S0) and a CLI/UI.

**Where it helps Rally**
- **Object storage** (club photos, avatars) — our code uses the S3 API; Floci S3 emulates it locally whether
  production is AWS S3 or Cloudflare R2.
- **Email** — if we choose AWS SES for receipts, Floci SES lets us test sending locally.
- **Secrets Manager / IaC** — only if hosting lands on AWS (ADR-0012): Terraform/OpenTofu can be applied to Floci in CI.

**Where it does not help**
- **Stripe, Twilio, Expo push, postcodes.io** are not cloud-provider services → use Stripe test mode/CLI and fake adapters.
- **Postgres/PostGIS and Redis** → use the real images directly (exact extension and version parity matters for
  exclusion constraints and PostGIS); Floci's RDS/ElastiCache emulation adds nothing for us.
- Emulators are **not proof**. Everything is re-verified against real services in staging (Spec §16.4 V-checks).

## 2. Dependency → local strategy matrix
| Dependency | Production (proposed) | Local dev | CI |
|---|---|---|---|
| Postgres 16 + PostGIS + btree_gist | Managed PG with PostGIS + PITR | `postgis/postgis:16-3.x` container | Testcontainers, same image |
| Redis 7 (holds, BullMQ, rate limits) | Managed Redis | `redis:7` container | Testcontainers |
| Object storage (S3 API) | Cloudflare R2 or AWS S3 | **Floci S3** | Floci container |
| Transactional email | SES or another provider via `EmailPort` | **Floci SES** (if SES) or **Mailpit** (SMTP UI on :8025) | Fake adapter |
| Stripe Connect | Stripe live / test | Stripe **test mode** + `stripe listen --forward-connect-to localhost:3000/v1/webhooks/stripe/connect` | `stripe-mock` + fake adapter; nightly job against test mode |
| Twilio Verify / SMS | Twilio | Fake adapter (fixed OTP only when `OTP_PROVIDER=fake`, never in prod) | Fake adapter |
| Expo push | Expo push API | Fake adapter (writes to `notifications` + logs) | Fake adapter |
| postcodes.io | Public API (+ Redis cache) | Public API, or self-hosted container, or seeded fixture | Seeded fixture |
| Sentry / PostHog | SaaS (EU) | Disabled (empty DSN/key) | Disabled |
| Secrets | Host secret store / AWS Secrets Manager | `.env` | CI secrets; Floci SM if AWS |

## 3. Planned `infra/docker-compose.yml` (S0)
```yaml
# Sketch — pin exact versions when the file is created.
services:
  postgres:
    image: postgis/postgis:16-3.4
    environment: { POSTGRES_USER: rally, POSTGRES_PASSWORD: rally, POSTGRES_DB: rally }
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
  floci:                       # S3 (+ SES) emulator
    image: floci/floci:<pinned-version>
    ports: ["4566:4566"]
  mailpit:                     # optional, if email provider is SMTP-based
    image: axllent/mailpit:<pinned-version>
    ports: ["8025:8025", "1025:1025"]
  stripe-cli:                  # forwards Connect webhooks to the local API
    image: stripe/stripe-cli:<pinned-version>
    command: listen --forward-connect-to http://host.docker.internal:3000/v1/webhooks/stripe/connect
    environment: { STRIPE_API_KEY: ${STRIPE_SECRET_KEY} }
volumes: { pgdata: {} }
```

## 4. Adapter configuration (env)
```
PAYMENTS_PROVIDER=stripe            # stripe | fake
OTP_PROVIDER=fake                   # twilio | fake
SMS_PROVIDER=fake                   # twilio | fake
PUSH_PROVIDER=fake                  # expo | fake
EMAIL_PROVIDER=ses                  # ses | smtp | fake
STORAGE_ENDPOINT=http://localhost:4566   # Floci locally; R2/S3 endpoint in prod
STORAGE_FORCE_PATH_STYLE=true
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_REGION=eu-west-2
```
All validated by the API's zod env schema; production refuses to boot with any `fake` provider.

## 5. Typical local workflow (after S0)
1. `docker compose -f infra/docker-compose.yml up -d`
2. `npm run db:migrate && npm run db:seed` (WRFC fixture club, demo users)
3. `npm run dev:api` and `npm run dev:worker`
4. `cd apps/mobile && npx expo start --dev-client`
5. `npm run dev:admin`

## 6. Caveats
- Floci is a young project: pin the image, keep adapters on standard S3/SES APIs so MinIO, LocalStack or Mailpit
  can replace it with zero code change.
- On Windows, Docker Desktop (WSL2) is required; `host.docker.internal` resolves the host for the Stripe CLI.
- The Expo app on a physical phone must reach the API over the LAN IP (or a tunnel), not `localhost`.

