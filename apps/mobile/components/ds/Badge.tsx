import type { ReactNode } from "react";
import { Text, View } from "react-native";

type BadgeTone = "primary" | "obsidian" | "accent" | "apricot" | "emerald" | "neutral" | "danger";

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

const styleByTone: Record<BadgeTone, { bg: string; text: string }> = {
  primary: { bg: "#18181B", text: "#FFFFFF" },
  obsidian: { bg: "#18181B", text: "#FFFFFF" },
  accent: { bg: "#FDE8DC", text: "#9A2E0D" },
  apricot: { bg: "#FDE8DC", text: "#9A2E0D" },
  emerald: { bg: "#DCFCE7", text: "#15803D" },
  neutral: { bg: "#EFEFF2", text: "#52525B" },
  danger: { bg: "#FEE2E2", text: "#991B1B" },
};

export function Badge({ children, tone = "neutral", className = "" }: BadgeProps) {
  const palette = styleByTone[tone];
  return (
    <View
      className={`flex-row items-center gap-[4px] self-start rounded-pill px-[10px] py-[4px] ${className}`}
      style={{ backgroundColor: palette.bg }}
    >
      <Text
        className="font-manrope-semibold text-[11px] tracking-[0.2px]"
        style={{ color: palette.text }}
      >
        {children}
      </Text>
    </View>
  );
}
