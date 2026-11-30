import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { shadows } from "./shadows";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface ChipProps {
  children: ReactNode;
  selected?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  className?: string;
}

export function Chip({ children, selected = false, onPress, icon, className = "" }: ChipProps) {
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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      pressRetentionOffset={12}
      className="self-start"
    >
      <Animated.View style={animatedStyle}>
        <View
          className={`flex-row items-center justify-center gap-[6px] rounded-pill px-[16px] py-[9px] ${className}`}
          style={{
            borderRadius: 999,
            backgroundColor: selected ? "#18181B" : "#FFFFFF",
            boxShadow: selected ? shadows.obsidianPress : shadows.pill,
          }}
        >
          {icon}
          <Text
            numberOfLines={1}
            className="font-manrope-semibold text-[13px] leading-[16px]"
            style={{ color: selected ? "#FFFFFF" : "#111113" }}
          >
            {children}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}
