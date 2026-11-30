/**
 * Rally Design Tokens: Radii per ADR-0014 / Spec §13
 * Shape language: Hero 32px, Sheet 28px, Cards 24px, Buttons 16px, Inputs 12px, Chips/Pills 999px
 */

export const radii = {
  hero: 32,
  sheet: 28,
  card: 24,
  lg: 22,
  button: 16,
  input: 12,
  chip: 999,
  pill: 999,
  sm: 8,
  full: 9999,
} as const;

export type Radii = typeof radii;
