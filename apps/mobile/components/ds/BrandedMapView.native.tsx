import { useMemo, useRef, useState } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from "react-native-maps";
import Svg, { Path } from "react-native-svg";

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
  const mapRef = useRef<MapView | null>(null);
  const firstMarker = markers[0];

  const centerLat = initialLatitude ?? firstMarker?.latitude ?? 51.4215;
  const centerLng = initialLongitude ?? firstMarker?.longitude ?? -0.2064;

  const [internalSelectedId, setInternalSelectedId] = useState<string | undefined>(
    selectedMarkerId ?? firstMarker?.id
  );
  const [regionDelta, setRegionDelta] = useState(initialDelta);

  const activeId = selectedMarkerId ?? internalSelectedId ?? firstMarker?.id;
  const activeMarker = useMemo(
    () => markers.find((m) => m.id === activeId) ?? firstMarker,
    [markers, activeId, firstMarker]
  );

  const initialRegion: Region = useMemo(
    () => ({
      latitude: centerLat,
      longitude: centerLng,
      latitudeDelta: initialDelta,
      longitudeDelta: initialDelta,
    }),
    [centerLat, centerLng, initialDelta]
  );

  const handleSelect = (m: BrandedMapMarker) => {
    setInternalSelectedId(m.id);
    onSelectMarker?.(m.id);
    mapRef.current?.animateToRegion(
      {
        latitude: m.latitude,
        longitude: m.longitude,
        latitudeDelta: regionDelta,
        longitudeDelta: regionDelta,
      },
      260
    );
  };

  const handleZoom = (factor: number) => {
    const nextDelta = Math.min(Math.max(0.004, regionDelta * factor), 0.5);
    setRegionDelta(nextDelta);
    const targetLat = activeMarker?.latitude ?? centerLat;
    const targetLng = activeMarker?.longitude ?? centerLng;
    mapRef.current?.animateToRegion(
      {
        latitude: targetLat,
        longitude: targetLng,
        latitudeDelta: nextDelta,
        longitudeDelta: nextDelta,
      },
      220
    );
  };

  const openDirections = (m: BrandedMapMarker) => {
    const url = buildGoogleMapsDirectionsUrl(m.latitude, m.longitude, m.title);
    Linking.openURL(url).catch(() => undefined);
  };

  return (
    <View
      className="relative overflow-hidden rounded-[24px] bg-surface-raised"
      style={{ height, borderCurve: "continuous", boxShadow: shadows.card }}
    >
      <MapView
        ref={mapRef}
        style={{ width: "100%", height: "100%" }}
        provider={Platform.OS === "android" ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        customMapStyle={RALLY_GOOGLE_MAP_STYLE}
        showsCompass={false}
        showsTraffic={false}
        showsBuildings={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {markers.map((marker) => {
          const isSelected = marker.id === activeMarker?.id;
          return (
            <Marker
              key={marker.id}
              coordinate={{
                latitude: marker.latitude,
                longitude: marker.longitude,
              }}
              onPress={() => handleSelect(marker)}
              tracksViewChanges={false}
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
                    style={{ backgroundColor: isSelected ? "#FFFFFF" : "#EA580C" }}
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
            </Marker>
          );
        })}
      </MapView>

      {/* Top-Left Branded Map Header Pill */}
      {headerBadgeText ? (
        <View
          className="absolute left-[12px] top-[12px] flex-row items-center gap-[6px] rounded-pill bg-surface-raised px-[12px] py-[6px]"
          style={{ boxShadow: shadows.pill }}
        >
          <View className="h-[8px] w-[8px] rounded-full bg-apricot" />
          <Text className="font-manrope-bold text-[12px] text-ink">
            {headerBadgeText}
          </Text>
        </View>
      ) : null}

      {/* Top-Right Zoom & Recenter Controls */}
      <View className="absolute right-[12px] top-[12px] gap-[6px]">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => handleZoom(0.55)}
          className="h-[34px] w-[34px] items-center justify-center rounded-full bg-surface-raised"
          style={{ boxShadow: shadows.pill }}
        >
          <Text className="font-manrope-extrabold text-[16px] text-ink">+</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => handleZoom(1.75)}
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
          style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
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
                <View
                  className="flex-row items-center gap-[5px] rounded-pill bg-surface-sunken px-[11px] py-[8px]"
                >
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
