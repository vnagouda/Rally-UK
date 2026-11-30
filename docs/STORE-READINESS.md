# Rally — Production App Store & Google Play Store Readiness Runbook

Canonical pre-submission checklist for publishing **Rally** (`apps/mobile`) to the **Apple App Store** and **Google Play Store** alongside `apps/api` and `apps/admin`.

---

## 1. Completed in Codebase

| Store Requirement | Status | Implementation |
|---|---|---|
| **EAS Build Profiles (APK Preview + Store Production)** | ✅ Ready | `apps/mobile/eas.json` (`preview` builds direct-install Android `.apk`; `production` builds Play Store `.aab` and App Store `.ipa` with `autoIncrement: true`) |
| **OTA Update Safety (`runtimeVersion`)** | ✅ Ready | `apps/mobile/app.json` (`runtimeVersion.policy: "appVersion"`) |
| **Apple Privacy Manifest & Usage Strings** | ✅ Ready | `apps/mobile/app.json` (`ITSAppUsesNonExemptEncryption: false`, `NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPrivacyAccessedAPITypes`) |
| **Apple Guideline 4.8 (Sign in with Apple Parity)** | ✅ Ready | `AuthProviderButtons.tsx` (Obsidian Apple + Alabaster Google + Apricot UK Phone) + `POST /v1/auth/oauth/{apple,google}` JWKS verification |
| **Option A 18+ Safeguarding Gate (`R-SAF-1`)** | ✅ Ready | Mandatory 18+ confirmation during Google/Apple/Phone onboarding; under-18 attempts rejected (`403 UNDERAGE_NOT_ELIGIBLE`: *"Not eligible — Rally is for players aged 18 and over."*) with 30-day lockout (`signup_blocks`) |
| **Apple Guideline 5.1.1(v) & Google Play Account Deletion** | ✅ Ready | In-app `DELETE /v1/me` in `Settings` (`apps/mobile/app/settings.tsx`) with upcoming-booking guard (`409 HAS_UPCOMING`) and 30-day PII erasure |
| **UK GDPR Data Export (`F19`)** | ✅ Ready | `POST /v1/me/data-export` accessible in `Settings` |
| **UGC Moderation (`R-SAF-4`, `R-SAF-5`, `R-REP-1`)** | ✅ Ready | Participant-only Game Chat with PII filter, Player Block (`POST /v1/users/:id/block`), and Safeguarding Report (`POST /v1/reports`) |
| **App Store Reviewer Demo Account (`G-14`)** | ✅ Ready | `+447700900999` / OTP `123456` logs into seeded `usr_reviewer_demo` with live WRFC courts & open games |
| **Production API Container** | ✅ Ready | Multi-stage `apps/api/Dockerfile` running `node dist/main.js` (API) and `node dist/worker.js` (BullMQ worker) |

---

## 2. Pre-Submission Operator Checklist (Credentials & Cloud)

1. **Bundle Identifier & EAS Project Link:**
   - Replace `"com.example.rally"` in `apps/mobile/app.json` (`ios.bundleIdentifier` & `android.package`) with your final reverse-DNS identifier (e.g. `uk.co.rallybadminton.app`).
   - Run `cd apps/mobile && npx eas-cli init`.
2. **Deploy Backend (`apps/api`) & Admin (`apps/admin`):**
   - Provision managed **PostgreSQL 16 (PostGIS + `btree_gist`)** + **Redis 7** on Railway/Render (EU/UK) or AWS London (`eu-west-2`), apply migrations `0001`–`0011`, and set production `.env` secrets (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `OAUTH_PROVIDER=live`, `OTP_PROVIDER=twilio`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET_CONNECT`, `STRIPE_WEBHOOK_SECRET_PLATFORM`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`).
   - Set `EXPO_PUBLIC_API_URL` in `eas.json` (`preview.env` and `production.env`) to your live HTTPS API domain.
3. **WRFC Club Onboarding:**
   - Upload WRFC's active member roster CSV (`membershipNumber,surname,email,expiresAt`) in Admin `A11` (`POST /v1/club/club_wrfc/memberships/import`).
   - Complete WRFC's Stripe Connect Standard onboarding in Admin `A12`.
4. **Build & Submit:**
   ```powershell
   # Direct-install Android APK for QA & WRFC demo
   cd apps\mobile
   npx.cmd eas-cli build --platform android --profile preview

   # Production App Store (.ipa) & Google Play (.aab) builds
   npx.cmd eas-cli build --platform all --profile production
   npx.cmd eas-cli submit --platform all --profile production
   ```
5. **Apple App Review Notes (Copy-Paste Ready):**
   - **Guideline 3.1.1 (Payments):** Rally uses Stripe Connect strictly for physical, real-world badminton court bookings and shared court-fee splits at UK sports clubs (e.g. Wimbledon Racquets & Fitness Club). No digital goods or subscriptions are sold in-app.
   - **Demo Login (`G-14`):** Tap *Continue with Phone Number*, enter `+44 7700 900999`, and enter verification code `123456` to access a seeded player account with live WRFC courts and open games.
