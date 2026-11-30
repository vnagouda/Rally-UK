// ClaySurface: one component that hides the iOS / Android shadow differences.
// - New Architecture (iOS and Android 9+): two real shadows through the boxShadow style prop.
// - Old Architecture iOS: iOS allows one shadow per view, so two stacked views carry one shadow each.
// - Old Architecture Android: elevation gives a single grey shadow, so the highlight is faked with a light top-left edge.
import React, { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useColorScheme, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, motion, radii, shadows, supportsBoxShadow, supportsInsetShadow } from '../theme/tokens';

export type ClayVariant = 'card' | 'button' | 'chip' | 'pressed' | 'flat';

export type ClaySurfaceProps = {
  variant?: ClayVariant;
  /** Surface colour. Defaults to white in light mode and a deep teal in dark mode. */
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

const RADIUS: Record<ClayVariant, number> = { card: radii.card, button: radii.button, chip: radii.chip, pressed: radii.button, flat: radii.card };

function rgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function Sheen({ radius, strength, inset }: { radius: number; strength: number; inset: boolean }) {
  // A soft diagonal light inside the surface. Reversed for the pressed (inset) look.
  const from = inset ? '#06433D' : '#FFFFFF';
  const to = inset ? '#FFFFFF' : '#06433D';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} stopOpacity={inset ? 0.14 : strength} />
            <Stop offset="0.5" stopColor={from} stopOpacity={0} />
            <Stop offset="1" stopColor={to} stopOpacity={inset ? 0.2 : 0.06} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sheen)" />
      </Svg>
    </View>
  );
}

export function ClaySurface({ variant = 'card', color, scheme, onPress, disabled, accessibilityLabel, style, contentStyle, children }: ClaySurfaceProps) {
  const system = useColorScheme();
  const mode: 'light' | 'dark' = scheme ?? (system === 'dark' ? 'dark' : 'light');
  const sh = shadows[mode];
  const reduced = useReducedMotion();
  const [held, setHeld] = useState(false);
  const scale = useSharedValue(1);

  const look: ClayVariant = held && variant !== 'flat' ? 'pressed' : variant;
  const radius = RADIUS[variant];
  const surface = color ?? (mode === 'dark' ? '#0A3A35' : colors.white);
  const inset = look === 'pressed';
  const flat = look === 'flat';

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const pressIn = useCallback(() => {
    setHeld(true);
    scale.value = reduced ? 1 : withTiming(motion.pressScale, { duration: motion.duration.press });
  }, [reduced, scale]);
  const pressOut = useCallback(() => {
    setHeld(false);
    scale.value = withTiming(1, { duration: motion.duration.press });
  }, [scale]);

  const base: ViewStyle = { borderRadius: radius, backgroundColor: surface };
  let outer: ViewStyle = {};
  let highlightLayer: ViewStyle | null = null;

  if (flat) {
    outer = { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: mode === 'dark' ? '#14504A' : colors.slate300 };
  } else if (inset) {
    if (supportsInsetShadow) {
      outer = {
        boxShadow: [
          { offsetX: 4, offsetY: 5, blurRadius: 10, color: rgba(sh.dark.color, sh.dark.opacity + 0.1), inset: true },
          { offsetX: -3, offsetY: -3, blurRadius: 8, color: rgba(sh.highlight.color, sh.highlight.opacity * 0.8), inset: true },
        ],
      };
    }
    // Without inset shadows the reversed Sheen below carries the pressed look on its own.
  } else if (supportsBoxShadow) {
    outer = {
      boxShadow: [
        { offsetX: sh.dark.x, offsetY: sh.dark.y, blurRadius: sh.dark.blur, color: rgba(sh.dark.color, sh.dark.opacity) },
        { offsetX: sh.highlight.x, offsetY: sh.highlight.y, blurRadius: sh.highlight.blur, color: rgba(sh.highlight.color, sh.highlight.opacity) },
      ],
    };
  } else if (Platform.OS === 'ios') {
    outer = { shadowColor: sh.dark.color, shadowOpacity: sh.dark.opacity, shadowRadius: sh.dark.blur / 2, shadowOffset: { width: sh.dark.x, height: sh.dark.y } };
    highlightLayer = {
      shadowColor: sh.highlight.color, shadowOpacity: sh.highlight.opacity, shadowRadius: sh.highlight.blur / 2,
      shadowOffset: { width: sh.highlight.x, height: sh.highlight.y },
    };
  } else {
    // Android, old architecture: elevation only. shadowColor tints it on Android 9+.
    outer = { elevation: sh.elevation, shadowColor: sh.dark.color, borderTopWidth: 1, borderLeftWidth: 1, borderColor: rgba('#FFFFFF', mode === 'dark' ? 0.08 : 0.9) };
  }

  const body = (
    <Animated.View style={[base, outer, animated, disabled ? { opacity: 0.5 } : null, style]}>
      {highlightLayer ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, base, highlightLayer]} /> : null}
      {highlightLayer ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, base]} /> : null}
      {flat ? null : <Sheen radius={radius} strength={sh.sheen} inset={inset} />}
      <View style={[variant === 'chip' ? styles.chip : variant === 'button' || variant === 'pressed' ? styles.button : styles.card, contentStyle]}>{children}</View>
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
