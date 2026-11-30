# 0007 — Auth: Twilio Verify OTP + own JWT
- Status: Accepted (supersedes Firebase Phone Auth in the old ARCHITECTURE.md)
- Date: 2026-11-10
- Spec refs: §9.2, F1, P02–P03, R-SAF-2, §16.2 C1

## Decision
- Players sign in with **UK phone OTP via Twilio Verify** (Lookup line-type check for VoIP is a Should).
- API mints its own **access JWT (RS256, 15 min, claims `sub`, `role`, `ver`)** and an **opaque refresh token
  (30 days, rotating, stored hashed, family-based reuse detection)**. Mobile stores tokens in Expo SecureStore.
- Rate limits: OTP send 5/h per phone, 20/h per IP; verify 10/15 min; 5 attempts then 15-min lockout.
- Staff/admin use a separate audience with email + argon2id + TOTP.
- **No Sign in with Apple** while OTP is the only login (Apple 4.8). Adding any social login makes it mandatory.

## Consequences
- One vendor (Twilio) for OTP and SMS notifications; SMS-pumping fraud controls needed.
- The OTP provider sits behind an `OtpPort` (ADR-0010) so a fake adapter works locally and Firebase/others remain swappable.

