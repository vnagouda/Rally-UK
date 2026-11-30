# DESIGN.md — Rally Design System

**Aesthetic Direction:** Warm Apricot Mesh + Pure Alabaster + Glossy Obsidian  
**Authority:** `ADR-0014` · Spec Amendment `A-007` · Single source of truth: `packages/ui-tokens` (`@sportsapp/ui-tokens`)

---

## 1. Visual Identity & Surface Philosophy

Rally (`apps/mobile`) combines sunlit court warmth with crisp architectural restraint:

- **Pure Alabaster Canvas (`#F5F5F7`)**: Calm, daylight-legible page background that lets pure white elevated surfaces (`#FFFFFF`) breathe without wireframe borders.
- **Warm Apricot Silk Mesh (`#C83E12` → `#D94E1F` → `#E85D26` → `#F27438` → `#F9B487` → `#F3E7DF` → `#ECEEF2`)**: Reserved exclusively for the Home hero (`<SilkWaveHero />`), WRFC Digital Member Pass (`e-Card`), and Profile athlete header.
- **Glossy Obsidian (`#18181B` → `#27272A`)**: Primary CTAs, active filter pills, and active navigation icons — high contrast (`> 14:1` with `#FFFFFF` text) and grounded tactile weight.
- **Borderless Elevation**: Surfaces separate via soft ambient diffused shadows (`0 12px 32px -12px rgba(17, 17, 19, 0.08)`). `1px` grey `#E5E7EB` wireframe borders, muddy brown clay shadows, `inset` shadows, and nested card-on-card containers are banned.

> **Admin Isolation (`apps/admin`):** The club & platform web dashboard continues using Tailwind's `teal-*` (`50..950`) and `slate-*` (`50..900`) scales from `@sportsapp/ui-tokens/tailwind` (`sportsappTailwindPreset`) unchanged.

---

## 2. Color Tokens

### Surfaces & Canvas
| Token | Hex | Role |
|---|---|---|
| `surface.page` / `bg-page` | `#F5F5F7` | Root app canvas |
| `surface.raised` / `bg-surface` | `#FFFFFF` | Elevated cards, pills, sheets, modals |
| `surface.sunken` / `bg-surface-sunken` | `#EFEFF2` | Sunken wells, inputs, segmented tracks |
| `surface.subtle` / `bg-surface-subtle` | `#F8F8FA` | Subtle detail containers & list Wells |

### Brand & Semantic Accents
| Token | Hex | Role |
|---|---|---|
| `obsidian` / `primary` | `#18181B` | Primary capsule CTAs, active tabs, selected chips |
| `obsidian.hover` | `#27272A` | Pressed / hover state for Obsidian controls |
| `obsidian.subtle` | `#F4F4F5` | Neutral subtle badge / inactive well |
| `apricot` / `accent` | `#EA580C` | Brand accent, highlight badges, active indicators |
| `apricot.bright` | `#F27438` | Mid-mesh highlight & interactive accent |
| `apricot.soft` | `#F9B487` | Soft apricot gradient highlight |
| `apricot.subtle` | `#FDE8DC` | Warm tint pill background (pair with `#C83E12` / `#9A2E0D` text for `≥4.5:1` AA contrast) |
| `emerald` | `#16A34A` | Positive / live status, instant join confirmation |
| `emerald.subtle` | `#DCFCE7` | Positive pill tint (pair with `#15803D` text) |
| `warning` | `#D97706` | Amber notice / cutoff alerts (tint `#FEF3C7`) |
| `danger` | `#DC2626` | Destructive / error states (tint `#FEE2E2`) |

### Typography Ink
| Token | Hex | Contrast on `#FFFFFF` |
|---|---|---|
| `ink.primary` | `#111113` | `18.8:1` (AAA) |
| `ink.secondary` | `#52525B` | `7.5:1` (AAA) |
| `ink.muted` | `#8E8E93` | `3.3:1` (large/metadata labels only; use `ink.secondary` for body copy `<18px`) |
| `ink.inactive` | `#A1A1AA` | Inactive bottom-tab stroke icons |

### Silk Mesh Gradient Stops
- **Deep Ribbon**: `#C83E12` → `#E85D26`
- **Core Mesh Stops**: `#D94E1F` → `#F27438` → `#F9B487` → `#ECEEF2`
- **Mid Apricot Wave**: `#F47A3E` → `#FCA976`
- **Pearl Specular Veil**: `rgba(255, 248, 242, 0.55)` over `#F3E7DF` → `#ECEEF2`
- **Top Readability Scrim**: `rgba(24, 24, 27, 0.12)`

---

## 3. Typography (`Manrope`)

All weights are bundled locally via `@expo-google-fonts/manrope` (`Manrope_400Regular`, `Manrope_500Medium`, `Manrope_600SemiBold`, `Manrope_700Bold`, `Manrope_800ExtraBold`). Always select weight via `fontFamily` in React Native rather than relying on synthetic `fontWeight`.

| Scale | Size / Line | Letter Spacing | Weight Token |
|---|---|---|---|
| `display` | `32px / 40px` | `-0.64px` | `Manrope_800ExtraBold` (`font-manrope-extrabold`) |
| `h1` | `28px / 36px` | `-0.56px` | `Manrope_700Bold` (`font-manrope-bold`) |
| `h2` | `22px / 28px` | `-0.32px` | `Manrope_700Bold` (`font-manrope-bold`) |
| `h3` | `18px / 24px` | `-0.18px` | `Manrope_700Bold` (`font-manrope-bold`) |
| `body` | `16px / 24px` | `0px` | `Manrope_400Regular` / `500Medium` |
| `caption` | `14px / 20px` | `0px` | `Manrope_500Medium` / `600SemiBold` |
| `micro` | `12px / 16px` | `+0.16px` | `Manrope_600SemiBold` |

Tracking stays strictly within `-0.04em` floor. Monetary amounts (`£10.00`) and countdowns use `fontVariant: ['tabular-nums']`.

---

## 4. Shape, Spacing & Elevation

### Spacing (4px Grid)
`4`, `8`, `12`, `16` (default screen edge padding), `20`, `24`, `32`, `40`, `48`, `64`. Prefer `gap` over ad-hoc margins.

### Radii
Pair every non-capsule radius with `borderCurve: 'continuous'` on native views where applicable.
- `hero`: `32px` (`<SilkWaveHero />` bottom corners)
- `sheet`: `28px`
- `card`: `24px`
- `lg`: `22px`
- `button`: `16px` (`md` / capsule `999px` for primary pills)
- `input`: `12px`
- `chip` / `pill`: `999px`

### Ambient Diffused Shadows (`apps/mobile/components/ds/shadows.ts`)
| Token | CSS / RN `boxShadow` | Usage |
|---|---|---|
| `shadows.card` | `0 12px 32px -12px rgba(17, 17, 19, 0.08)` | Match cards, venue cards, info cards |
| `shadows.raised` | `0 16px 40px -12px rgba(17, 17, 19, 0.12)` | Hero overlap card, modals, sheets |
| `shadows.pill` | `0 4px 16px -4px rgba(17, 17, 19, 0.06)` | Quick-action pills, circular back/bell buttons, chips |
| `shadows.obsidian` | `0 8px 20px -6px rgba(24, 24, 27, 0.28)` | Primary Obsidian CTA capsules |
| `shadows.obsidianPress` | `0 4px 10px -4px rgba(24, 24, 27, 0.22)` | Pressed Obsidian CTA |
| `shadows.apricot` | `0 8px 20px -6px rgba(234, 88, 12, 0.24)` | Warm Apricot highlight badges/CTAs |
| `shadows.focusRing` | `0 0 0 3px rgba(234, 88, 12, 0.20)` | Input focus state |
| `shadows.tabBar` | `0 -8px 24px -8px rgba(17, 17, 19, 0.06)` | Bottom navigation bar |
| `shadows.switchThumb` | `0 2px 6px rgba(17, 17, 19, 0.16)` | Toggle switch thumb |

---

## 5. Navigation & Component Architecture

- **4-Tab Bottom Bar (`BottomTabBar.tsx`)**: `Home` (`games`), `Book` (`book`), `My Games` (`bookings`), `Inbox` (`inbox`). Active state uses solid `#18181B` obsidian icons + bold `#18181B` labels; inactive state uses `#A1A1AA` stroke icons. No teal pill bubble. Tab switches use `animation: 'none'`.
- **Top Bar (`TopBarAvatar.tsx`)**: Consistent top-right User Avatar + Skill pill (`Lvl X.X`) on top-level screens opening `/profile` (`apps/mobile/app/profile/index.tsx`); circular elevated `#FFFFFF` `←` back button (`40×40`, `shadows.pill`) on Profile and sub-screens.
- **Court Hero Banners (`CourtBanner.tsx`)**: Replaces grey dashed `PhotoPlaceholder` rectangles with crisp architectural court SVG linework fading smoothly via `LinearGradient` into `#FFFFFF`.
- **No Emoji Chrome / No Spec Codes**: All UI pills, badges, and buttons use crisp `2px` vector SVG stroke icons (`react-native-svg`) and en-GB player-facing copy.

---

## 6. Motion & Compatibility Guardrails

- **GPU-Only `<SilkWaveHero />`**: Pre-render oversized curved SVG wave layers and animate strictly via `transform` (`translateX`, `translateY`, `rotate`, `scale`) and `opacity` on prime-staggered sinusoidal cycles (`9000ms`, `13000ms`, `17000ms`, `Easing.inOut(Easing.sin)`), moving `±22px` and `±4°`. Never mutate SVG `d` strings or gradient arrays per frame.
- **React Compiler & Lifecycle**: Use Reanimated `.get()` / `.set()` (since `experiments.reactCompiler: true` is enabled in `app.json`). Pause animations automatically when `!useIsFocused()` or `AppState !== 'active'`, and freeze cleanly on a resting frame when `useReducedMotion()` is enabled.
- **Press Feedback**: Interactive buttons, chips, and cards scale to `0.97` over `120ms` (`cubic-bezier(0.23, 1, 0.32, 1)`), honoring `ReduceMotion`.
- **Expo Go Safety**: Never use NativeWind Tailwind `transition-*` or `animate-*` utility classes that pull unsupported CSS interop worklets on Android Expo Go. Preserve `<KeyboardAwareScroll>` across all 12 form/chat screens.
