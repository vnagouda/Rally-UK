# Engineering Standards — keeping Rally maintainable for years

The rules that let the codebase grow and be upgraded without rewrites. Applies to humans and AI agents.
Changing a rule here requires an ADR.

## 1. Documentation system
| File | Purpose | Update when |
|---|---|---|
| Spec v1.0 (repo root) | Product + technical source of truth | Never edited; a new version is a new file |
| `docs/spec/AMENDMENTS.md` | Deviations (A-xxx), gaps (G-xx), club answers | Any deviation / gap / WRFC answer |
| `docs/adr/` | Why each significant decision was made | Any stack, architecture or policy decision |
| `PRD.md` | Requirements + gap/status tables | A feature changes status |
| `MEMORY.md` | One-page current state for fast recall | Project state changes |
| `LOG.md` | Append-only session history | End of every working session |
| `AGENTS.md` | Agent/contributor rules | Rules change |
| `docs/runbooks/` | What to do when an alert fires | New alert or incident |

## 2. Repository & toolchain
- Node **LTS** pinned in `.nvmrc` and `engines`; one TypeScript version across the workspace.
- npm workspaces; `package-lock.json` committed; CI uses `npm ci`.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. No `any` without a comment.
- Shared presets in `packages/config` (tsconfig, ESLint flat config, Prettier).
- Import boundaries enforced by lint: apps → packages; `shared` has no I/O; mobile/admin never import `db`.

## 3. Git workflow
- Trunk-based: short-lived branches → PR → `main`. Branch protection: CI green + review (self-review checklist when solo).
- **Conventional Commits** (`feat(bookings): …`, `fix(payments): …`); enforced by commitlint.
- PR template asks: Spec rule IDs touched · migrations? · API contract change? · feature flag? · docs updated?
- Tag releases: API `api-vYYYY.MM.DD-n`; mobile uses store version + build number.

## 4. Architecture rules
- Modular monolith; one NestJS module per bounded context; modules never query another module's tables.
- Pure domain logic in `packages/shared/domain` (pricing, refunds, shares, ratings, reliability, slot generation, state machines).
- Every external service behind a port with real + fake adapters (ADR-0010).
- Every status change through `assertTransition` (explicit state machines).
- Side effects via the outbox; jobs idempotent and re-derivable from DB state.
- Inject `Clock`; never read wall-clock time directly in domain/services.
- Money as integer pence in a `Money` value type; time via a tz library (Luxon or Temporal polyfill); never `Date` math on local times.

## 5. Dependency management & upgrades
- **Renovate** (or Dependabot) weekly, grouped by ecosystem (expo, nestjs, drizzle, stripe, testing). Auto-merge patch updates of dev deps when CI passes.
- **Expo SDK**: upgrade within ~1–2 months of each SDK release (≈3/year) with `npx expo install --fix` and the SDK changelog; one SDK at a time.
- **NestJS / Node**: move to each new Node LTS within 6 months; NestJS majors within 6 months.
- **Stripe API version**: pinned explicitly in the client; upgrade deliberately with a test run of Spec §14.3 scenarios.
- Before adding a dependency: maintained in the last 6 months? licence OK (MIT/Apache/BSD)? Expo-compatible? Could 30 lines of our own code replace it?
- `npm audit` + CodeQL in CI; gitleaks pre-commit and in CI.

## 6. API & data evolution
See ADR-0011: additive-only within `/v1`; N-1 app support ≥ 90 days; expand → migrate → contract; forward-only migrations; versioned job/event payloads.

## 7. Configuration & secrets
- 12-factor config; one zod schema validates all env at boot (app refuses to start if invalid).
- `.env.example` lists every variable with a comment; real `.env` never committed.
- Separate Stripe, Twilio, Expo, Sentry keys per environment. No secrets in the mobile bundle (only publishable keys).
- Feature flags + kill switches for payments, joins, new bookings (per club and global).

## 8. Testing
| Layer | Tooling | Scope |
|---|---|---|
| Unit | Jest/Vitest | `packages/shared` domain (target ≥ 90% coverage), DST fixtures |
| Integration | Testcontainers (PostGIS, Redis, Floci) + fakes | API modules, constraints, state machines, RBAC/BOLA, webhook idempotency |
| Contract | zod/OpenAPI diff | No accidental breaking API change |
| E2E mobile | Maestro | UF1–UF9 |
| E2E admin | Playwright | Day sheet, blocks, pricing, members |
| Load/concurrency | k6 | Spec §14.2 |
| Payments | Stripe test mode | Spec §14.3 |

Test names start with the rule ID (`R-SPLIT-1: …`) so `grep R-SPLIT-1` shows spec → code → test.

## 9. Observability & operations
pino structured logs (no PII), request ids propagated to jobs, Sentry everywhere, uptime checks, alert → runbook link.
Consider OpenTelemetry tracing once in staging (vendor-neutral). Backups: PITR + nightly dump + quarterly restore drill.

## 10. Security & privacy
OWASP Mobile/API Top 10 mapping in Spec §12; BOLA tests for every club endpoint; DTO whitelists; rate limits;
EXIF stripping on uploads; location never stored beyond the query; data retention jobs (Spec §7.5); DPIA before launch.

## 11. Release process
- API: migrate → deploy (rolling/blue-green) → smoke test → monitor 30 min.
- Mobile: EAS Build per release; EAS Update for JS-only fixes on `staging` then `production` channels; fingerprint runtime versions.
- Admin: static build per merge to `main` (staging), manual promote to production.

## 12. Accessibility & localisation
WCAG 2.2 AA, 44×44 pt targets, 200% dynamic type, screen-reader labels, no colour-only status, reduced motion.
en-GB strings through i18n keys from day one (even with one locale).

