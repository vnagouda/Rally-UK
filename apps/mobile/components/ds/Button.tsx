import { useState, type ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { shadows } from "./shadows";

type ButtonVariant = "primary" | "secondary" | "ghost" | "accent";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  fullWidth?: boolean;
  onPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const boxBySize: Record<ButtonSize, string> = {
  sm: "px-[16px] py-[9px]",
  md: "px-[22px] py-[13px]",
  lg: "px-[26px] py-[16px]",
};

const textBySize: Record<ButtonSize, string> = {
  sm: "text-[13px] leading-[16px]",
  md: "text-[15px] leading-[18px]",
  lg: "text-[16px] leading-[20px]",
};

const textColorByVariant: Record<ButtonVariant, string> = {
  primary: "#FFFFFF",
  secondary: "#111113",
  ghost: "#18181B",
  accent: "#FFFFFF",
};

const bgByVariant: Record<ButtonVariant, { rest: string; press: string }> = {
  primary: { rest: "#18181B", press: "#27272A" },
  secondary: { rest: "#FFFFFF", press: "#F4F4F5" },
  ghost: { rest: "transparent", press: "#EFEFF2" },
  accent: { rest: "#EA580C", press: "#D94E1F" },
};

const shadowByVariant: Record<ButtonVariant, { rest: string; press: string }> = {
  primary: { rest: shadows.obsidian, press: shadows.obsidianPress },
  secondary: { rest: shadows.pill, press: shadows.pill },
  ghost: { rest: "none", press: "none" },
  accent: { rest: shadows.apricot, press: shadows.apricot },
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  disabled = false,
  fullWidth = false,
  onPress,
  className = "",
  style,
}: ButtonProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const [isPressed, setIsPressed] = useState(false);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (disabled) return;
    setIsPressed(true);
    if (!reduced) {
      scale.set(withTiming(0.97, { duration: 120, easing: EASE_OUT }));
    }
  };

  const handlePressOut = () => {
    setIsPressed(false);
    if (!reduced) {
      scale.set(withTiming(1, { duration: 120, easing: EASE_OUT }));
    } else if (scale.get() !== 1) {
      scale.set(1);
    }
  };

  const shadow = shadowByVariant[variant];
  const bg = bgByVariant[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      pressRetentionOffset={16}
      className={fullWidth ? "w-full" : "self-start"}
    >
      <Animated.View style={[animatedStyle, fullWidth ? { width: "100%" } : undefined]}>
        <View
          className={`flex-row items-center justify-center gap-[8px] rounded-pill ${boxBySize[size]} ${
            fullWidth ? "w-full" : ""
          } ${disabled ? "opacity-[0.45]" : ""} ${className}`}
          style={[
            {
              borderRadius: 999,
              backgroundColor: isPressed && !disabled ? bg.press : bg.rest,
              boxShadow: disabled ? "none" : isPressed ? shadow.press : shadow.rest,
            },
            style,
          ]}
        >
          <Text
            className={`font-manrope-bold ${textBySize[size]}`}
            style={{ color: textColorByVariant[variant] }}
          >
            {children}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}
