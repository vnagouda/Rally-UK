# 0002 — Product scope: badminton-first, 18+, multi-club, game requires booking
- Status: Accepted (supersedes the scope in the pre-2026-11-10 CLAUDE.md)
- Date: 2026-11-10
- Spec refs: §1, §3, §16.2 C5/C6/C8/C12, R-GAME-1, R-SAF-1

## Context
The earlier scope was multi-sport booking + matchmaking + events, with games independent of bookings
and a standalone "Host a game" screen. The Spec narrows this to prove one core loop at one pilot club.

## Decision
- **Badminton only at launch**, but sport-config-driven (`sports.config`, `sport_levels`) so other sports need config, not code.
- **Multi-club tenancy**: `clubs` (tenant) → `venues` (sites) → `facilities` (courts).
- **A game requires a confirmed booking** (`booking_id NOT NULL UNIQUE`). "Host a game" as a standalone flow is removed; its fields live in checkout (P10) and the P19 sheet.
- **Adults (18+) only** at launch. Juniors are Phase 3 with parent-linked accounts.
- **Events, self-serve onboarding, Express accounts, friends**: Phase 2 behind feature flags.
- Won't (now): loyalty points, wallet/stored credit, other sports.

## Consequences
- Mobile: remove `host.tsx` route and Events tab; tabs become Book · Play · My Games · Inbox · Profile.
- Old `GameType` (SOCIAL_FREE/OPEN_PAID), `Recurrence`, `GameInvite` models are dropped.
- Fake games are impossible by construction (no paid booking → no game).

