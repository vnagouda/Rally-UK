# 0014 — Warm Apricot Mesh, Pure Alabaster & Glossy Obsidian Mobile UI Redesign
- Status: Accepted
- Date: 2026-11-26
- Spec refs: §13, §5.1 (P01–P31), Amendment A-007

## Context
Spec v1.0 §13 originally specified a Teal (`#0F9D8F`) / Coral (`#FF6F59`) / Barlow Condensed / Claymorphism visual system. Over Slices S0–S5, three-way token drift accumulated across `packages/ui-tokens` (Teal/Coral/Barlow), `apps/mobile/tailwind.config.js` (Oatmeal `#F6F4EF` / Sage `#3F6D63` / Manrope), and `apps/mobile/src/theme/tokens.ts` (Cream `#FBF7F0` / Teal / Barlow). Furthermore, `apps/mobile` carried a 5-tab bottom bar with a bulky teal pill bubble, clay inset shadows paired with `1px` grey wireframe borders, and grey dashed `PhotoPlaceholder` rectangles on venue/court cards.

Meanwhile, `apps/admin` consumes `sportsappTailwindPreset` from `@sportsapp/ui-tokens/tailwind` solely for `teal-*` and `slate-*` utility classes and must remain visually unchanged.

## Decision
1. **Unified Palette & Typography (`DESIGN.md`, `@sportsapp/ui-tokens`, `apps/mobile`)**:
   - Adopt **Pure Alabaster** (`#F5F5F7` page canvas, `#FFFFFF` elevated surfaces, `#EFEFF2` / `#F8F8FA` sunken wells), **Glossy Obsidian** (`#18181B` primary, `#27272A` hover/pressed), **Warm Apricot Mesh** (`#D94E1F` → `#F27438` → `#F9B487` → `#ECEEF2`, accent `#EA580C`, tint `#FDE8DC`), and **Emerald** (`#16A34A`, tint `#DCFCE7`).
   - Standardize typography on bundled **Manrope** weights (`400Regular`, `500Medium`, `600SemiBold`, `700Bold`, `800ExtraBold`) across both `@sportsapp/ui-tokens` and `apps/mobile`.
   - Replace brown clay and `inset` shadows with **soft ambient diffused shadows** (`0 12px 32px -12px rgba(17, 17, 19, 0.08)` for cards, `0 16px 40px -12px rgba(17, 17, 19, 0.12)` for raised hero overlap/modals, `0 4px 16px -4px rgba(17, 17, 19, 0.06)` for pills) and ban `1px` grey wireframe borders under shadows.
2. **Admin Preset Compatibility**:
   - Preserve `colors.brand.teal` (`50..950`) and `colors.neutral.slate` (`50..900`) untouched on `sportsappTailwindPreset` (`packages/ui-tokens/src/tailwind.ts`) so `apps/admin` builds and renders identically with zero modifications.
3. **Mobile Navigation Restructure & Shared Hero/Banner Primitives**:
   - Restructure `apps/mobile/app/(main)/_layout.tsx` and `BottomTabBar.tsx` to 4 balanced bottom tabs (`Home`, `Book`, `My Games`, `Inbox`) with solid `#18181B` active icons/labels and `#A1A1AA` inactive stroke icons, hiding `profile` from the bottom bar (`href: null`) and exposing it via `<TopBarAvatar />` (tappable avatar + skill pill in the top-right bar) with circular elevated back navigation on sub-screens.
   - Introduce `<SilkWaveHero />` (pre-rendered oversized SVG wave layers animated strictly on GPU `transform`/`opacity` over `9s`/`13s`/`17s` sinusoidal cycles, pausing on blur/`AppState` background and freezing on `ReduceMotion`) and `<CourtBanner />` (architectural court geometry fading into `#FFFFFF` to replace `PhotoPlaceholder`).
4. **No Functional or Spec Logic Changes**:
   - All non-negotiable domain rules (`R-GAME-1`, `R-PAY-*`, `R-HOLD-*`, `R-SPLIT-*`, `R-SAF-*`, `R-TIME-*`, `2–8` stepper per ADR-0013), 12 `<KeyboardAwareScroll>` screens, and API contracts remain unchanged.

## Consequences
- Eliminates three-way token drift across `packages/ui-tokens`, `apps/mobile/tailwind.config.js`, and `apps/mobile/src/theme/tokens.ts`.
- `apps/admin` builds cleanly with zero visual regression.
- `packages/ui-tokens/test/tokens.test.ts` and `tests/e2e/tier1-feature-coverage/cluster1-monorepo.spec.ts` (`TC-T1-MONO-05`) are updated alongside this ADR to assert the canonical tokens.

## Alternatives considered
- **Leaving Teal/Coral in `packages/ui-tokens` while diverging `apps/mobile`**: Rejected because it preserves multi-source token drift and violates Spec governance.
- **Migrating `apps/admin` simultaneously**: Rejected as out of scope and unnecessary risk to verified club/platform admin flows.
