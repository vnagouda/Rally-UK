// Elevated borderless surface (ADR-0014: Pure Alabaster + soft ambient shadow).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View, useColorScheme, type StyleProp, type ViewStyle } from 'react-native';
import { colors, motion, radii, shadows } from '../theme/tokens';

export type ClayVariant = 'card' | 'button' | 'chip' | 'pressed' | 'flat';

export type ClaySurfaceProps = {
  variant?: ClayVariant;
  /** Surface colour. Defaults to white in light mode and obsidian in dark mode. */
  color?: string;
  /** Force a colour scheme. Defaults to the system setting. */
  scheme?: 'light' | 'dark';
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

const RADIUS: Record<ClayVariant, number> = {
  card: radii.card,
  button: radii.pill,
  chip: radii.chip,
  pressed: radii.pill,
  flat: radii.card,
};

export function ClaySurface({
  variant = 'card',
  color,
  scheme,
  onPress,
  disabled,
  accessibilityLabel,
  style,
  contentStyle,
  children,
}: ClaySurfaceProps) {
  const system = useColorScheme();
  const mode: 'light' | 'dark' = scheme ?? (system === 'dark' ? 'dark' : 'light');
  const [reduced, setReduced] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const radius = RADIUS[variant];
  const surface = color ?? (mode === 'dark' ? colors.obsidian : colors.white);

  const pressIn = useCallback(() => {
    if (!reduced) {
      Animated.timing(scale, {
        toValue: motion.pressScale,
        duration: motion.duration.press,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
  }, [reduced, scale]);

  const pressOut = useCallback(() => {
    if (!reduced) {
      Animated.timing(scale, {
        toValue: 1,
        duration: motion.duration.press,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    } else {
      scale.setValue(1);
    }
  }, [reduced, scale]);

  const base: ViewStyle = {
    borderRadius: radius,
    borderCurve: 'continuous',
    backgroundColor: surface,
    boxShadow:
      variant === 'flat'
        ? 'none'
        : variant === 'chip' || variant === 'button'
          ? shadows.pill
          : shadows.card,
  };

  const body = (
    <Animated.View style={[base, { transform: [{ scale }] }, disabled ? { opacity: 0.45 } : null, style]}>
      <View style={[variant === 'chip' ? styles.chip : variant === 'button' || variant === 'pressed' ? styles.button : styles.card, contentStyle]}>
        {children}
      </View>
    </Animated.View>
  );

  if (!onPress) {
    return body;
  }
  return (
    <Pressable onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={6}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16 },
  button: { paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  chip: { paddingVertical: 6, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', minHeight: 32 },
});

export default ClaySurface;
