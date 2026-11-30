import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { shadows } from "./shadows";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface IconButtonProps {
  children: ReactNode;
  label: string;
  onPress?: () => void;
  variant?: "elevated" | "glass" | "ghost";
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  children,
  label,
  onPress,
  variant = "elevated",
  className = "",
  style,
}: IconButtonProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (!reduced) {
      scale.set(withTiming(0.97, { duration: 120, easing: EASE_OUT }));
    }
  };

  const handlePressOut = () => {
    if (!reduced) {
      scale.set(withTiming(1, { duration: 120, easing: EASE_OUT }));
    } else if (scale.get() !== 1) {
      scale.set(1);
    }
  };

  const bgClass =
    variant === "elevated" ? "bg-surface-raised" : "";

  const bgStyle =
    variant === "elevated"
      ? { backgroundColor: "#FFFFFF" }
      : variant === "glass"
        ? { backgroundColor: "rgba(255, 255, 255, 0.24)" }
        : { backgroundColor: "transparent" };

  const boxShadow = variant === "elevated" ? shadows.pill : "none";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={6}
      pressRetentionOffset={16}
      className={`self-start ${className}`}
    >
      <Animated.View style={animatedStyle}>
        <View
          className={`h-[40px] w-[40px] items-center justify-center rounded-pill ${bgClass}`}
          style={[
            {
              width: 40,
              height: 40,
              borderRadius: 999,
              boxShadow,
            },
            bgStyle,
            style,
          ]}
        >
          {children}
        </View>
      </Animated.View>
    </Pressable>
  );
}
