# Architecture Decision Records

Short, immutable records of significant decisions. Format: [MADR-lite](https://adr.github.io/madr/).

## Rules
- One decision per file: `NNNN-kebab-title.md`. Numbers are never reused.
- Status: `Proposed` → `Accepted` → (`Deprecated` | `Superseded by NNNN`). Never rewrite an accepted ADR's decision; write a new one that supersedes it.
- If an ADR deviates from the Spec, also add an entry to `docs/spec/AMENDMENTS.md`.
- Keep each ADR under a page: context, decision, consequences.

## Index
| # | Title | Status |
|---|---|---|
| [0001](0001-spec-as-source-of-truth.md) | Spec v1.0 is the source of truth; record deviations | Accepted |
| [0002](0002-product-scope.md) | Product scope: badminton-first, 18+, multi-club, game requires booking | Accepted |
| [0003](0003-payments-connect-standard-direct-charges.md) | Payments: Stripe Connect Standard, direct charges, split Model A | Accepted |
| [0004](0004-double-booking-prevention.md) | Redis hold + Postgres exclusion constraint; slot templates | Accepted |
| [0005](0005-data-layer-drizzle-sql-migrations.md) | Drizzle ORM + hand-written SQL migrations | Accepted |
| [0006](0006-npm-workspaces.md) | npm workspaces instead of pnpm | Accepted |
| [0007](0007-auth-twilio-verify-jwt.md) | Auth: Twilio Verify OTP + own JWT | Accepted |
| [0008](0008-admin-vite-react.md) | Club dashboard: Vite + React + Tailwind | Accepted |
| [0009](0009-expo-dev-client.md) | Mobile: Expo dev-client builds via EAS | Accepted |
| [0010](0010-vendor-adapters-and-local-emulation.md) | Ports & adapters for vendors; local emulation (Floci) | Accepted |
| [0011](0011-api-and-schema-evolution.md) | API & schema evolution / backward compatibility | Accepted |
| [0012](0012-hosting.md) | Hosting & region | Proposed |
| [0013](0013-configurable-player-count-stepper.md) | Configurable player count stepper for sessions | Accepted |
| [0014](0014-apricot-obsidian-ui-redesign.md) | Warm Apricot Mesh, Pure Alabaster & Glossy Obsidian mobile UI redesign | Accepted |
| [0015](0015-multi-provider-cloud-auth.md) | Multi-provider cloud auth (Google, Apple, Phone OTP) & dual-mode persistence | Accepted |

## Template
```markdown
# NNNN — Title
- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD
- Spec refs: §x.y, R-XXX-n

## Context
## Decision
## Consequences
## Alternatives considered
```

