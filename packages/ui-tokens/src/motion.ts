/**
 * Rally Design Tokens: Disciplined GPU Motion per ADR-0014
 * - Press feedback: scale(0.97) in 120ms cubic-bezier(0.23, 1, 0.32, 1)
 * - SilkWaveHero: prime-staggered sinusoidal cycles (9s, 13s, 17s), ±22px, ±4°, GPU-only transform & opacity
 * - Honors ReduceMotion across all animated primitives
 */

export const motion = {
  duration: {
    press: 120,
    fast: 150,
    base: 200,
    moderate: 250,
    waveA: 9000,
    waveB: 13000,
    waveC: 17000,
  },
  easing: {
    press: 'cubic-bezier(0.23, 1, 0.32, 1)',
    easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
    easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
    easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    sineInOut: 'cubic-bezier(0.37, 0, 0.63, 1)',
  },
  scale: {
    press: 0.97,
  },
  wave: {
    translatePx: 22,
    rotateDeg: 4,
    cyclesMs: [9000, 13000, 17000] as const,
  },
} as const;

export type Motion = typeof motion;
