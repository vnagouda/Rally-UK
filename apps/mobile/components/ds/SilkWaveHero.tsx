import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused } from "expo-router";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  AppState,
  StyleSheet,
  View,
  type AppStateStatus,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";

export type SilkWaveVariant = "hero" | "ecard" | "profile";

export interface SilkWaveHeroProps {
  children?: ReactNode;
  height?: number;
  borderBottomRadius?: number;
  variant?: SilkWaveVariant;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

const WAVE_EASING = Easing.inOut(Easing.sin);

export function SilkWaveHero({
  children,
  height,
  borderBottomRadius = 32,
  variant = "hero",
  style,
  className = "",
}: SilkWaveHeroProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const isFocused = useIsFocused();
  const reduced = useReducedMotion();
  const [appActive, setAppActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      setAppActive(next === "active");
    });
    return () => sub.remove();
  }, []);

  const shouldAnimate = isFocused && appActive && !reduced;

  const p1 = useSharedValue(reduced ? 0.35 : 0);
  const p2 = useSharedValue(reduced ? 0.5 : 0);
  const p3 = useSharedValue(reduced ? 0.25 : 0);

  useEffect(() => {
    if (!shouldAnimate) {
      cancelAnimation(p1);
      cancelAnimation(p2);
      cancelAnimation(p3);
      if (reduced) {
        p1.set(0.35);
        p2.set(0.5);
        p3.set(0.25);
      }
      return;
    }

    p1.set(withRepeat(withTiming(1, { duration: 9000, easing: WAVE_EASING }), -1, true));
    p2.set(withRepeat(withTiming(1, { duration: 13000, easing: WAVE_EASING }), -1, true));
    p3.set(withRepeat(withTiming(1, { duration: 17000, easing: WAVE_EASING }), -1, true));

    return () => {
      cancelAnimation(p1);
      cancelAnimation(p2);
      cancelAnimation(p3);
    };
  }, [shouldAnimate, reduced, p1, p2, p3]);

  const amp = variant === "ecard" ? 0.55 : 1;

  const deepRibbonStyle = useAnimatedStyle(() => {
    const v = p1.get();
    const deg = interpolate(v, [0, 1], [-3.6 * amp, 3.6 * amp]);
    return {
      opacity: interpolate(v, [0, 1], [0.92, 1]),
      transform: [
        { translateX: interpolate(v, [0, 1], [-18 * amp, 22 * amp]) },
        { translateY: interpolate(v, [0, 1], [-12 * amp, 16 * amp]) },
        { rotate: `${deg}deg` },
        { scale: interpolate(v, [0, 1], [1.02, 1.07]) },
      ],
    };
  });

  const midWaveStyle = useAnimatedStyle(() => {
    const v = p2.get();
    const deg = interpolate(v, [0, 1], [3.8 * amp, -3.2 * amp]);
    return {
      opacity: interpolate(v, [0, 1], [0.85, 0.98]),
      transform: [
        { translateX: interpolate(v, [0, 1], [20 * amp, -22 * amp]) },
        { translateY: interpolate(v, [0, 1], [14 * amp, -14 * amp]) },
        { rotate: `${deg}deg` },
        { scale: interpolate(v, [0, 1], [1.06, 1.01]) },
      ],
    };
  });

  const pearlVeilStyle = useAnimatedStyle(() => {
    const v = p3.get();
    const deg = interpolate(v, [0, 1], [-2.4 * amp, 4.0 * amp]);
    return {
      opacity: interpolate(v, [0, 1], [0.78, 0.96]),
      transform: [
        { translateX: interpolate(v, [0, 1], [-14 * amp, 18 * amp]) },
        { translateY: interpolate(v, [0, 1], [10 * amp, -18 * amp]) },
        { rotate: `${deg}deg` },
        { scale: interpolate(v, [0, 1], [1.0, 1.06]) },
      ],
    };
  });

  const radiusStyle: ViewStyle =
    variant === "ecard"
      ? { borderRadius: 24, borderCurve: "continuous" }
      : {
          borderBottomLeftRadius: borderBottomRadius,
          borderBottomRightRadius: borderBottomRadius,
          borderCurve: "continuous",
        };

  const deepGradId = `silkDeep_${uid}`;
  const midGradId = `silkMid_${uid}`;
  const pearlGradId = `silkPearl_${uid}`;

  return (
    <View
      className={className}
      style={[
        styles.container,
        radiusStyle,
        height !== undefined ? { minHeight: height } : null,
        style,
      ]}
    >
      {/* Warm pearl-apricot -> alabaster base canvas */}
      <LinearGradient
        colors={
          variant === "ecard"
            ? ["#DF5622", "#F3854F", "#F2DCD0"]
            : ["#F3E7DF", "#F4DFD3", "#ECEEF2"]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Layer 1: Deep burnt apricot / vermilion silk ribbon (9s cycle) */}
      <Animated.View pointerEvents="none" style={[styles.oversizedLayer, deepRibbonStyle]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 600 420"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={deepGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#C83E12" stopOpacity={0.96} />
              <Stop offset="52%" stopColor="#E85D26" stopOpacity={0.9} />
              <Stop offset="100%" stopColor="#F27438" stopOpacity={0.68} />
            </SvgGradient>
          </Defs>
          <Path
            d="M-40,-20 C130,30 220,175 370,130 C490,94 560,25 650,70 L650,310 C510,285 430,375 260,340 C120,312 45,220 -40,260 Z"
            fill={`url(#${deepGradId})`}
          />
        </Svg>
      </Animated.View>

      {/* Layer 2: Luminous mid apricot wave (13s cycle) */}
      <Animated.View pointerEvents="none" style={[styles.oversizedLayer, midWaveStyle]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 600 420"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={midGradId} x1="10%" y1="15%" x2="90%" y2="85%">
              <Stop offset="0%" stopColor="#F47A3E" stopOpacity={0.86} />
              <Stop offset="55%" stopColor="#FCA976" stopOpacity={0.76} />
              <Stop offset="100%" stopColor="#FDE8DC" stopOpacity={0.25} />
            </SvgGradient>
          </Defs>
          <Path
            d="M-30,150 C95,80 215,245 365,180 C475,132 545,45 645,105 L645,480 L-30,480 Z"
            fill={`url(#${midGradId})`}
          />
        </Svg>
      </Animated.View>

      {/* Layer 3: Pearl specular silk veil (17s cycle) */}
      <Animated.View pointerEvents="none" style={[styles.oversizedLayer, pearlVeilStyle]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 600 420"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={pearlGradId} x1="0%" y1="20%" x2="100%" y2="90%">
              <Stop offset="0%" stopColor="#FFF8F2" stopOpacity={0.55} />
              <Stop offset="55%" stopColor="#FFF8F2" stopOpacity={0.28} />
              <Stop offset="100%" stopColor="#ECEEF2" stopOpacity={0.08} />
            </SvgGradient>
          </Defs>
          <Path
            d="M-40,220 C120,145 235,310 405,215 C505,158 570,115 650,155 L650,480 L-40,480 Z"
            fill={`url(#${pearlGradId})`}
          />
        </Svg>
      </Animated.View>

      {/* Subtle top readability scrim so white hero typography remains crisp */}
      <LinearGradient
        pointerEvents="none"
        colors={
          variant === "ecard"
            ? ["rgba(24,24,27,0.16)", "rgba(24,24,27,0.04)", "rgba(24,24,27,0.14)"]
            : ["rgba(24,24,27,0.12)", "rgba(24,24,27,0.04)", "rgba(24,24,27,0)"]
        }
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    position: "relative",
  },
  oversizedLayer: {
    position: "absolute",
    left: "-28%",
    right: "-28%",
    top: "-28%",
    bottom: "-28%",
  },
});
