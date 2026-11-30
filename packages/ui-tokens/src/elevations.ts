/**
 * Rally Design Tokens: Soft Ambient Diffused Elevations per ADR-0014 / Amendment A-007
 * Borderless pure white surfaces floating via soft ambient obsidian shadows — zero inset/clay borders.
 */

export const elevations = {
  level1: {
    // Pills, quick actions, circular header buttons
    boxShadow: '0 4px 16px -4px rgba(17, 17, 19, 0.06)',
    ios: {
      shadowColor: '#111113',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    background: '#FFFFFF',
  },
  level2: {
    // Standard elevated white cards (Match cards, Venue cards, Ticket summary)
    boxShadow: '0 12px 32px -12px rgba(17, 17, 19, 0.08)',
    ios: {
      shadowColor: '#111113',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.08,
      shadowRadius: 20,
    },
    android: {
      elevation: 6,
    },
    background: '#FFFFFF',
  },
  level3: {
    // Floating hero overlap card, BottomSheet, Modals
    boxShadow: '0 16px 40px -12px rgba(17, 17, 19, 0.12)',
    ios: {
      shadowColor: '#111113',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.12,
      shadowRadius: 28,
    },
    android: {
      elevation: 12,
    },
    background: '#FFFFFF',
  },
  obsidian: {
    boxShadow: '0 8px 20px -6px rgba(24, 24, 27, 0.28)',
    press: '0 4px 10px -4px rgba(24, 24, 27, 0.22)',
  },
  apricot: {
    boxShadow: '0 8px 20px -6px rgba(234, 88, 12, 0.24)',
    press: '0 4px 10px -4px rgba(234, 88, 12, 0.18)',
  },
  pill: {
    boxShadow: '0 4px 16px -4px rgba(17, 17, 19, 0.06)',
  },
  tabBar: {
    boxShadow: '0 -8px 24px -8px rgba(17, 17, 19, 0.06)',
  },
  focusRing: {
    boxShadow: '0 0 0 3px rgba(234, 88, 12, 0.20)',
  },
  switchThumb: {
    boxShadow: '0 2px 6px rgba(17, 17, 19, 0.16)',
  },
} as const;

export type ElevationLevel = 1 | 2 | 3;
export type Elevations = typeof elevations;
