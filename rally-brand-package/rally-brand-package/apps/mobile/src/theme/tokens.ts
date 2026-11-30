// Rally design tokens. Single source of truth for colour, shape, depth and motion.
import { Platform } from 'react-native';

export const colors = {
  teal50: '#E6F6F4', teal100: '#C5ECE7', teal300: '#5FD0C4', teal400: '#2FBFB0', teal500: '#19B5A5',
  teal600: '#0F9D8F', teal700: '#0B7F74', teal800: '#086B62', teal900: '#06433D', teal950: '#032B27',
  coral400: '#FF8A75', coral500: '#FF6F59', coral600: '#E85A45', coral700: '#C94733',
  slate900: '#1E293B', slate700: '#334155', slate500: '#64748B', slate300: '#CBD5E1', slate100: '#F1F5F9', slate50: '#F8FAFC',
  cream: '#FBF7F0', white: '#FFFFFF',
  success: '#16A34A', warning: '#D97706', danger: '#DC2626',
} as const;

export type ColorName = keyof typeof colors;

// Semantic roles. textMuted (slate500) passes AA on white cards only; on the cream background use textMutedOnBackground.
// Pairs marked AA pass 4.5:1; "large" pairs pass 3:1 and are for 18 px+ bold text and icons only.
export const semantic = {
  light: {
    background: colors.cream, surface: colors.white, surfaceSunken: colors.slate100,
    text: colors.slate900, textMuted: colors.slate500, textMutedOnBackground: colors.slate700, textOnPrimary: colors.white, textOnAccent: colors.teal950,
    primary: colors.teal700, primaryLarge: colors.teal600, accent: colors.coral500, border: colors.slate300,
    link: colors.teal700, success: colors.success, warning: colors.warning, danger: colors.danger,
  },
  dark: {
    background: colors.teal950, surface: '#0A3A35', surfaceSunken: '#052723',
    text: colors.slate50, textMuted: colors.slate300, textMutedOnBackground: colors.slate300, textOnPrimary: colors.teal950, textOnAccent: colors.teal950,
    primary: colors.teal300, primaryLarge: colors.teal400, accent: colors.coral400, border: '#14504A',
    link: colors.teal300, success: '#4ADE80', warning: '#FBBF24', danger: '#F87171',
  },
} as const;

export const radii = { card: 24, button: 16, chip: 999, input: 14, sheet: 28 } as const;

// 4 px scale: spacing[4] === 16
export const spacing = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

export const fonts = {
  display: 'BarlowCondensed_700Bold',
  body: 'Barlow_500Medium',
  bodySemi: 'Barlow_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42 },
  h1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  h2: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  title: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
} as const;

// Clay depth: one dark shadow down-right, one light highlight up-left.
export const shadows = {
  light: {
    dark: { color: '#06433D', opacity: 0.18, x: 6, y: 8, blur: 16 },
    highlight: { color: '#FFFFFF', opacity: 0.9, x: -5, y: -5, blur: 12 },
    sheen: 0.35, // top-left white sheen inside the surface
    elevation: 6,
  },
  dark: {
    dark: { color: '#000000', opacity: 0.45, x: 6, y: 8, blur: 16 },
    highlight: { color: '#FFFFFF', opacity: 0.06, x: -4, y: -4, blur: 10 },
    sheen: 0.08,
    elevation: 6,
  },
} as const;

export const motion = {
  duration: { press: 120, fast: 180, base: 240, slow: 360, shimmer: 1400, splash: 1667, splashFade: 200 },
  // cubic-bezier control points, usable with Easing.bezier(...)
  easing: { standard: [0.2, 0, 0, 1], out: [0.16, 1, 0.3, 1], in: [0.7, 0, 0.84, 0], inOut: [0.65, 0, 0.35, 1] },
  spring: { pop: { stiffness: 180, damping: 12, mass: 1 }, calm: { stiffness: 150, damping: 15, mass: 1 }, press: { stiffness: 300, damping: 22, mass: 1 } },
  pressScale: 0.98,
} as const;

export const skeleton = { base: '#E6F6F4', highlight: '#FFFFFF', highlightOpacity: 0.7, angleDeg: 20, sweepMs: 1400, bandWidth: 0.4 } as const;

// Skill levels 1 to 7: background and the number colour that passes contrast on it.
export const levels = [
  { level: 1, label: 'Beginner', bg: '#C5ECE7', ink: '#032B27' },
  { level: 2, label: 'Improver', bg: '#5FD0C4', ink: '#032B27' },
  { level: 3, label: 'Casual', bg: '#19B5A5', ink: '#032B27' },
  { level: 4, label: 'Intermediate', bg: '#0B7F74', ink: '#FFFFFF' },
  { level: 5, label: 'Advanced', bg: '#06433D', ink: '#FFFFFF' },
  { level: 6, label: 'County', bg: '#FF6F59', ink: '#032B27' },
  { level: 7, label: 'Elite', bg: '#E85A45', ink: '#032B27' },
] as const;

// True when the app runs on the New Architecture (Fabric), where the boxShadow style prop is available.
export const isFabric: boolean = (globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager != null;
export const supportsBoxShadow: boolean = isFabric && (Platform.OS !== 'android' || Number(Platform.Version) >= 28);
export const supportsInsetShadow: boolean = isFabric && (Platform.OS !== 'android' || Number(Platform.Version) >= 29);

export const tokens = { colors, semantic, radii, spacing, fonts, type, shadows, motion, skeleton, levels } as const;
export default tokens;
