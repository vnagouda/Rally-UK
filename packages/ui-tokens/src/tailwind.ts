import { colors } from './colors.js';
import { radii } from './radii.js';
import { typography } from './typography.js';
import { elevations } from './elevations.js';

/**
 * Shared Tailwind preset for NativeWind (apps/mobile) and Tailwind (apps/admin).
 * CRITICAL: Preserves `teal` (50..950) and `slate` (50..900) scales untouched for `apps/admin`.
 */
export const sportsappTailwindPreset = {
  theme: {
    extend: {
      colors: {
        // Preserved scales for apps/admin
        teal: colors.brand.teal,
        slate: colors.neutral.slate,
        // Warm Apricot Mesh + Pure Alabaster + Glossy Obsidian tokens
        obsidian: {
          DEFAULT: colors.brand.obsidian[800],
          hover: colors.brand.obsidian[700],
          active: colors.brand.obsidian[700],
          subtle: colors.brand.obsidian[50],
          foreground: colors.neutral.white,
          ...colors.brand.obsidian,
        },
        apricot: {
          DEFAULT: colors.brand.apricot[500],
          bright: colors.brand.apricot[400],
          soft: colors.brand.apricot[200],
          subtle: colors.brand.apricot[50],
          deep: colors.brand.apricot[700],
          foreground: colors.neutral.white,
          ...colors.brand.apricot,
        },
        emerald: {
          DEFAULT: colors.brand.emerald[500],
          subtle: colors.brand.emerald[50],
          ...colors.brand.emerald,
        },
        coral: colors.brand.coral,
        ink: colors.ink,
        page: colors.surface.page,
        brand: {
          primary: colors.brand.obsidian[800],
          'primary-dark': colors.brand.obsidian[900],
          'primary-hover': colors.brand.obsidian[700],
          'primary-subtle': colors.brand.obsidian[50],
          accent: colors.brand.apricot[500],
          'accent-bright': colors.brand.apricot[400],
          'accent-soft': colors.brand.apricot[200],
          'accent-dark': colors.brand.apricot[700],
          'accent-subtle': colors.brand.apricot[50],
        },
        success: colors.feedback.success,
        warning: colors.feedback.warning,
        danger: colors.feedback.danger,
        surface: {
          page: colors.surface.page,
          card: colors.surface.raised,
          raised: colors.surface.raised,
          sunken: colors.surface.sunken,
          subtle: colors.surface.subtle,
        },
      },
      borderRadius: {
        hero: `${radii.hero}px`,
        sheet: `${radii.sheet}px`,
        card: `${radii.card}px`,
        button: `${radii.button}px`,
        chip: `${radii.chip}px`,
        input: `${radii.input}px`,
      },
      fontSize: {
        display: [
          `${typography.scale.display.fontSize}px`,
          {
            lineHeight: `${typography.scale.display.lineHeight}px`,
            letterSpacing: `${typography.scale.display.letterSpacing}px`,
          },
        ],
        h1: [
          `${typography.scale.h1.fontSize}px`,
          {
            lineHeight: `${typography.scale.h1.lineHeight}px`,
            letterSpacing: `${typography.scale.h1.letterSpacing}px`,
          },
        ],
        h2: [
          `${typography.scale.h2.fontSize}px`,
          {
            lineHeight: `${typography.scale.h2.lineHeight}px`,
            letterSpacing: `${typography.scale.h2.letterSpacing}px`,
          },
        ],
        h3: [
          `${typography.scale.h3.fontSize}px`,
          {
            lineHeight: `${typography.scale.h3.lineHeight}px`,
            letterSpacing: `${typography.scale.h3.letterSpacing}px`,
          },
        ],
        body: [
          `${typography.scale.body.fontSize}px`,
          {
            lineHeight: `${typography.scale.body.lineHeight}px`,
            letterSpacing: `${typography.scale.body.letterSpacing}px`,
          },
        ],
        caption: [
          `${typography.scale.caption.fontSize}px`,
          {
            lineHeight: `${typography.scale.caption.lineHeight}px`,
            letterSpacing: `${typography.scale.caption.letterSpacing}px`,
          },
        ],
        micro: [
          `${typography.scale.micro.fontSize}px`,
          {
            lineHeight: `${typography.scale.micro.lineHeight}px`,
            letterSpacing: `${typography.scale.micro.letterSpacing}px`,
          },
        ],
      },
      fontFamily: {
        display: [typography.fonts.display.family],
        heading: [typography.fonts.heading.family],
        body: [typography.fonts.body.regular.family],
        'body-medium': [typography.fonts.body.medium.family],
        'body-semibold': [typography.fonts.body.semiBold.family],
        'body-bold': [typography.fonts.body.bold.family],
        manrope: [typography.fonts.body.regular.name],
        'manrope-medium': [typography.fonts.body.medium.name],
        'manrope-semibold': [typography.fonts.body.semiBold.name],
        'manrope-bold': [typography.fonts.body.bold.name],
        'manrope-extrabold': [typography.fonts.body.extraBold.name],
      },
      boxShadow: {
        pill: elevations.level1.boxShadow,
        card: elevations.level2.boxShadow,
        raised: elevations.level3.boxShadow,
        obsidian: elevations.obsidian.boxShadow,
        apricot: elevations.apricot.boxShadow,
        'tab-bar': elevations.tabBar.boxShadow,
      },
    },
  },
};

export default sportsappTailwindPreset;
