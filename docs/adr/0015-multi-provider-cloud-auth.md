# 0015 — Multi-Provider Cloud Authentication & Dual-Mode Persistence
- Status: Accepted (extends ADR-0007)
- Date: 2026-11-30
- Spec refs: §9.2, §7.4, F1, P02–P04, R-SAF-1, R-SAF-2, G-05, G-13, G-14, Amendment A-008

## Context
`ADR-0007` established UK phone OTP via Twilio Verify as the sole player sign-in method, explicitly noting that adding any social login makes **Sign in with Apple** mandatory under **Apple App Store Review Guideline 4.8**.

During pilot preparation and onboarding UX review, two practical needs emerged:
1. **Lower-friction player sign-in & store compliance**: Players expect one-tap **Google Sign-In** and **Apple Sign-In** alongside UK SMS OTP, with automatic name/email prefill on `/onboarding/profile` while still enforcing the mandatory 18+ Date of Birth gate (`R-SAF-1`) and 30-day underage lockout (`G-05`).
2. **Zero external Auth SaaS lock-in & resilient local persistence**: Outsourcing identity to Firebase/Supabase Auth/Auth0/Clerk would split user records away from our PostgreSQL `users`, `bookings`, `memberships`, and `signup_blocks` tables. Furthermore, when running `apps/api` locally without Docker/PostgreSQL, in-memory `Map`s previously reset on every server restart.

## Decision
1. **Multi-Provider Player Auth (Google + Apple + UK Phone OTP)**:
   - Support three player authentication providers behind ports & adapters (`ADR-0010`):
     - **Google OAuth 2.0 (OIDC / JWKS)** via `POST /v1/auth/oauth/google` — verified in NestJS against `https://www.googleapis.com/oauth2/v3/certs`.
     - **Apple Sign In (OIDC / JWKS)** via `POST /v1/auth/oauth/apple` — verified in NestJS against `https://appleid.apple.com/auth/keys`, satisfying **Apple App Store Review Guideline 4.8**. Handles Apple first-sign-in-only `firstName`/`lastName` and Private Relay emails.
     - **Twilio Verify UK Phone OTP** (`OtpPort`, `ADR-0007`) via `POST /v1/auth/otp/send` and `POST /v1/auth/otp/verify`.
   - `OAuthPort` (`LiveOAuthJwksAdapter` using Node 24 built-in `node:crypto` `createPublicKey({ key: jwk, format: 'jwk' })` + `FakeOAuthAdapter` for local dev and E2E tests) verifies provider tokens directly inside NestJS with no external Auth SaaS.
   - All three providers mint the same unified **RS256 Rally Access JWT (15-min TTL, claims `sub`, `role`, `ver`)** and **30-day rotating opaque refresh token** (stored hashed with family-based reuse detection).
2. **Identity Schema & Account Linking (`0011_auth_identities.sql`)**:
   - Make `users.phone_e164` and `users.phone_hash` nullable with partial unique indexes (`WHERE ... IS NOT NULL`), resolving `G-13` and enabling OAuth-first sign-up before optional phone linking.
   - Add `users.email` (`citext`, partial unique index) and `users.auth_provider` (`varchar(20) DEFAULT 'phone'`).
   - Introduce `user_identities` (`id`, `user_id` FK → `users(id) ON DELETE CASCADE`, `provider`, `provider_subject`, `email`, `created_at`, `last_sign_in_at`, `UNIQUE (provider, provider_subject)`).
   - Verified email matching links multiple providers (e.g. Google + Apple) to the same `users.id` to prevent duplicate accounts.
   - **Safeguarding (`R-SAF-1`) & App Store Reviewer Bypass (`G-14`)**: Every new player—regardless of provider—must pass the 18+ DOB gate before booking or matchmaking. An audited reviewer bypass remains supported for App Store / Play Store review without a UK `+44` SIM.
3. **Dual-Mode Backend Persistence**:
   - **Production / Docker mode**: PostgreSQL 16 (`DATABASE_URL`) via Drizzle ORM + hand-written SQL migrations (`0001`–`0011`) + Redis 7 (`REDIS_URL`).
   - **Local offline mode**: Automatic disk-backed JSON snapshot (`apps/api/.data/local-state.json`) when Docker/PostgreSQL is offline so accounts, bookings, games, memberships, and messages survive API restarts during local development.

## Consequences
- Satisfies Apple App Store Review Guideline 4.8 out of the box when shipping Google Sign-In.
- Keeps 100% of identity, safeguarding, and booking data inside Rally's own UK PostgreSQL database with zero external Auth SaaS fees or data residency complications.
- Existing Phone OTP endpoints and contracts remain fully backward-compatible (`ADR-0011`).
- Mobile clients persist tokens in `expo-secure-store` (native) / `localStorage` (web) and prefill onboarding profile fields from OAuth claims.

## Alternatives considered
- **External Auth SaaS (Supabase Auth / Firebase Auth / Auth0 / Clerk)**: Rejected because it duplicates the user directory outside PostgreSQL, complicates UK GDPR 30-day erasure (`F19`), and adds vendor lock-in.
- **Google-only social login without Apple**: Rejected because Apple App Store Review Guideline 4.8 rejects iOS apps offering third-party social login without Sign in with Apple.
