import { requireOptionalNativeModule } from "expo-modules-core";
import type { ReactNode } from "react";
import {
  Platform,
  Pressable,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface OptionalExpoHaptics {
  impactAsync?: (style: string) => Promise<void>;
}

let cachedHaptics: OptionalExpoHaptics | null | undefined;
function triggerLightHaptic() {
  if (Platform.OS === "web") return;
  try {
    if (cachedHaptics === undefined) {
      cachedHaptics = requireOptionalNativeModule<OptionalExpoHaptics>("ExpoHaptics");
    }
    void cachedHaptics?.impactAsync?.("light");
  } catch {
    // Haptics optional when native module is absent
  }
}

export interface PressableScaleProps {
  children: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: boolean;
  hitSlop?: Insets | number;
  pressRetentionOffset?: Insets | number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
}

export function PressableScale({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.97,
  haptic = false,
  hitSlop,
  pressRetentionOffset = 16,
  className = "",
  style,
  contentStyle,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
}: PressableScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (disabled) return;
    if (!reduced) {
      scale.set(withTiming(scaleTo, { duration: 120, easing: EASE_OUT }));
    }
    if (haptic) {
      triggerLightHaptic();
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
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, ...accessibilityState }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      className={className}
      style={style}
    >
      <Animated.View style={[animatedStyle, contentStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
