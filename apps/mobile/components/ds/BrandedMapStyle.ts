export interface BrandedMapMarker {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  priceLabel?: string;
  latitude: number;
  longitude: number;
  onPress?: () => void;
  ctaLabel?: string;
}

export interface BrandedMapViewProps {
  markers: BrandedMapMarker[];
  initialLatitude?: number;
  initialLongitude?: number;
  initialDelta?: number;
  height?: number;
  headerBadgeText?: string;
  selectedMarkerId?: string;
  onSelectMarker?: (id: string) => void;
  showDirectionsButton?: boolean;
}

/**
 * Custom Google Maps Styling JSON — Rally Apricot-Obsidian & Pure Alabaster Theme
 * Matches DESIGN.md / ADR-0014:
 * - Land canvas: Pure Alabaster (#F5F5F7 / #EFEFF2)
 * - Sports complexes & parks: Warm Apricot tint (#FDE8DC) with Deep Terracotta (#C83E12) labels
 * - Roads: Crisp White (#FFFFFF) local roads, Warm Apricot (#F9B487 / #F27438) arterials/highways
 * - Water: Cool Alabaster Slate (#E2E5EC)
 * - Labels: Glossy Obsidian (#18181B) & Charcoal (#52525B)
 */
export const RALLY_GOOGLE_MAP_STYLE = [
  {
    elementType: "geometry",
    stylers: [{ color: "#F5F5F7" }],
  },
  {
    elementType: "labels.icon",
    stylers: [{ visibility: "off" }],
  },
  {
    elementType: "labels.text.fill",
    stylers: [{ color: "#52525B" }],
  },
  {
    elementType: "labels.text.stroke",
    stylers: [{ color: "#FFFFFF" }, { weight: 3 }],
  },
  {
    featureType: "administrative",
    elementType: "geometry.stroke",
    stylers: [{ color: "#E4E4E7" }],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#18181B" }],
  },
  {
    featureType: "administrative.neighborhood",
    elementType: "labels.text.fill",
    stylers: [{ color: "#52525B" }],
  },
  {
    featureType: "landscape.man_made",
    elementType: "geometry.fill",
    stylers: [{ color: "#EFEFF2" }],
  },
  {
    featureType: "landscape.natural",
    elementType: "geometry.fill",
    stylers: [{ color: "#F5F5F7" }],
  },
  {
    featureType: "poi",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "poi.park",
    stylers: [{ visibility: "on" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry.fill",
    stylers: [{ color: "#FDE8DC" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#C83E12" }],
  },
  {
    featureType: "poi.sports_complex",
    stylers: [{ visibility: "on" }],
  },
  {
    featureType: "poi.sports_complex",
    elementType: "geometry.fill",
    stylers: [{ color: "#F9B487" }],
  },
  {
    featureType: "poi.sports_complex",
    elementType: "labels.text.fill",
    stylers: [{ color: "#9A3412" }],
  },
  {
    featureType: "road",
    elementType: "geometry.fill",
    stylers: [{ color: "#FFFFFF" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#E4E4E7" }],
  },
  {
    featureType: "road.arterial",
    elementType: "geometry.fill",
    stylers: [{ color: "#FFFFFF" }],
  },
  {
    featureType: "road.arterial",
    elementType: "labels.text.fill",
    stylers: [{ color: "#52525B" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.fill",
    stylers: [{ color: "#FDE8DC" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#F9B487" }],
  },
  {
    featureType: "road.highway.controlled_access",
    elementType: "geometry.fill",
    stylers: [{ color: "#F9B487" }],
  },
  {
    featureType: "road.highway.controlled_access",
    elementType: "geometry.stroke",
    stylers: [{ color: "#F27438" }],
  },
  {
    featureType: "road.local",
    elementType: "labels.text.fill",
    stylers: [{ color: "#8E8E93" }],
  },
  {
    featureType: "transit.line",
    elementType: "geometry",
    stylers: [{ color: "#E4E4E7" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#EA580C" }],
  },
  {
    featureType: "water",
    elementType: "geometry.fill",
    stylers: [{ color: "#E2E5EC" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#71717A" }],
  },
];

export function buildGoogleMapsDirectionsUrl(
  latitude: number,
  longitude: number,
  label?: string
): string {
  const query = label
    ? `${encodeURIComponent(label)}@${latitude},${longitude}`
    : `${latitude},${longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${query}`;
}
