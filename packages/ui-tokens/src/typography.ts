/**
 * Rally Design Tokens: Typography per ADR-0014 / Amendment A-007
 * Display & UI: Bundled Manrope weights (400Regular, 500Medium, 600SemiBold, 700Bold, 800ExtraBold)
 * Scale: 32 / 28 / 22 / 18 / 16 / 14 / 12 px
 */

const MANROPE_STACK =
  "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

export const typography = {
  fonts: {
    display: {
      name: 'Manrope_800ExtraBold',
      family: MANROPE_STACK,
      weight: '800',
    },
    heading: {
      name: 'Manrope_700Bold',
      family: MANROPE_STACK,
      weight: '700',
    },
    body: {
      regular: {
        name: 'Manrope_400Regular',
        family: MANROPE_STACK,
        weight: '400',
      },
      medium: {
        name: 'Manrope_500Medium',
        family: MANROPE_STACK,
        weight: '500',
      },
      semiBold: {
        name: 'Manrope_600SemiBold',
        family: MANROPE_STACK,
        weight: '600',
      },
      bold: {
        name: 'Manrope_700Bold',
        family: MANROPE_STACK,
        weight: '700',
      },
      extraBold: {
        name: 'Manrope_800ExtraBold',
        family: MANROPE_STACK,
        weight: '800',
      },
    },
  },
  scale: {
    display: {
      fontSize: 32,
      lineHeight: 40,
      letterSpacing: -0.64,
    },
    h1: {
      fontSize: 28,
      lineHeight: 36,
      letterSpacing: -0.56,
    },
    h2: {
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.32,
    },
    h3: {
      fontSize: 18,
      lineHeight: 24,
      letterSpacing: -0.18,
    },
    body: {
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: 0,
    },
    caption: {
      fontSize: 14,
      lineHeight: 20,
      letterSpacing: 0,
    },
    micro: {
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.16,
    },
  },
} as const;

export type Typography = typeof typography;
