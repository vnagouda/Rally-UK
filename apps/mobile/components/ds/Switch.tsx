import { Pressable, Text, View } from "react-native";

import { shadows } from "./shadows";

interface SwitchProps {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
}

export function Switch({ checked = false, onChange, label }: SwitchProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      onPress={() => onChange?.(!checked)}
      hitSlop={8}
      className="flex-row items-center gap-[10px]"
    >
      {label ? (
        <Text className="font-manrope-medium text-[15px] text-ink">{label}</Text>
      ) : null}
      <View
        className="h-[28px] w-[48px] justify-center rounded-pill"
        style={{
          backgroundColor: checked ? "#18181B" : "#E4E4E7",
        }}
      >
        <View
          className="h-[22px] w-[22px] rounded-pill bg-white"
          style={{
            transform: [{ translateX: checked ? 23 : 3 }],
            boxShadow: shadows.switchThumb,
          }}
        />
      </View>
    </Pressable>
  );
}
