import { useCallback, useEffect, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { BrandedMapView } from "../../components/ds/BrandedMapView";
import { Button } from "../../components/ds/Button";
import { CourtBanner } from "../../components/ds/CourtBanner";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { PressableScale } from "../../components/ds/PressableScale";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import { shadows } from "../../components/ds/shadows";
import {
  AlertCircleIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  StarIcon,
} from "../../components/ds/icons";
import { apiRequest } from "../../lib/apiClient";
import { profileStore, useProfile } from "../../lib/profileStore";

interface FacilityItem {
  id: string;
  name: string;
  surface?: string;
  isActive: boolean;
}

interface PriceMatrix {
  memberHourlyPence: number;
  visitorHourlyPence: number;
}

interface BookingRule {
  audience: string;
  advanceBookingDays: number;
  releaseTime: string;
  maxDailyBookingsPerUser: number;
}

interface CancellationPolicy {
  hoursBeforeStart: number;
  refundPercentage: number;
}

interface VenueDetailData {
  id: string;
  clubId: string;
  name: string;
  addressLine1: string;
  postcode: string;
  latitude: number;
  longitude: number;
  photos: string[];
  amenities: string[];
  facilities: FacilityItem[];
  priceMatrix: PriceMatrix;
  bookingRules: BookingRule[];
  cancellationPolicy: CancellationPolicy;
}

const FALLBACK_VENUE_DETAIL: VenueDetailData = {
  id: "ven_wrfc",
  clubId: "club_wrfc",
  name: "Wimbledon Racquets & Fitness Club (WRFC)",
  addressLine1: "Cranbrook Road",
  postcode: "SW19 4HD",
  latitude: 51.4215,
  longitude: -0.2064,
  photos: [
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea",
    "https://images.unsplash.com/photo-1546519638-68e109498ffc",
    "https://images.unsplash.com/photo-1511193311914-0346f16efe90",
  ],
  amenities: [
    "parking",
    "showers",
    "lockers",
    "cafe",
    "bar",
    "pro_shop",
    "wifi",
  ],
  facilities: [
    { id: "fac_c1", name: "Badminton Court 1", surface: "Sprung wood", isActive: true },
    { id: "fac_c2", name: "Badminton Court 2", surface: "Sprung wood", isActive: true },
    { id: "fac_c3", name: "Badminton Court 3", surface: "Sprung wood", isActive: true },
    { id: "fac_c4", name: "Badminton Court 4", surface: "Sprung wood", isActive: true },
    { id: "fac_c5", name: "Badminton Court 5", surface: "Sprung wood", isActive: true },
    { id: "fac_c6", name: "Badminton Court 6", surface: "Sprung wood", isActive: true },
    { id: "fac_c7", name: "Badminton Court 7", surface: "Sprung wood", isActive: true },
  ],
  priceMatrix: {
    memberHourlyPence: 1000,
    visitorHourlyPence: 2600,
  },
  bookingRules: [
    { audience: "member", advanceBookingDays: 14, releaseTime: "11:00", maxDailyBookingsPerUser: 2 },
    { audience: "visitor", advanceBookingDays: 0, releaseTime: "07:00", maxDailyBookingsPerUser: 1 },
  ],
  cancellationPolicy: {
    hoursBeforeStart: 48,
    refundPercentage: 100,
  },
};

export default function VenueDetailScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const venueId = params.id || "ven_wrfc";

  const { width } = useWindowDimensions();
  const photoWidth = Math.round(width * 0.84);

  const profile = useProfile();
  const [venue, setVenue] = useState<VenueDetailData>(FALLBACK_VENUE_DETAIL);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [isMember, setIsMember] = useState(
    () => profileStore.getProfile().clubMembership?.status === "active"
  );

  useEffect(() => {
    setIsMember(profile.clubMembership?.status === "active");
  }, [profile.clubMembership?.status]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      apiRequest(`/v1/venues/${venueId}`)
        .then((res) => {
          if (!mounted) return;
          if (res.status === 200 && res.data) {
            setVenue({
              ...FALLBACK_VENUE_DETAIL,
              ...res.data,
              facilities: res.data.facilities?.length
                ? res.data.facilities
                : FALLBACK_VENUE_DETAIL.facilities,
              priceMatrix: res.data.priceMatrix || FALLBACK_VENUE_DETAIL.priceMatrix,
            });
          }
        })
        .catch(() => {});

      apiRequest<{ memberships?: any[] }>("/v1/me/memberships")
        .then((memRes) => {
          if (!mounted) return;
          if (memRes.status === 200 && Array.isArray(memRes.data?.memberships)) {
            const activeMem =
              memRes.data.memberships.find((m: any) => m.status === "active") ||
              memRes.data.memberships[0];
            if (activeMem) {
              profileStore.updateProfile({
                clubMembership: {
                  clubId: activeMem.clubId || "club_wrfc",
                  clubName: activeMem.clubName || "WRFC",
                  membershipNumber: activeMem.membershipNumber,
                  status: activeMem.status || "active",
                },
              });
              if (activeMem.status === "active") {
                setIsMember(true);
              }
            }
          }
        })
        .catch(() => {});

      return () => {
        mounted = false;
      };
    }, [venueId])
  );

  const memberPrice = (venue.priceMatrix.memberHourlyPence / 100).toFixed(2);
  const visitorPrice = (venue.priceMatrix.visitorHourlyPence / 100).toFixed(2);

  const bannerVariants: ("court" | "event" | "map")[] = ["court", "event", "map"];
  const bannerLabels = [
    `${venue.facilities.length} Indoor Courts`,
    "Sprung Wood Championship Flooring",
    `${venue.addressLine1}, ${venue.postcode}`,
  ];

  return (
    <View className="flex-1 bg-page">
      {/* Hovering Top Bar with Circular Elevated Back Button + Bell + Profile Avatar */}
      <HoveringTopBar horizontalPadding={16}>
        <TopBarAvatar showBack showInboxBell />
      </HoveringTopBar>

      <ScrollView
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 12),
          paddingBottom: Math.max(insets.bottom + 116, 136),
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Architectural Court Banner Carousel */}
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => {
              const x = e.nativeEvent.contentOffset.x;
              const idx = Math.round(x / (photoWidth + 12));
              setActivePhotoIdx(idx);
            }}
            scrollEventThrottle={16}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
          >
            {venue.photos.map((photoUrl, index) => (
              <View
                key={`${photoUrl}-${index}`}
                className="overflow-hidden rounded-[24px] bg-surface-raised"
                style={{
                  width: photoWidth,
                  height: 204,
                  borderCurve: "continuous",
                  boxShadow: shadows.card,
                }}
              >
                <CourtBanner
                  variant={bannerVariants[index % bannerVariants.length]}
                  height={204}
                  badgeText={bannerLabels[index % bannerLabels.length]}
                  fadeToColor="#FFFFFF"
                />
              </View>
            ))}
          </ScrollView>

          {/* Carousel indicators */}
          <View className="mt-[10px] flex-row justify-center gap-[6px]">
            {venue.photos.map((_, i) => (
              <View
                key={i}
                className="h-[6px] rounded-full"
                style={{
                  width: i === activePhotoIdx ? 20 : 6,
                  backgroundColor: i === activePhotoIdx ? "#18181B" : "#D4D4D8",
                }}
              />
            ))}
          </View>
        </View>

        {/* Venue Info */}
        <View className="px-[16px] pt-[18px]">
          <View className="mb-[8px]">
            <Badge tone="apricot">
              {`${venue.facilities.length} Badminton Courts · From £${isMember ? memberPrice : visitorPrice}/hr`}
            </Badge>
          </View>

          <Text className="font-manrope-extrabold text-[24px] leading-[30px] tracking-[-0.48px] text-ink">
            {venue.name}
          </Text>

          <View className="mt-[8px] flex-row flex-wrap items-center gap-[14px]">
            <View className="flex-row items-center gap-[5px]">
              <StarIcon size={14} color="#EA580C" />
              <Text
                className="font-manrope-bold text-[14px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                4.9{" "}
                <Text className="font-manrope text-[13px] text-ink-secondary">
                  (142 reviews)
                </Text>
              </Text>
            </View>

            <View className="flex-row items-center gap-[5px]">
              <MapPinIcon size={14} color="#52525B" />
              <Text className="font-manrope-medium text-[13px] text-ink-secondary">
                {venue.addressLine1}, {venue.postcode}
              </Text>
            </View>
          </View>

          {/* Visitor / Member Rate Banner (Borderless) */}
          {!isMember ? (
            <View
              className="mt-[18px] rounded-[20px] p-[16px]"
              style={{
                backgroundColor: "#FDE8DC",
                borderCurve: "continuous",
              }}
            >
              <View className="flex-row items-start gap-[10px]">
                <AlertCircleIcon size={20} color="#EA580C" />
                <View className="flex-1">
                  <Text className="font-manrope-bold text-[14px] text-ink">
                    Visitor Booking Policy
                  </Text>
                  <Text className="mt-[3px] font-manrope text-[12px] leading-[18px] text-ink-secondary">
                    Visitors can book courts on the day of play only (from 07:00). WRFC members can book up to 14 days in advance.
                  </Text>
                  <View className="mt-[10px] self-start">
                    <PressableScale
                      accessibilityLabel="Verify WRFC membership"
                      onPress={() => setMemberModalOpen(true)}
                    >
                      <View
                        className="rounded-pill px-[14px] py-[7px]"
                        style={{
                          backgroundColor: "#18181B",
                          boxShadow: shadows.obsidianPress,
                        }}
                      >
                        <Text className="font-manrope-bold text-[12px] text-white">
                          I'm a WRFC Member
                        </Text>
                      </View>
                    </PressableScale>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View
              className="mt-[18px] flex-row items-center justify-between gap-[10px] rounded-[20px] p-[14px]"
              style={{
                backgroundColor: "#DCFCE7",
                borderCurve: "continuous",
              }}
            >
              <View className="flex-1 flex-row items-center gap-[8px]">
                <CheckIcon size={18} color="#16A34A" />
                <Text
                  className="flex-1 font-manrope-bold text-[13px] leading-[18px]"
                  style={{ color: "#15803D" }}
                >
                  WRFC Member Rate Active (14-day booking)
                </Text>
              </View>
              <Pressable className="shrink-0" onPress={() => setIsMember(false)}>
                <Text className="font-manrope-semibold text-[12px] text-ink-secondary underline">
                  Visitor rate
                </Text>
              </Pressable>
            </View>
          )}

          {/* Member vs Visitor Pricing Matrix */}
          <Text className="mb-[10px] mt-[24px] font-manrope-bold text-[18px] tracking-[-0.2px] text-ink">
            Pricing Breakdown
          </Text>
          <View
            className="overflow-hidden rounded-[24px] bg-surface-raised"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row bg-surface-subtle px-[16px] py-[11px]">
              <Text className="flex-1 font-manrope-semibold text-[12px] text-ink-secondary">
                Tier
              </Text>
              <Text className="w-[85px] text-right font-manrope-semibold text-[12px] text-ink-secondary">
                Hourly Rate
              </Text>
              <Text className="w-[110px] text-right font-manrope-semibold text-[12px] text-ink-secondary">
                Advance Window
              </Text>
            </View>

            {/* Member Row */}
            <View
              className="flex-row items-center px-[16px] py-[13px]"
              style={isMember ? { backgroundColor: "#DCFCE7" } : undefined}
            >
              <View className="flex-1">
                <Text className="font-manrope-bold text-[14px] text-ink">
                  WRFC Member
                </Text>
                <Text className="font-manrope text-[11px] text-ink-muted">
                  Included with club dues
                </Text>
              </View>
              <Text
                className="w-[85px] text-right font-manrope-bold text-[14px]"
                style={{
                  color: "#15803D",
                  fontVariant: ["tabular-nums"],
                }}
              >
                £{memberPrice}/hr
              </Text>
              <Text className="w-[110px] text-right font-manrope-semibold text-[12px] text-ink-secondary">
                14 days (11:00)
              </Text>
            </View>

            {/* Visitor Row */}
            <View
              className="flex-row items-center px-[16px] py-[13px]"
              style={!isMember ? { backgroundColor: "#FDE8DC" } : undefined}
            >
              <View className="flex-1">
                <Text className="font-manrope-bold text-[14px] text-ink">
                  Visitor / Guest
                </Text>
                <Text className="font-manrope text-[11px] text-ink-muted">
                  Pay-as-you-play
                </Text>
              </View>
              <Text
                className="w-[85px] text-right font-manrope-bold text-[14px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{visitorPrice}/hr
              </Text>
              <Text
                className="w-[110px] text-right font-manrope-semibold text-[12px]"
                style={{ color: "#C83E12" }}
              >
                Same-day (07:00)
              </Text>
            </View>
          </View>

          {/* Cancellation Policy Note */}
          <View className="mt-[12px] flex-row items-center gap-[7px] px-[4px]">
            <ClockIcon size={14} color="#52525B" />
            <Text className="flex-1 font-manrope-medium text-[12px] text-ink-secondary">
              Free cancellation up to {venue.cancellationPolicy.hoursBeforeStart} hours before start time ({venue.cancellationPolicy.refundPercentage}% refund).
            </Text>
          </View>

          {/* Court Facilities Summary */}
          <Text className="mb-[10px] mt-[26px] font-manrope-bold text-[18px] tracking-[-0.2px] text-ink">
            Court Facilities ({venue.facilities.length} Courts)
          </Text>
          <View
            className="rounded-[24px] bg-surface-raised p-[14px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row flex-wrap gap-[8px]">
              {venue.facilities.map((f) => (
                <View
                  key={f.id}
                  className="rounded-[14px] bg-surface-subtle px-[12px] py-[10px]"
                  style={{ minWidth: "47%", flexGrow: 1, borderCurve: "continuous" }}
                >
                  <Text className="font-manrope-bold text-[13px] text-ink">
                    {f.name}
                  </Text>
                  <Text className="mt-[2px] font-manrope text-[11px] text-ink-secondary">
                    {f.surface ?? "Sprung wood"} · Badminton
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Amenities Checklist */}
          <Text className="mb-[10px] mt-[26px] font-manrope-bold text-[18px] tracking-[-0.2px] text-ink">
            Amenities &amp; Features
          </Text>
          <View className="flex-row flex-wrap gap-[8px]">
            {venue.amenities.map((item) => (
              <View
                key={item}
                className="flex-row items-center gap-[6px] rounded-pill bg-surface-raised px-[13px] py-[8px]"
                style={{ boxShadow: shadows.pill }}
              >
                <CheckIcon size={14} color="#16A34A" />
                <Text className="font-manrope-semibold text-[12px] capitalize text-ink">
                  {item.replace("_", " ")}
                </Text>
              </View>
            ))}
          </View>

          {/* Branded Google Map Location & Directions */}
          <Text className="mb-[10px] mt-[26px] font-manrope-bold text-[18px] tracking-[-0.2px] text-ink">
            Location &amp; Directions
          </Text>
          <BrandedMapView
            height={236}
            headerBadgeText={`${venue.addressLine1}, ${venue.postcode}`}
            markers={[
              {
                id: venue.id,
                title: venue.name,
                subtitle: `${venue.addressLine1}, ${venue.postcode}`,
                priceLabel: `£${isMember ? memberPrice : visitorPrice}/hr`,
                latitude: venue.latitude ?? 51.4215,
                longitude: venue.longitude ?? -0.2064,
              },
            ]}
          />
        </View>
      </ScrollView>

      {/* Bottom Sticky CTA on Alabaster Gradient */}
      <LinearGradient
        colors={["rgba(245,245,247,0)", "#F5F5F7", "#F5F5F7"]}
        locations={[0, 0.4, 1]}
        className="absolute bottom-0 left-0 right-0"
        style={{
          paddingTop: 16,
          paddingHorizontal: 16,
          paddingBottom: Math.max(insets.bottom + 12, 26),
        }}
      >
        <Button
          size="lg"
          variant="primary"
          fullWidth
          onPress={() =>
            router.push({
              pathname: "/venue/[id]/slots" as any,
              params: {
                id: venue.id,
                audience: isMember ? "member" : "visitor",
              },
            })
          }
        >
          View Slots &amp; Book · {isMember ? `£${memberPrice}/hr` : `£${visitorPrice}/hr`}
        </Button>
      </LinearGradient>

      {/* Member Verification Modal */}
      <Modal
        visible={memberModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMemberModalOpen(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/50 px-[24px]">
          <View
            className="w-full max-w-[340px] rounded-[28px] bg-surface-raised p-[22px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <Text className="font-manrope-extrabold text-[19px] text-ink">
              WRFC Member Access
            </Text>
            <Text className="mt-[8px] font-manrope text-[13px] leading-[19px] text-ink-secondary">
              Club members have access to the £{memberPrice}/hr member rate and 14-day advance booking window.
            </Text>
            <View className="mt-[20px] gap-[10px]">
              <Button
                variant="primary"
                fullWidth
                onPress={() => {
                  setMemberModalOpen(false);
                  router.push("/membership" as any);
                }}
              >
                Link WRFC Membership
              </Button>
              <Button
                variant="secondary"
                fullWidth
                onPress={() => setMemberModalOpen(false)}
              >
                Continue as Visitor
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
