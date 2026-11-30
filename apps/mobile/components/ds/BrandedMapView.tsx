import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";

import {
  buildGoogleMapsDirectionsUrl,
  RALLY_GOOGLE_MAP_STYLE,
  type BrandedMapMarker,
  type BrandedMapViewProps,
} from "./BrandedMapStyle";
import { PressableScale } from "./PressableScale";
import { MapPinIcon } from "./icons";
import { shadows } from "./shadows";

export type { BrandedMapMarker, BrandedMapViewProps };
export { RALLY_GOOGLE_MAP_STYLE };

export function BrandedMapView({
  markers,
  initialLatitude,
  initialLongitude,
  initialDelta = 0.035,
  height = 240,
  headerBadgeText,
  selectedMarkerId,
  onSelectMarker,
  showDirectionsButton = true,
}: BrandedMapViewProps) {
  const firstMarker = markers[0];
  const centerLat = initialLatitude ?? firstMarker?.latitude ?? 51.4215;
  const centerLng = initialLongitude ?? firstMarker?.longitude ?? -0.2064;

  const [internalSelectedId, setInternalSelectedId] = useState<string | undefined>(
    selectedMarkerId ?? firstMarker?.id
  );
  const [zoomScale, setZoomScale] = useState(1);
  const [webSdkReady, setWebSdkReady] = useState(false);
  const webMapContainerRef = useRef<any>(null);
  const webMapInstanceRef = useRef<any>(null);

  const apiKey =
    typeof process !== "undefined"
      ? process.env?.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
      : undefined;

  const activeId = selectedMarkerId ?? internalSelectedId ?? firstMarker?.id;
  const activeMarker = useMemo(
    () => markers.find((m) => m.id === activeId) ?? firstMarker,
    [markers, activeId, firstMarker]
  );

  // Load Google Maps JS SDK on Web when EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is configured
  useEffect(() => {
    if (Platform.OS !== "web" || !apiKey || typeof window === "undefined") {
      return;
    }
    const win = window as any;
    if (win.google?.maps?.Map) {
      setWebSdkReady(true);
      return;
    }
    const existingScript = document.getElementById("rally-google-maps-sdk");
    if (existingScript) {
      existingScript.addEventListener("load", () => setWebSdkReady(true));
      return;
    }
    const script = document.createElement("script");
    script.id = "rally-google-maps-sdk";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.onload = () => setWebSdkReady(true);
    document.head.appendChild(script);
  }, [apiKey]);

  useEffect(() => {
    if (
      Platform.OS !== "web" ||
      !webSdkReady ||
      !webMapContainerRef.current ||
      typeof window === "undefined"
    ) {
      return;
    }
    const win = window as any;
    if (!win.google?.maps?.Map) return;

    const map = new win.google.maps.Map(webMapContainerRef.current, {
      center: {
        lat: activeMarker?.latitude ?? centerLat,
        lng: activeMarker?.longitude ?? centerLng,
      },
      zoom: 14,
      styles: RALLY_GOOGLE_MAP_STYLE,
      disableDefaultUI: true,
      gestureHandling: "greedy",
    });
    webMapInstanceRef.current = map;
  }, [webSdkReady, centerLat, centerLng, activeMarker?.latitude, activeMarker?.longitude]);

  const handleSelect = (m: BrandedMapMarker) => {
    setInternalSelectedId(m.id);
    onSelectMarker?.(m.id);
    if (webMapInstanceRef.current?.panTo) {
      webMapInstanceRef.current.panTo({ lat: m.latitude, lng: m.longitude });
    }
  };

  const handleZoom = (factor: number) => {
    setZoomScale((prev) => Math.min(Math.max(0.6, prev * factor), 2.8));
    if (webMapInstanceRef.current?.getZoom) {
      const currentZoom = webMapInstanceRef.current.getZoom() || 14;
      webMapInstanceRef.current.setZoom(
        factor > 1 ? currentZoom + 1 : currentZoom - 1
      );
    }
  };

  const openDirections = (m: BrandedMapMarker) => {
    const url = buildGoogleMapsDirectionsUrl(m.latitude, m.longitude, m.title);
    Linking.openURL(url).catch(() => undefined);
  };

  // Project lat/lng onto branded canvas % coordinates around active center
  const projectMarker = (m: BrandedMapMarker, idx: number) => {
    const span = Math.max(0.015, initialDelta * 2.4) / zoomScale;
    const dLat = (m.latitude - centerLat) / span;
    const dLng = (m.longitude - centerLng) / (span * 1.4);

    // Default staggered layout when multiple markers share the same venue coordinates
    const sameCoordIndex = markers
      .slice(0, idx)
      .filter(
        (other) =>
          Math.abs(other.latitude - m.latitude) < 0.0005 &&
          Math.abs(other.longitude - m.longitude) < 0.0005
      ).length;

    const offsetX = sameCoordIndex === 0 ? 0 : sameCoordIndex % 2 === 1 ? 14 : -14;
    const offsetY = sameCoordIndex === 0 ? 0 : -sameCoordIndex * 9;

    const leftPct = Math.min(82, Math.max(18, 48 + dLng * 55 + offsetX));
    const topPct = Math.min(64, Math.max(20, 44 - dLat * 55 + offsetY));
    return { leftPct, topPct };
  };

  return (
    <View
      className="relative overflow-hidden rounded-[24px] bg-surface-raised"
      style={{ height, borderCurve: "continuous", boxShadow: shadows.card }}
    >
      {/* Live Google Maps JS container when API key is configured on Web */}
      {Platform.OS === "web" && apiKey && webSdkReady ? (
        <View
          ref={webMapContainerRef}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        /* Branded Apricot-Obsidian & Alabaster Interactive Vector Map Canvas (matches RALLY_GOOGLE_MAP_STYLE) */
        <View className="h-full w-full" style={{ backgroundColor: "#F5F5F7" }}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 400 240"
            preserveAspectRatio="xMidYMid slice"
          >
            <Defs>
              <SvgGradient id="parkFill" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#FDE8DC" stopOpacity="0.95" />
                <Stop offset="1" stopColor="#F9B487" stopOpacity="0.45" />
              </SvgGradient>
            </Defs>

            {/* Alabaster Base Land */}
            <Rect x="0" y="0" width="400" height="240" fill="#F5F5F7" />

            {/* Urban Neighbourhood Blocks (#EFEFF2) */}
            <Rect x="18" y="16" width="96" height="64" rx="8" fill="#EFEFF2" />
            <Rect x="134" y="14" width="110" height="54" rx="8" fill="#EFEFF2" />
            <Rect x="24" y="102" width="84" height="72" rx="8" fill="#EFEFF2" />
            <Rect x="272" y="114" width="108" height="76" rx="10" fill="#EFEFF2" />

            {/* Wimbledon Park & Sports Complex Zones (#FDE8DC / #F9B487) */}
            <Path
              d="M135,88 Q195,74 248,96 Q266,136 232,172 Q170,182 132,148 Z"
              fill="url(#parkFill)"
            />
            <Path
              d="M284,18 Q348,14 382,48 Q388,88 334,96 Q286,86 284,18 Z"
              fill="#FDE8DC"
            />

            {/* Water: Wimbledon Park Lake & River Wandle (#E2E5EC) */}
            <Path
              d="M210,112 Q232,108 242,126 Q234,144 212,138 Q198,126 210,112 Z"
              fill="#E2E5EC"
            />
            <Path
              d="M312,0 Q302,85 328,150 Q352,205 344,240"
              stroke="#E2E5EC"
              strokeWidth="12"
              fill="none"
              strokeLinecap="round"
            />

            {/* Local White Roads (#FFFFFF with #E4E4E7 casing) */}
            <Path
              d="M0,88 L400,76 M0,156 L400,168 M122,0 L114,240 M264,0 L276,240"
              stroke="#E4E4E7"
              strokeWidth="7"
              fill="none"
            />
            <Path
              d="M0,88 L400,76 M0,156 L400,168 M122,0 L114,240 M264,0 L276,240"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              fill="none"
            />

            {/* Apricot Arterial Highway A219 / A3 (#FDE8DC fill + #F9B487 / #F27438 stroke) */}
            <Path
              d="M-10,192 Q140,136 268,94 Q342,68 410,36"
              stroke="#F27438"
              strokeWidth="7.5"
              strokeOpacity="0.55"
              fill="none"
            />
            <Path
              d="M-10,192 Q140,136 268,94 Q342,68 410,36"
              stroke="#FDE8DC"
              strokeWidth="4.5"
              fill="none"
            />

            {/* Branded Map Labels (Google Maps style typography) */}
            <SvgText
              x="54"
              y="52"
              fill="#52525B"
              fontSize="9"
              fontWeight="700"
              letterSpacing="0.8"
            >
              WIMBLEDON
            </SvgText>
            <SvgText
              x="156"
              y="134"
              fill="#C83E12"
              fontSize="9"
              fontWeight="700"
            >
              Cranbrook Courts
            </SvgText>
            <SvgText
              x="306"
              y="60"
              fill="#C83E12"
              fontSize="8.5"
              fontWeight="600"
            >
              Wimbledon Park
            </SvgText>
            <SvgText
              x="292"
              y="148"
              fill="#71717A"
              fontSize="8.5"
              fontWeight="600"
            >
              SW19 · Southfields
            </SvgText>

            {/* Subtle Radar Range Ring around active club */}
            <Circle
              cx="192"
              cy="108"
              r={36 * zoomScale}
              fill="rgba(234, 88, 12, 0.07)"
              stroke="rgba(234, 88, 12, 0.25)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
          </Svg>
        </View>
      )}

      {/* Interactive Branded Markers */}
      {markers.map((marker, idx) => {
        const isSelected = marker.id === activeMarker?.id;
        const { leftPct, topPct } = projectMarker(marker, idx);
        return (
          <View
            key={marker.id}
            style={{
              position: "absolute",
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: [{ translateX: -36 }, { translateY: -36 }],
              zIndex: isSelected ? 20 : 10,
            }}
          >
            <PressableScale
              accessibilityLabel={`Map pin: ${marker.title}`}
              onPress={() => handleSelect(marker)}
              scaleTo={0.94}
            >
              <View className="items-center">
                <View
                  className="flex-row items-center gap-[5px] rounded-pill px-[11px] py-[6px]"
                  style={{
                    backgroundColor: isSelected ? "#EA580C" : "#18181B",
                    boxShadow: isSelected ? shadows.apricot : shadows.obsidian,
                  }}
                >
                  <View
                    className="h-[7px] w-[7px] rounded-full"
                    style={{
                      backgroundColor: isSelected ? "#FFFFFF" : "#EA580C",
                    }}
                  />
                  <Text
                    className="font-manrope-extrabold text-[12px] text-white"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {marker.priceLabel ?? marker.badge ?? "WRFC"}
                  </Text>
                </View>
                <View
                  style={{
                    width: 0,
                    height: 0,
                    borderLeftWidth: 5,
                    borderRightWidth: 5,
                    borderTopWidth: 6,
                    borderLeftColor: "transparent",
                    borderRightColor: "transparent",
                    borderTopColor: isSelected ? "#EA580C" : "#18181B",
                  }}
                />
              </View>
            </PressableScale>
          </View>
        );
      })}

      {/* Top-Left Branded Map Header Pill */}
      {headerBadgeText ? (
        <View
          className="absolute left-[12px] top-[12px] flex-row items-center gap-[6px] rounded-pill bg-surface-raised px-[12px] py-[6px]"
          style={{ boxShadow: shadows.pill, zIndex: 30 }}
        >
          <View className="h-[8px] w-[8px] rounded-full bg-apricot" />
          <Text className="font-manrope-bold text-[12px] text-ink">
            {headerBadgeText}
          </Text>
        </View>
      ) : null}

      {/* Top-Right Zoom Controls */}
      <View
        className="absolute right-[12px] top-[12px] gap-[6px]"
        style={{ zIndex: 30 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => handleZoom(1.25)}
          className="h-[34px] w-[34px] items-center justify-center rounded-full bg-surface-raised"
          style={{ boxShadow: shadows.pill }}
        >
          <Text className="font-manrope-extrabold text-[16px] text-ink">+</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => handleZoom(0.8)}
          className="h-[34px] w-[34px] items-center justify-center rounded-full bg-surface-raised"
          style={{ boxShadow: shadows.pill }}
        >
          <Text className="font-manrope-extrabold text-[16px] text-ink">−</Text>
        </Pressable>
      </View>

      {/* Bottom Floating Selected Pin Card */}
      {activeMarker ? (
        <View
          className="absolute bottom-[12px] left-[12px] right-[12px] flex-row items-center justify-between gap-[10px] rounded-[18px] bg-surface-raised px-[14px] py-[11px]"
          style={{
            borderCurve: "continuous",
            boxShadow: shadows.raised,
            zIndex: 30,
          }}
        >
          <Pressable
            className="flex-1 flex-row items-center gap-[10px]"
            onPress={() => activeMarker.onPress?.()}
          >
            <View
              className="h-[36px] w-[36px] items-center justify-center rounded-[12px]"
              style={{ backgroundColor: "#FDE8DC" }}
            >
              <MapPinIcon size={17} color="#EA580C" />
            </View>
            <View className="flex-1">
              <Text
                className="font-manrope-bold text-[14px] text-ink"
                numberOfLines={1}
              >
                {activeMarker.title}
              </Text>
              {activeMarker.subtitle ? (
                <Text
                  className="mt-[1px] font-manrope-medium text-[12px] text-ink-secondary"
                  numberOfLines={1}
                >
                  {activeMarker.subtitle}
                </Text>
              ) : null}
            </View>
          </Pressable>

          <View className="flex-row items-center gap-[8px]">
            {showDirectionsButton ? (
              <PressableScale
                accessibilityLabel={`Get directions to ${activeMarker.title}`}
                onPress={() => openDirections(activeMarker)}
              >
                <View className="flex-row items-center gap-[5px] rounded-pill bg-surface-sunken px-[11px] py-[8px]">
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M7 17L17 7M9 7h8v8"
                      stroke="#18181B"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                  <Text className="font-manrope-bold text-[12px] text-ink">
                    Directions
                  </Text>
                </View>
              </PressableScale>
            ) : null}

            {activeMarker.onPress ? (
              <PressableScale
                accessibilityLabel={`${activeMarker.ctaLabel ?? "Open"} ${activeMarker.title}`}
                onPress={activeMarker.onPress}
              >
                <View
                  className="rounded-pill px-[13px] py-[8px]"
                  style={{ backgroundColor: "#18181B" }}
                >
                  <Text className="font-manrope-bold text-[12px] text-white">
                    {activeMarker.ctaLabel ?? "View"}
                  </Text>
                </View>
              </PressableScale>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
