# 0004 — Double-booking prevention: Redis hold + Postgres exclusion constraint; slot templates
- Status: Accepted (supersedes materialised `SLOTS` + partial unique index)
- Date: 2026-11-10
- Spec refs: §6.2, §6.12, §9.4, §16.2 C2/C3, R-HOLD-*, R-TIME-*

## Context
Redis locks alone can be lost; holds can expire before slow webhooks. Materialised slot rows break on DST
transitions and every pricing/hours change, and can't represent variable durations cleanly.

## Decision
- **Holds**: Redis `SET NX PX` per range plus per slot unit (acquired in ascending order), and a
  `pending_payment` booking row inserted in the same request. Redis is the fast path only.
- **Source of truth**: `bookings.during tstzrange` with
  `EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment','confirmed'))`; half-open ranges.
- Bookings vs `court_blocks` cross-table overlap: per-facility advisory lock in both write paths (see AMENDMENTS G-07).
- If Redis is down, holds fall back to DB-only with an alert.
- **No materialised slots**: `slot_templates` (local wall-clock) + computed availability, DST handled by a tz library
  (spring-forward hour skipped, autumn hour duplicated as GMT/BST).

## Consequences
- Requires `btree_gist`; constraints written in raw SQL migrations (ADR-0005).
- k6 test: 200 concurrent holds → exactly 1 success.
- DST fixtures for 28 Mar 2027 and 31 Oct 2027 in unit tests.

