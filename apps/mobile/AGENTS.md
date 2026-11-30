# Mobile Agent Rules (`apps/mobile`)

Inherits all rules from root `AGENTS.md`. Mobile-specific additions:

## Expo SDK & dev builds
- Read the exact versioned Expo docs at https://docs.expo.dev/versions/v54.0.0/ before writing code.
- Currently pinned to **SDK 54** (Expo Go on the stores was stuck on SDK 54).
- **Planned in S0 (ADR-0009):** move to `expo-dev-client` builds via EAS (required for Stripe PaymentSheet with
  Apple Pay / Google Pay, SMS autofill, maps, universal links). Once dev builds are in place, the Expo Go pin is
  lifted and SDK upgrades follow `docs/ENGINEERING-STANDARDS.md` §5. Until then, do not bump past SDK 54.

## Screen & UX rules (Spec §5, §13)
- 5 tabs: **Book · Play · My Games · Inbox · Profile**. Events is Phase 2 behind `events_enabled` (not a tab).
  There is **no standalone "Host a game" screen** (Spec C5) — opening a game lives in P10 checkout and the P19 sheet.
- Implement every universal state from Spec §5.0 (loading skeleton ≥300 ms, empty, partial, offline read-only,
  session expired, permission denied, 429, maintenance, forced update). **Never queue mutations offline.**
- Use `packages/ui-tokens` + `components/ds`; wrap elevated surfaces in `<ClaySurface level={1|2|3}>` — never set shadows directly in screens.
- Accessibility: 44×44 pt targets, screen-reader labels, 200% dynamic type, no colour-only status, reduced motion.
- Store only tokens in Expo SecureStore; no secrets in the bundle; all copy via en-GB i18n keys, 24 h time, miles, GBP with 2 decimals.
