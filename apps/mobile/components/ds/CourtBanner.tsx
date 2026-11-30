import { LinearGradient } from "expo-linear-gradient";
import { useId, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";

import { shadows } from "./shadows";

export interface CourtBannerProps {
  venueName?: string;
  courtCount?: number;
  badgeText?: string;
  height?: number;
  variant?: "court" | "map" | "event";
  fadeToColor?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function CourtBanner({
  venueName,
  courtCount,
  badgeText,
  height = 176,
  variant = "court",
  fadeToColor = "#FFFFFF",
  children,
  style,
  className = "",
}: CourtBannerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `courtGrad_${uid}`;

  const baseColors: [string, string, string] =
    variant === "map"
      ? ["#EFEFF2", "#F4EBE5", "#E8EAEE"]
      : variant === "event"
        ? ["#FDE8DC", "#F5EAE4", "#EFEFF2"]
        : ["#F7EFE8", "#F9DFCE", "#EFEFF2"];

  const pillLabel =
    badgeText ??
    (courtCount
      ? `${courtCount} Badminton Courts`
      : venueName
        ? venueName
        : undefined);

  return (
    <View
      className={`relative overflow-hidden ${className}`}
      style={[{ height, backgroundColor: baseColors[0] }, style]}
    >
      <LinearGradient
        colors={baseColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {variant === "map" ? (
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 400 200"
          preserveAspectRatio="xMidYMid slice"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#EA580C" stopOpacity={0.18} />
              <Stop offset="100%" stopColor="#18181B" stopOpacity={0.05} />
            </SvgGradient>
          </Defs>
          {/* Architectural street / club sector grid */}
          <Path
            d="M-20,40 L420,95 M-20,130 L420,80 M70,-10 L130,210 M240,-10 L210,210 M330,-10 L365,210"
            stroke="#18181B"
            strokeOpacity={0.07}
            strokeWidth={1.5}
          />
          <Path
            d="M40,170 Q150,70 290,115 T410,45"
            stroke="#EA580C"
            strokeOpacity={0.25}
            strokeWidth={2.5}
            fill="none"
            strokeDasharray="6 6"
          />
          {/* Club location pulse & pin */}
          <Circle cx={225} cy={94} r={44} fill={`url(#${gradId})`} />
          <Circle cx={225} cy={94} r={22} fill="#EA580C" fillOpacity={0.16} />
          <Circle cx={225} cy={94} r={8} fill="#18181B" />
          <Circle cx={225} cy={94} r={3.5} fill="#FFFFFF" />
        </Svg>
      ) : variant === "event" ? (
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 400 200"
          preserveAspectRatio="xMidYMid slice"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#EA580C" stopOpacity={0.28} />
              <Stop offset="100%" stopColor="#F9B487" stopOpacity={0.08} />
            </SvgGradient>
          </Defs>
          <Circle cx={330} cy={38} r={90} fill={`url(#${gradId})`} />
          <Path
            d="M-10,145 C90,75 215,170 410,65"
            stroke="#EA580C"
            strokeOpacity={0.28}
            strokeWidth={2}
            fill="none"
          />
          <Path
            d="M-10,165 C105,95 230,190 410,85"
            stroke="#18181B"
            strokeOpacity={0.1}
            strokeWidth={1.2}
            fill="none"
          />
        </Svg>
      ) : (
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 400 200"
          preserveAspectRatio="xMidYMid slice"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#EA580C" stopOpacity={0.22} />
              <Stop offset="100%" stopColor="#F9B487" stopOpacity={0.04} />
            </SvgGradient>
          </Defs>
          {/* Warm architectural light wash */}
          <Circle cx={320} cy={24} r={115} fill={`url(#${gradId})`} />
          {/* Precision architectural badminton court linework */}
          <Rect
            x={42}
            y={24}
            width={316}
            height={152}
            rx={6}
            fill="#FFFFFF"
            fillOpacity={0.42}
            stroke="#18181B"
            strokeOpacity={0.14}
            strokeWidth={1.6}
          />
          {/* Singles sidelines */}
          <Line x1={62} y1={24} x2={62} y2={176} stroke="#18181B" strokeOpacity={0.11} strokeWidth={1.2} />
          <Line x1={338} y1={24} x2={338} y2={176} stroke="#18181B" strokeOpacity={0.11} strokeWidth={1.2} />
          {/* Doubles long service lines */}
          <Line x1={42} y1={38} x2={358} y2={38} stroke="#18181B" strokeOpacity={0.11} strokeWidth={1.2} />
          <Line x1={42} y1={162} x2={358} y2={162} stroke="#18181B" strokeOpacity={0.11} strokeWidth={1.2} />
          {/* Short service lines */}
          <Line x1={42} y1={76} x2={358} y2={76} stroke="#18181B" strokeOpacity={0.12} strokeWidth={1.2} />
          <Line x1={42} y1={124} x2={358} y2={124} stroke="#18181B" strokeOpacity={0.12} strokeWidth={1.2} />
          {/* Center service lines */}
          <Line x1={200} y1={24} x2={200} y2={76} stroke="#18181B" strokeOpacity={0.12} strokeWidth={1.2} />
          <Line x1={200} y1={124} x2={200} y2={176} stroke="#18181B" strokeOpacity={0.12} strokeWidth={1.2} />
          {/* Apricot net highlight */}
          <Line x1={32} y1={100} x2={368} y2={100} stroke="#EA580C" strokeOpacity={0.55} strokeWidth={2.2} />
        </Svg>
      )}

      {/* Smooth vertical dissolve into card surface */}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,255,255,0)", fadeToColor]}
        locations={[0.42, 1]}
        style={StyleSheet.absoluteFill}
      />

      {pillLabel ? (
        <View
          className="absolute bottom-[12px] left-[14px] rounded-pill bg-white/90 px-[11px] py-[5px]"
          style={{ boxShadow: shadows.pill }}
        >
          <Text className="font-manrope-semibold text-[11px] text-ink">
            {pillLabel}
          </Text>
        </View>
      ) : null}

      {children}
    </View>
  );
}
