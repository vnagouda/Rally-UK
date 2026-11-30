# 0009 — Mobile: Expo dev-client builds via EAS
- Status: Accepted
- Date: 2026-11-10
- Spec refs: §9.11, §10.5, §10.8, §16.2 C9

## Context
`apps/mobile/AGENTS.md` pins Expo SDK 54 because the store version of Expo Go was stuck on SDK 54.
The Spec needs native config that Expo Go cannot provide for production use: Stripe PaymentSheet with
Apple Pay merchant IDs / Google Pay, SMS OTP autofill, maps keys, universal links, push credentials.

## Decision
- Move to **development builds** (`expo-dev-client`) built by **EAS Build** (cloud iOS builds, no Mac needed).
- Still the managed workflow with config plugins (no ejected native folders committed).
- EAS profiles: `development`, `preview` (internal), `production`; EAS Update channels `staging` and `production`;
  `runtimeVersion` policy `fingerprint` so OTA updates never reach an incompatible binary.
- Once dev builds are in place, the Expo Go SDK pin no longer applies; upgrade SDKs on the normal cadence
  (`docs/ENGINEERING-STANDARDS.md` §5).

## Consequences
- Every native dependency change needs a new build; JS-only fixes ship via EAS Update.
- Until S0 completes the switch, keep SDK 54 (existing note in `apps/mobile/AGENTS.md`).

