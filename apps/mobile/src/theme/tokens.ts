// Rally mobile design tokens (ADR-0014: Warm Apricot Mesh + Pure Alabaster + Glossy Obsidian).
import { Platform } from 'react-native';

export const colors = {
  // Pure Alabaster canvas & surfaces
  page: '#F5F5F7',
  surface: '#FFFFFF',
  surfaceSunken: '#EFEFF2',
  surfaceSubtle: '#F8F8FA',

  // Glossy Obsidian primary
  obsidian: '#18181B',
  obsidianHover: '#27272A',
  obsidianSubtle: '#F4F4F5',

  // Warm Apricot brand accent & mesh stops
  apricot: '#EA580C',
  apricotBright: '#F27438',
  apricotSoft: '#F9B487',
  apricotTint: '#FDE8DC',
  apricotMid: '#E85D26',
  apricotDeep: '#D94E1F',
  apricotRibbon: '#C83E12',
  meshWarmBase: '#F3E7DF',
  meshCoolBase: '#ECEEF2',

  // Positive / Live Emerald
  emerald: '#16A34A',
  emeraldTint: '#DCFCE7',

  // Typography ink hierarchy
  ink: '#111113',
  inkSecondary: '#52525B',
  inkMuted: '#8E8E93',
  inkInactive: '#A1A1AA',

  // Feedback
  white: '#FFFFFF',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',

  // Transition-safe neutral/splash keys for existing primitives
  cream: '#F5F5F7',
  teal950: '#18181B',
  slate900: '#111113',
  slate700: '#3F3F46',
  slate500: '#52525B',
  slate300: '#D4D4D8',
  slate100: '#EFEFF2',
  slate50: '#F8F8FA',
} as const;

export type ColorName = keyof typeof colors;

export const semantic = {
  light: {
    background: colors.page,
    surface: colors.surface,
    surfaceSunken: colors.surfaceSunken,
    surfaceSubtle: colors.surfaceSubtle,
    text: colors.ink,
    textSecondary: colors.inkSecondary,
    textMuted: colors.inkMuted,
    textMutedOnBackground: colors.inkSecondary,
    textOnPrimary: colors.white,
    textOnAccent: colors.white,
    primary: colors.obsidian,
    primaryHover: colors.obsidianHover,
    accent: colors.apricot,
    accentTint: colors.apricotTint,
    border: colors.slate300,
    link: colors.obsidian,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
  },
  dark: {
    background: '#111113',
    surface: '#18181B',
    surfaceSunken: '#27272A',
    surfaceSubtle: '#27272A',
    text: '#F5F5F7',
    textSecondary: '#D4D4D8',
    textMuted: '#A1A1AA',
    textMutedOnBackground: '#D4D4D8',
    textOnPrimary: '#111113',
    textOnAccent: '#FFFFFF',
    primary: '#FFFFFF',
    primaryHover: '#F4F4F5',
    accent: colors.apricotBright,
    accentTint: '#3A1D0E',
    border: '#3F3F46',
    link: '#FFFFFF',
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#F87171',
  },
} as const;

export const radii = {
  hero: 32,
  sheet: 28,
  card: 24,
  button: 16,
  input: 12,
  chip: 999,
  pill: 999,
} as const;

// 4 px scale: spacing[4] === 16
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const fonts = {
  display: 'Manrope_800ExtraBold',
  heading: 'Manrope_700Bold',
  body: 'Manrope_400Regular',
  bodyMedium: 'Manrope_500Medium',
  bodySemi: 'Manrope_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 32, lineHeight: 40 },
  h1: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 36 },
  h2: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28 },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16 },
} as const;

// Soft ambient diffused elevation (zero inset/clay borders)
export const shadows = {
  card: '0 12px 32px -12px rgba(17, 17, 19, 0.08)',
  raised: '0 16px 40px -12px rgba(17, 17, 19, 0.12)',
  pill: '0 4px 16px -4px rgba(17, 17, 19, 0.06)',
  obsidian: '0 8px 20px -6px rgba(24, 24, 27, 0.28)',
  obsidianPress: '0 4px 10px -4px rgba(24, 24, 27, 0.22)',
  apricot: '0 8px 20px -6px rgba(234, 88, 12, 0.24)',
  focusRing: '0 0 0 3px rgba(234, 88, 12, 0.20)',
  tabBar: '0 -8px 24px -8px rgba(17, 17, 19, 0.06)',
  switchThumb: '0 2px 6px rgba(17, 17, 19, 0.16)',
  // Legacy shape retained for src/components/ClaySurface compatibility
  light: {
    dark: { color: '#111113', opacity: 0.08, x: 0, y: 12, blur: 32 },
    highlight: { color: '#FFFFFF', opacity: 0, x: 0, y: 0, blur: 0 },
    sheen: 0,
    elevation: 6,
  },
  dark: {
    dark: { color: '#000000', opacity: 0.36, x: 0, y: 12, blur: 32 },
    highlight: { color: '#FFFFFF', opacity: 0, x: 0, y: 0, blur: 0 },
    sheen: 0,
    elevation: 6,
  },
} as const;

export const motion = {
  duration: {
    press: 120,
    fast: 150,
    base: 200,
    slow: 250,
    shimmer: 1400,
    splash: 1667,
    splashFade: 200,
    waveA: 9000,
    waveB: 13000,
    waveC: 17000,
  },
  // cubic-bezier control points, usable with Easing.bezier(...)
  easing: {
    press: [0.23, 1, 0.32, 1],
    standard: [0.2, 0, 0, 1],
    out: [0.16, 1, 0.3, 1],
    in: [0.7, 0, 0.84, 0],
    inOut: [0.65, 0, 0.35, 1],
  },
  spring: {
    pop: { stiffness: 180, damping: 14, mass: 1 },
    calm: { stiffness: 150, damping: 16, mass: 1 },
    press: { stiffness: 320, damping: 24, mass: 1 },
  },
  pressScale: 0.97,
} as const;

export const skeleton = {
  base: '#EFEFF2',
  highlight: '#FFFFFF',
  highlightOpacity: 0.75,
  angleDeg: 20,
  sweepMs: 1400,
  bandWidth: 0.4,
} as const;

// Skill levels 1 to 7: warm Alabaster -> Apricot -> Obsidian progression with AA contrast.
export const levels = [
  { level: 1, label: 'Beginner', bg: '#EFEFF2', ink: '#111113' },
  { level: 2, label: 'Improver', bg: '#FDE8DC', ink: '#9A2E0D' },
  { level: 3, label: 'Casual', bg: '#F9B487', ink: '#111113' },
  { level: 4, label: 'Intermediate', bg: '#F27438', ink: '#111113' },
  { level: 5, label: 'Advanced', bg: '#EA580C', ink: '#FFFFFF' },
  { level: 6, label: 'County', bg: '#27272A', ink: '#FFFFFF' },
  { level: 7, label: 'Elite', bg: '#18181B', ink: '#FFFFFF' },
] as const;

// True when the app runs on the New Architecture (Fabric), where the boxShadow style prop is available.
export const isFabric: boolean = (globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager != null;
export const supportsBoxShadow: boolean = isFabric && (Platform.OS !== 'android' || Number(Platform.Version) >= 28);
export const supportsInsetShadow: boolean = isFabric && (Platform.OS !== 'android' || Number(Platform.Version) >= 29);

export const tokens = { colors, semantic, radii, spacing, fonts, type, shadows, motion, skeleton, levels } as const;
export default tokens;
