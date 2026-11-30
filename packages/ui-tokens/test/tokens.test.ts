import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  colors,
  radii,
  typography,
  elevations,
  motion,
  sportsappTailwindPreset,
} from '../dist/index.js';

describe('packages/ui-tokens Specification Conformance (ADR-0014 / Amendment A-007)', () => {
  it('R-UI-1: Brand, Alabaster, Mesh & Admin compatibility colors match canonical values', () => {
    // Primary Glossy Obsidian
    assert.equal(colors.brand.obsidian[800], '#18181B');
    assert.equal(colors.brand.obsidian[700], '#27272A');
    assert.equal(colors.brand.obsidian[50], '#F4F4F5');

    // Warm Apricot Accent & Mesh
    assert.equal(colors.brand.apricot[500], '#EA580C');
    assert.equal(colors.brand.apricot[400], '#F27438');
    assert.equal(colors.brand.apricot[200], '#F9B487');
    assert.equal(colors.brand.apricot[50], '#FDE8DC');
    assert.deepEqual(colors.mesh.stops, ['#D94E1F', '#F27438', '#F9B487', '#ECEEF2']);

    // Pure Alabaster Surfaces & Ink
    assert.equal(colors.surface.page, '#F5F5F7');
    assert.equal(colors.surface.raised, '#FFFFFF');
    assert.equal(colors.surface.sunken, '#EFEFF2');
    assert.equal(colors.surface.subtle, '#F8F8FA');
    assert.equal(colors.ink.primary, '#111113');
    assert.equal(colors.ink.secondary, '#52525B');
    assert.equal(colors.ink.muted, '#8E8E93');

    // Emerald & Status Feedback
    assert.equal(colors.brand.emerald[500], '#16A34A');
    assert.equal(colors.brand.emerald[50], '#DCFCE7');
    assert.equal(colors.feedback.success[500], '#16A34A');
    assert.equal(colors.feedback.success[50], '#DCFCE7');
    assert.equal(colors.feedback.warning[500], '#D97706');
    assert.equal(colors.feedback.danger[500], '#DC2626');

    // Preserved Admin Scales (teal & slate)
    assert.equal(colors.brand.teal[600], '#0F9D8F');
    assert.equal(colors.neutral.slate[50], '#F8FAFC');
    assert.equal(colors.neutral.slate[800], '#1E293B');
  });

  it('R-UI-2: Typography scale (32, 28, 22, 18, 16, 14, 12) and bundled Manrope weights match ADR-0014', () => {
    assert.equal(typography.scale.display.fontSize, 32);
    assert.equal(typography.scale.h1.fontSize, 28);
    assert.equal(typography.scale.h2.fontSize, 22);
    assert.equal(typography.scale.h3.fontSize, 18);
    assert.equal(typography.scale.body.fontSize, 16);
    assert.equal(typography.scale.caption.fontSize, 14);
    assert.equal(typography.scale.micro.fontSize, 12);

    assert.equal(typography.fonts.display.name, 'Manrope_800ExtraBold');
    assert.equal(typography.fonts.heading.name, 'Manrope_700Bold');
    assert.equal(typography.fonts.body.regular.name, 'Manrope_400Regular');
    assert.equal(typography.fonts.body.medium.name, 'Manrope_500Medium');
    assert.equal(typography.fonts.body.semiBold.name, 'Manrope_600SemiBold');
    assert.equal(typography.fonts.body.bold.name, 'Manrope_700Bold');
    assert.equal(typography.fonts.body.extraBold.name, 'Manrope_800ExtraBold');
  });

  it('R-UI-3: Radii tokens match ADR-0014 shape language', () => {
    assert.equal(radii.hero, 32);
    assert.equal(radii.card, 24);
    assert.equal(radii.button, 16);
    assert.equal(radii.chip, 999);
    assert.equal(radii.input, 12);
  });

  it('R-UI-4: Ambient diffused elevations replace inset/clay shadows', () => {
    assert.equal(elevations.level1.boxShadow, '0 4px 16px -4px rgba(17, 17, 19, 0.06)');
    assert.equal(elevations.level2.boxShadow, '0 12px 32px -12px rgba(17, 17, 19, 0.08)');
    assert.equal(elevations.level3.boxShadow, '0 16px 40px -12px rgba(17, 17, 19, 0.12)');

    assert.ok(!elevations.level1.boxShadow.includes('inset'));
    assert.ok(!elevations.level2.boxShadow.includes('inset'));
    assert.ok(!elevations.level3.boxShadow.includes('inset'));

    assert.equal(elevations.level1.android.elevation, 2);
    assert.equal(elevations.level2.android.elevation, 6);
    assert.equal(elevations.level3.android.elevation, 12);
    assert.equal(elevations.obsidian.boxShadow, '0 8px 20px -6px rgba(24, 24, 27, 0.28)');
    assert.equal(elevations.apricot.boxShadow, '0 8px 20px -6px rgba(234, 88, 12, 0.24)');
  });

  it('R-UI-5: Motion tokens define GPU press and prime-staggered wave cycles', () => {
    assert.equal(motion.duration.press, 120);
    assert.equal(motion.duration.base, 200);
    assert.equal(motion.duration.moderate, 250);
    assert.equal(motion.easing.press, 'cubic-bezier(0.23, 1, 0.32, 1)');
    assert.equal(motion.easing.easeOut, 'cubic-bezier(0, 0, 0.2, 1)');
    assert.equal(motion.scale.press, 0.97);
    assert.deepEqual(motion.wave.cyclesMs, [9000, 13000, 17000]);
  });

  it('R-UI-6: Tailwind preset exports unified mobile tokens while preserving admin teal/slate scales', () => {
    assert.equal(sportsappTailwindPreset.theme.extend.colors.brand.primary, '#18181B');
    assert.equal(sportsappTailwindPreset.theme.extend.colors.brand.accent, '#EA580C');
    assert.equal(sportsappTailwindPreset.theme.extend.colors.surface.page, '#F5F5F7');
    assert.equal(sportsappTailwindPreset.theme.extend.colors.teal[600], '#0F9D8F');
    assert.equal(sportsappTailwindPreset.theme.extend.colors.slate[800], '#1E293B');
    assert.equal(sportsappTailwindPreset.theme.extend.borderRadius.card, '24px');
    assert.equal(sportsappTailwindPreset.theme.extend.boxShadow.card, elevations.level2.boxShadow);
  });
});
