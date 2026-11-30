// Soft ambient diffused elevation tokens (ADR-0014).
// Borderless pure white surfaces float on neutral obsidian shadows — zero clay/inset shadows.
// RN 0.76+ New Architecture boxShadow is supported across iOS, Android 9+, and Web.

export const shadows = {
  /** Primary elevated white surface (Match cards, Venue cards, Ticket cards) */
  card: "0 12px 32px -12px rgba(17, 17, 19, 0.08)",
  /** Floating hero overlap card, sheets, modals */
  raised: "0 16px 40px -12px rgba(17, 17, 19, 0.12)",
  /** Quick-action pills, circular back/bell buttons, chips */
  pill: "0 4px 16px -4px rgba(17, 17, 19, 0.06)",
  /** Glossy Obsidian primary CTA capsule */
  obsidian: "0 8px 20px -6px rgba(24, 24, 27, 0.28)",
  obsidianPress: "0 4px 10px -4px rgba(24, 24, 27, 0.22)",
  /** Warm Apricot accent badge / CTA */
  apricot: "0 8px 20px -6px rgba(234, 88, 12, 0.24)",
  /** Input / interactive focus ring */
  focusRing: "0 0 0 3px rgba(234, 88, 12, 0.20)",
  /** 4-tab bottom navigation bar */
  tabBar: "0 -8px 24px -8px rgba(17, 17, 19, 0.06)",
  /** Toggle switch thumb */
  switchThumb: "0 2px 6px rgba(17, 17, 19, 0.16)",

  // Transition-safe fallbacks while DS primitives & screens migrate to canonical keys
  claySm: "0 4px 16px -4px rgba(17, 17, 19, 0.06)",
  claySmPress: "0 4px 16px -4px rgba(17, 17, 19, 0.06)",
  clayInset: "0 1px 2px rgba(17, 17, 19, 0.04)",
  clayPrimary: "0 8px 20px -6px rgba(24, 24, 27, 0.28)",
  clayPrimaryPress: "0 4px 10px -4px rgba(24, 24, 27, 0.22)",
  clayAccent: "0 8px 20px -6px rgba(234, 88, 12, 0.24)",
  clayAccentPress: "0 4px 10px -4px rgba(234, 88, 12, 0.18)",
} as const;
