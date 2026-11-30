import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface HoveringTopBarProps {
  children: ReactNode;
  horizontalPadding?: number;
  /**
   * When true (e.g. over full-bleed hero banners), omits the top alabaster fade
   * so the elevated circular back button & pills hover directly over the hero.
   */
  overHero?: boolean;
}

/**
 * Hovering sticky top navigation bar container.
 * Keeps the circular elevated Back button and top-bar pills hovering at the top
 * of the viewport while screen content scrolls smoothly underneath.
 */
export function HoveringTopBar({
  children,
  horizontalPadding = 20,
  overHero = false,
}: HoveringTopBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        paddingTop: Math.max(insets.top + 10, 44),
        paddingBottom: 14,
        paddingHorizontal: horizontalPadding,
      }}
    >
      {!overHero ? (
        <LinearGradient
          pointerEvents="none"
          colors={[
            "rgba(245, 245, 247, 0.97)",
            "rgba(245, 245, 247, 0.86)",
            "rgba(245, 245, 247, 0)",
          ]}
          locations={[0, 0.72, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children}
    </View>
  );
}

/**
 * Helper for ScrollView contentContainerStyle.paddingTop when paired with <HoveringTopBar />
 */
export function getHoveringTopBarScrollPadding(insetTop: number, extra = 18): number {
  return Math.max(insetTop + 10, 44) + 40 + extra;
}
