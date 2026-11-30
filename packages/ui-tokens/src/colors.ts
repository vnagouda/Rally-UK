/**
 * Rally Design Tokens: Colors per ADR-0014 / Spec §13 (Amendment A-007)
 * Warm Apricot Mesh + Pure Alabaster + Glossy Obsidian + Emerald.
 * Preserves `brand.teal` and `neutral.slate` scales for `apps/admin`.
 */

export const colors = {
  brand: {
    // Primary Glossy Obsidian (#18181B -> #27272A)
    obsidian: {
      50: '#F4F4F5',
      100: '#E4E4E7',
      200: '#D4D4D8',
      300: '#A1A1AA',
      400: '#71717A',
      500: '#52525B',
      600: '#3F3F46',
      700: '#27272A', // Hover / Pressed Obsidian
      800: '#18181B', // Canonical Primary Obsidian
      900: '#111113', // Primary Ink / Deepest Obsidian
    },
    // Brand Accent: Warm Apricot (#EA580C / #F27438 / #F9B487, tint #FDE8DC)
    apricot: {
      50: '#FDE8DC', // Soft Apricot Tint
      100: '#FCE0CF',
      200: '#F9B487', // Soft Mesh Highlight
      300: '#F69A61',
      400: '#F27438', // Bright Apricot
      500: '#EA580C', // Canonical Brand Accent
      600: '#E85D26', // Mid Mesh Ribbon
      700: '#D94E1F', // Deep Mesh Apricot
      800: '#C83E12', // Deep Silk Ribbon
      900: '#9A2E0D',
    },
    // Positive / Live Status: Emerald (#16A34A, tint #DCFCE7)
    emerald: {
      50: '#DCFCE7',
      100: '#BBF7D0',
      500: '#16A34A',
      700: '#15803D',
    },
    // Preserved for `apps/admin` Tailwind preset compatibility (ADR-0008 / ADR-0014)
    teal: {
      50: '#E6F6F4',
      100: '#C2EAE5',
      200: '#9CE0D7',
      300: '#67CEC1',
      400: '#36BAAA',
      500: '#17A899',
      600: '#0F9D8F',
      700: '#0B7F74',
      800: '#0A625A',
      900: '#074540',
      950: '#032B27',
    },
    // Legacy Coral scale retained for non-breaking token consumers
    coral: {
      50: '#FDE8DC',
      100: '#FCE0CF',
      200: '#F9B487',
      300: '#F69A61',
      400: '#F27438',
      500: '#EA580C',
      600: '#D94E1F',
      700: '#C83E12',
      800: '#9A2E0D',
      900: '#7A240A',
    },
  },
  // Pure Alabaster surfaces
  surface: {
    page: '#F5F5F7',
    raised: '#FFFFFF',
    sunken: '#EFEFF2',
    subtle: '#F8F8FA',
  },
  // Warm Apricot Silk Mesh gradient stops
  mesh: {
    deepRibbon: '#C83E12',
    deep: '#D94E1F',
    mid: '#E85D26',
    apricot: '#F27438',
    midWave: '#F47A3E',
    soft: '#F9B487',
    lightWave: '#FCA976',
    warmBase: '#F3E7DF',
    coolBase: '#ECEEF2',
    pearlVeil: 'rgba(255, 248, 242, 0.55)',
    topScrim: 'rgba(24, 24, 27, 0.12)',
    stops: ['#D94E1F', '#F27438', '#F9B487', '#ECEEF2'] as const,
  },
  // Typography ink hierarchy
  ink: {
    primary: '#111113',
    secondary: '#52525B',
    muted: '#8E8E93',
    inactive: '#A1A1AA',
    inverse: '#FFFFFF',
  },
  // Neutrals: Alabaster/Zinc scale + preserved Slate scale for `apps/admin`
  neutral: {
    alabaster: {
      0: '#FFFFFF',
      25: '#F5F5F7',
      50: '#EFEFF2',
      75: '#F8F8FA',
      100: '#F4F4F5',
      200: '#E4E4E7',
      300: '#D4D4D8',
      400: '#A1A1AA',
      500: '#8E8E93',
      600: '#52525B',
      700: '#3F3F46',
      800: '#27272A',
      900: '#18181B',
      950: '#111113',
    },
    slate: {
      50: '#F8FAFC',
      100: '#F1F5F9',
      200: '#E2E8F0',
      300: '#CBD5E1',
      400: '#94A3B8',
      500: '#64748B',
      600: '#475569',
      700: '#334155',
      800: '#1E293B',
      900: '#0F172A',
    },
    white: '#FFFFFF',
    black: '#000000',
  },
  // Feedback Semantic Tokens
  feedback: {
    success: {
      50: '#DCFCE7',
      500: '#16A34A',
      700: '#15803D',
    },
    warning: {
      50: '#FEF3C7',
      500: '#D97706',
      700: '#B45309',
    },
    danger: {
      50: '#FEE2E2',
      500: '#DC2626',
      700: '#B91C1C',
    },
  },
} as const;

export type Colors = typeof colors;
