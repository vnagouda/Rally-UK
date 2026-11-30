import React from "react";
import { Text, View } from "react-native";

import { PressableScale } from "./PressableScale";
import { shadows } from "./shadows";

export interface PlayerCountStepperProps {
  value: number; // Total players (2 to 8, default 4)
  onChange: (value: number) => void;
  courtFeePence: number;
  disabled?: boolean;
}

export function PlayerCountStepper({
  value,
  onChange,
  courtFeePence,
  disabled = false,
}: PlayerCountStepperProps) {
  const minPlayers = 2;
  const maxPlayers = 8;

  const canDecrease = !disabled && value > minPlayers;
  const canIncrease = !disabled && value < maxPlayers;

  const handleDecrease = () => {
    if (canDecrease) {
      onChange(value - 1);
    }
  };

  const handleIncrease = () => {
    if (canIncrease) {
      onChange(value + 1);
    }
  };

  const sharePerPlayerGbp = (
    courtFeePence /
    (100 * Math.max(1, value))
  ).toFixed(2);
  const joinersCount = value - 1;

  return (
    <View className="gap-[8px]">
      <View className="flex-row items-center justify-between">
        <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
          Total players: {value}
        </Text>
        {value === 4 ? (
          <View
            className="rounded-pill px-[10px] py-[3px]"
            style={{ backgroundColor: "#FDE8DC" }}
          >
            <Text className="font-manrope-bold text-[11px]" style={{ color: "#9A2E0D" }}>
              Default (4)
            </Text>
          </View>
        ) : null}
      </View>

      <View
        className="flex-row items-center justify-between rounded-[20px] bg-surface-raised p-[10px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.card }}
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Decrease player count"
          disabled={!canDecrease}
          onPress={handleDecrease}
          hitSlop={6}
          scaleTo={0.97}
        >
          <View
            className="h-[42px] w-[42px] items-center justify-center rounded-pill"
            style={{
              backgroundColor: canDecrease ? "#18181B" : "#EFEFF2",
              boxShadow: canDecrease ? shadows.pill : "none",
              opacity: canDecrease ? 1 : 0.45,
            }}
          >
            <Text
              className="font-manrope-extrabold text-[20px]"
              style={{ color: canDecrease ? "#FFFFFF" : "#8E8E93" }}
            >
              −
            </Text>
          </View>
        </PressableScale>

        <View className="items-center px-[12px]">
          <Text
            className="font-manrope-bold text-[18px] text-ink"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {value} players
          </Text>
          <Text className="font-manrope text-[12px] text-ink-secondary">
            You + {joinersCount} {joinersCount === 1 ? "joiner" : "joiners"}
          </Text>
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Increase player count"
          disabled={!canIncrease}
          onPress={handleIncrease}
          hitSlop={6}
          scaleTo={0.97}
        >
          <View
            className="h-[42px] w-[42px] items-center justify-center rounded-pill"
            style={{
              backgroundColor: canIncrease ? "#18181B" : "#EFEFF2",
              boxShadow: canIncrease ? shadows.pill : "none",
              opacity: canIncrease ? 1 : 0.45,
            }}
          >
            <Text
              className="font-manrope-extrabold text-[20px]"
              style={{ color: canIncrease ? "#FFFFFF" : "#8E8E93" }}
            >
              +
            </Text>
          </View>
        </PressableScale>
      </View>

      <Text className="font-manrope text-[12px] text-ink-secondary">
        Estimated equal share: £{sharePerPlayerGbp} each (split {value} ways)
      </Text>
    </View>
  );
}
