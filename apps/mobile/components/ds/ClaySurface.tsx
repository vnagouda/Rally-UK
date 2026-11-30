import React from "react";
import { StyleSheet, View, type ViewProps } from "react-native";

import { shadows } from "./shadows";

export interface ClaySurfaceProps extends ViewProps {
  level?: 1 | 2 | 3;
  borderRadius?: number;
  children?: React.ReactNode;
}

const SHADOW_BY_LEVEL = {
  1: shadows.pill,
  2: shadows.card,
  3: shadows.raised,
} as const;

export function ClaySurface({
  level = 2,
  borderRadius = 24,
  style,
  children,
  ...props
}: ClaySurfaceProps) {
  return (
    <View
      style={[
        styles.base,
        {
          borderRadius,
          borderCurve: "continuous",
          boxShadow: SHADOW_BY_LEVEL[level],
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
});
