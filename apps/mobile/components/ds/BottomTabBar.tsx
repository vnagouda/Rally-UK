import type { BottomTabBarProps } from "expo-router/js-tabs";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { shadows } from "./shadows";

const ACTIVE_COLOR = "#18181B";
const INACTIVE_COLOR = "#A1A1AA";

function renderTabIcon(routeName: string, active: boolean, color: string): ReactNode {
  switch (routeName) {
    case "games":
    case "play":
    case "home":
      return active ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3.5 10.2L12 3.2l8.5 7v9.3a1.5 1.5 0 01-1.5 1.5h-4.5v-5.5a1 1 0 00-1-1h-3a1 1 0 00-1 1V21H5a1.5 1.5 0 01-1.5-1.5v-9.3z"
            fill={color}
          />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3 10.5L12 3l9 7.5M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "book":
      return active ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Circle cx={10.5} cy={10.5} r={7.5} fill={color} />
          <Circle cx={10.5} cy={10.5} r={3.2} fill="#FFFFFF" />
          <Path
            d="M16.2 16.2L20.5 20.5"
            stroke={color}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={2} />
          <Path d="M20 20l-3.9-3.9" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );

    case "bookings":
    case "my-games":
      return active ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Rect x={3} y={5} width={18} height={16} rx={3.5} fill={color} />
          <Path d="M8 3v3.5M16 3v3.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          <Path
            d="M8.5 14.2l2.3 2.3 4.7-4.7"
            stroke="#FFFFFF"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Rect x={3} y={5} width={18} height={16} rx={3} stroke={color} strokeWidth={2} />
          <Path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case "inbox":
      return active ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"
            fill={color}
          />
          <Path
            d="M3 12h5.2l1.8 2.8h4L15.8 12H21"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M22 12h-6l-2 3h-4l-2-3H2"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    default:
      return (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={8} stroke={color} strokeWidth={2} />
        </Svg>
      );
  }
}

export function BottomTabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const visibleRoutes = state.routes.filter((route) => {
    const options = descriptors[route.key]?.options as { href?: string | null } | undefined;
    return options?.href !== null;
  });

  return (
    <View
      className="flex-row items-center justify-around rounded-t-[24px] bg-surface-raised px-[10px] pt-[10px]"
      style={{
        paddingBottom: Math.max(12, insets.bottom + 6),
        boxShadow: shadows.tabBar,
      }}
    >
      {visibleRoutes.map((route) => {
        const active = state.routes[state.index]?.key === route.key;
        const color = active ? ACTIVE_COLOR : INACTIVE_COLOR;
        const label = descriptors[route.key]?.options.title ?? route.name;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            hitSlop={8}
            onPress={() => navigateToTab(route.key)}
            className="min-w-[64px] flex-1 items-center gap-[4px] py-[4px]"
          >
            <View className="h-[26px] items-center justify-center">
              {renderTabIcon(route.name, active, color)}
            </View>
            <Text
              className={active ? "font-manrope-bold text-[11px]" : "font-manrope-medium text-[11px]"}
              style={{ color }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
