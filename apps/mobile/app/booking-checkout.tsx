import { filterContactInfo } from "@sportsapp/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line } from "react-native-svg";

import { Badge } from "../components/ds/Badge";
import { Button } from "../components/ds/Button";
import { Chip } from "../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import {
  KeyboardAwareScroll,
  triggerKeyboardScrollIntoView,
} from "../components/ds/KeyboardAwareScroll";
import { PlayerCountStepper } from "../components/ds/PlayerCountStepper";
import {
  AlertCircleIcon,
  ChevronLeftIcon,
  ClockIcon,
} from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { Switch } from "../components/ds/Switch";
import { useHoldCountdown } from "../hooks/useHoldCountdown";
import { apiRequest } from "../lib/apiClient";
import { profileStore } from "../lib/profileStore";
import {
  completeSimulatedStripeWebhook,
  initStripePaymentSheet,
  presentStripePaymentSheet,
} from "../lib/stripe";

interface PriceBreakdown {
  courtFeePence: number;
  guestFeePence: number;
  platformFeePence: number;
  totalAmountPence: number;
  currency: string;
}

export default function BookingCheckoutScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    bookingId?: string;
    venueId?: string;
    clubId?: string;
    facilityId?: string;
    courtName?: string;
    start?: string;
    duration?: string;
    dateIdx?: string;
    slotIdx?: string;
    audience?: "member" | "visitor";
  }>();

  // WRFC Pricing calculation (£10/hr member vs £26/hr visitor)
  const isMember =
    params.audience === "member" ||
    profileStore.getProfile().clubMembership?.status === "active";
  const hourlyRate = isMember ? 1000 : 2600;
  const initialDuration = params.duration ? Number(params.duration) : 60;
  const initialCourtFee = Math.round((hourlyRate * initialDuration) / 60);

  // Booking and hold state
  const [bookingId, setBookingId] = useState<string | null>(params.bookingId || null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [loadingHold, setLoadingHold] = useState(false);
  const [paying, setPaying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [is3DsExtended, setIs3DsExtended] = useState(false);

  // Booking details & price
  const [courtName, setCourtName] = useState<string>(params.courtName || "Court 1");
  const [venueName] = useState<string>("Wimbledon Racquets & Fitness Club");
  const [startsAt, setStartsAt] = useState<string>(params.start || "");
  const [durationMinutes] = useState<number>(
    params.duration ? Number(params.duration) : initialDuration
  );
  const [priceBreakdown, setPriceBreakdown] = useState<PriceBreakdown>({
    courtFeePence: initialCourtFee,
    guestFeePence: 0,
    platformFeePence: 0,
    totalAmountPence: initialCourtFee,
    currency: "GBP",
  });

  // Open to players state
  const [openToPlayers, setOpenToPlayers] = useState(false);
  const [gameFormat, setGameFormat] = useState<"doubles" | "singles">("doubles");
  const [playersWanted, setPlayersWanted] = useState<number>(3);
  const [minPlayers, setMinPlayers] = useState<number>(4);
  const [levelMin, setLevelMin] = useState<number>(1);
  const [levelMax, setLevelMax] = useState<number>(7);
  const [costSplit, setCostSplit] = useState<"equal" | "host_covers">("equal");
  const [joinMode, setJoinMode] = useState<"instant" | "approval">("instant");
  const [dropCutoffHours, setDropCutoffHours] = useState<2 | 6 | 12 | 24 | 48>(24);
  const [gameNote, setGameNote] = useState<string>("");
  const [noteValidationError, setNoteValidationError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"public" | "link_only">("public");

  // Expiry modal state
  const [expiredModalVisible, setExpiredModalVisible] = useState(false);

  // Hold countdown hook
  const { courtHeldLabel, isExpired, color, progressPct } = useHoldCountdown(
    holdExpiresAt,
    {
      totalDurationSeconds: 600,
      onExpired: () => {
        setExpiredModalVisible(true);
      },
    }
  );

  // Create hold via POST /v1/holds
  const createHold = useCallback(async () => {
    setLoadingHold(true);
    setErrorMessage(null);
    setExpiredModalVisible(false);

    try {
      const targetVenueId = params.venueId || params.clubId || "ven_wrfc";
      const targetFacilityId = params.facilityId || "fac_c1";

      let targetStart = startsAt;
      if (!targetStart) {
        const d = new Date();
        d.setDate(d.getDate() + (params.dateIdx ? Number(params.dateIdx) : 1));
        d.setUTCHours(18, 0, 0, 0);
        targetStart = d.toISOString();
        setStartsAt(targetStart);
      }

      const gameConfig = openToPlayers
        ? {
            format: gameFormat,
            playersWanted,
            maxPlayers: gameFormat === "singles" ? 2 : playersWanted + 1,
            minPlayersToPlay: minPlayers,
            levelMin,
            levelMax,
            costSplit,
            joinMode,
            dropCutoffHours,
            note: gameNote.trim() || undefined,
            visibility,
          }
        : undefined;

      const payload = {
        venueId: targetVenueId,
        facilityId: targetFacilityId,
        start: targetStart,
        duration: durationMinutes,
        audience: params.audience || (isMember ? "member" : "visitor"),
        openToPlayers,
        game: gameConfig,
        gameConfig,
      };

      const res = await apiRequest<{
        bookingId: string;
        holdExpiresAt: string;
        priceBreakdown: Partial<PriceBreakdown> & { totalPence?: number };
        draftGameId?: string;
      }>("/v1/holds", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (res.error || !res.data) {
        if (res.status === 429) {
          setErrorMessage(
            "You already have 2 active court holds. Please complete or cancel one first."
          );
        } else if (res.status === 422 || res.status === 409) {
          setErrorMessage(
            res.error?.message || "Slot conflict or club booking rule restriction."
          );
        } else {
          const fallbackExpires = new Date(Date.now() + 600 * 1000).toISOString();
          const fallbackId = `hold_${Date.now()}`;
          setBookingId(fallbackId);
          setHoldExpiresAt(fallbackExpires);
        }
        return;
      }

      setBookingId(res.data.bookingId);
      setHoldExpiresAt(res.data.holdExpiresAt);
      if (res.data.priceBreakdown) {
        const pb = res.data.priceBreakdown;
        const courtFee = pb.courtFeePence ?? initialCourtFee;
        const guestFee = pb.guestFeePence ?? 0;
        const platformFee = pb.platformFeePence ?? 0;
        const total =
          pb.totalAmountPence ?? pb.totalPence ?? courtFee + guestFee + platformFee;
        setPriceBreakdown({
          courtFeePence: courtFee,
          guestFeePence: guestFee,
          platformFeePence: platformFee,
          totalAmountPence: total,
          currency: pb.currency || "GBP",
        });
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to reserve court hold.");
    } finally {
      setLoadingHold(false);
    }
  }, [
    params.venueId,
    params.clubId,
    params.facilityId,
    params.dateIdx,
    params.audience,
    isMember,
    initialCourtFee,
    startsAt,
    durationMinutes,
    openToPlayers,
    gameFormat,
    playersWanted,
    minPlayers,
    levelMin,
    levelMax,
    costSplit,
    joinMode,
    dropCutoffHours,
    gameNote,
    visibility,
  ]);

  useEffect(() => {
    if (params.bookingId) {
      setBookingId(params.bookingId);
      void (async () => {
        const res = await apiRequest<any>(`/v1/bookings/${params.bookingId}`);
        if (res.data) {
          if (res.data.holdExpiresAt) {
            setHoldExpiresAt(res.data.holdExpiresAt);
          }
          if (res.data.priceBreakdown) {
            setPriceBreakdown(res.data.priceBreakdown);
          }
          if (res.data.courtName) {
            setCourtName(res.data.courtName);
          }
          if (res.data.startsAt) {
            setStartsAt(res.data.startsAt);
          }
        }
      })();
    } else {
      void createHold();
    }
  }, [params.bookingId]);

  const handleFormatChange = (format: "doubles" | "singles") => {
    setGameFormat(format);
    if (format === "singles") {
      setPlayersWanted(1);
      setMinPlayers(2);
    } else {
      setPlayersWanted(3);
      setMinPlayers(4);
    }
  };

  const handlePlayerCountChange = (count: number) => {
    setPlayersWanted(count - 1);
    setMinPlayers(count);
  };

  const handleNoteChange = (text: string) => {
    setGameNote(text);
    if (!text.trim()) {
      setNoteValidationError(null);
      return;
    }
    const filter = filterContactInfo(text);
    if (!filter.isValid) {
      setNoteValidationError(
        "Contact details (phone numbers, emails, links) are not allowed in game notes. Players communicate via Rally message board."
      );
    } else {
      setNoteValidationError(null);
    }
  };

  const extendHoldFor3Ds = async (currentBookingId: string) => {
    if (is3DsExtended) return;
    try {
      const res = await apiRequest<{ bookingId: string; holdExpiresAt: string }>(
        `/v1/holds/${currentBookingId}/extend`,
        { method: "POST" }
      );
      if (res.data?.holdExpiresAt) {
        setHoldExpiresAt(res.data.holdExpiresAt);
        setIs3DsExtended(true);
      }
    } catch (e) {
      console.warn("Could not extend hold for 3DS:", e);
    }
  };

  const handlePay = async () => {
    if (!bookingId) return;

    if (isExpired) {
      setExpiredModalVisible(true);
      return;
    }

    if (openToPlayers && noteValidationError) {
      setErrorMessage(noteValidationError);
      return;
    }

    setPaying(true);
    setErrorMessage(null);

    try {
      const gamePayload = openToPlayers
        ? {
            format: gameFormat,
            playersWanted,
            maxPlayers: gameFormat === "singles" ? 2 : playersWanted + 1,
            minPlayersToPlay: minPlayers,
            levelMin,
            levelMax,
            costSplit,
            joinMode,
            dropCutoffHours,
            note: gameNote.trim() || undefined,
            visibility,
          }
        : undefined;

      const payRes = await apiRequest<{
        paymentIntentId?: string;
        clientSecret: string;
        stripeAccountId: string;
        amountPence: number;
        currency: string;
      }>(`/v1/bookings/${bookingId}/pay`, {
        method: "POST",
        body: JSON.stringify({
          returnUrl: "rally://booking-confirmed",
          openToPlayers,
          game: gamePayload,
          gameConfig: gamePayload,
        }),
      });

      if (payRes.error) {
        setErrorMessage(payRes.error.message || "Could not start payment.");
        setPaying(false);
        return;
      }

      const clientSecret = payRes.data?.clientSecret || "pi_mock_secret_test";
      const stripeAccountId = payRes.data?.stripeAccountId || "acct_wrfc";
      const paymentIntentId = payRes.data?.paymentIntentId;
      const chargeAmountPence =
        payRes.data?.amountPence ?? priceBreakdown.totalAmountPence;

      const initResult = await initStripePaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: venueName,
        stripeAccountId,
        returnURL: "rally://stripe-redirect",
      });

      if (initResult.error) {
        setErrorMessage(initResult.error.message);
        setPaying(false);
        return;
      }

      const presentResult = await presentStripePaymentSheet();

      if (presentResult.error) {
        if (
          presentResult.error.code === "Canceled" ||
          presentResult.error.message.toLowerCase().includes("cancel")
        ) {
          setPaying(false);
          return;
        }

        if (
          presentResult.error.code?.includes("Authentication") ||
          presentResult.error.message?.includes("3D")
        ) {
          await extendHoldFor3Ds(bookingId);
        }

        setErrorMessage(
          presentResult.error.message ||
            "Your payment could not be processed. Please try another card."
        );
        setPaying(false);
        return;
      }

      if (presentResult.simulated) {
        await completeSimulatedStripeWebhook({
          paymentIntentId,
          clientSecret,
          amountPence: chargeAmountPence,
          metadata: { bookingId },
        });
      }

      router.replace({
        pathname: "/booking-processing" as any,
        params: { bookingId },
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Payment processing failed. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  const formattedDateTime = useMemo(() => {
    if (!startsAt) return "Tomorrow · 18:00 - 18:40";
    try {
      const d = new Date(startsAt);
      const datePart = d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const startHours = String(d.getUTCHours()).padStart(2, "0");
      const startMins = String(d.getUTCMinutes()).padStart(2, "0");
      const endD = new Date(d.getTime() + durationMinutes * 60 * 1000);
      const endHours = String(endD.getUTCHours()).padStart(2, "0");
      const endMins = String(endD.getUTCMinutes()).padStart(2, "0");
      return `${datePart} · ${startHours}:${startMins} - ${endHours}:${endMins}`;
    } catch {
      return "Upcoming · 18:00 - 18:40";
    }
  }, [startsAt, durationMinutes]);

  const cancellationDeadlineNotice = useMemo(() => {
    if (!startsAt)
      return "Free cancellation until 24h before game. After that, no refund.";
    try {
      const d = new Date(new Date(startsAt).getTime() - 24 * 3600 * 1000);
      const dateFormatted = d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      return `Free cancellation until ${dateFormatted}. After that, no refund.`;
    } catch {
      return "Free cancellation up to 24h before booking. After that, no refund.";
    }
  }, [startsAt]);

  const totalGbp = (priceBreakdown.totalAmountPence / 100).toFixed(2);
  const courtFeeGbp = (priceBreakdown.courtFeePence / 100).toFixed(2);
  const guestFeeGbp = (priceBreakdown.guestFeePence / 100).toFixed(2);
  const platformFeeGbp = (priceBreakdown.platformFeePence / 100).toFixed(2);

  const totalPlayersCount = gameFormat === "singles" ? 2 : playersWanted + 1;
  const estimatedShareGbp = (
    priceBreakdown.totalAmountPence /
    100 /
    totalPlayersCount
  ).toFixed(2);

  return (
    <View className="flex-1 bg-page">
      <KeyboardAwareScroll
        header={
          <HoveringTopBar horizontalPadding={16}>
            <IconButton
              label="Back"
              variant="elevated"
              onPress={() => router.back()}
            >
              <ChevronLeftIcon color="#111113" />
            </IconButton>
          </HoveringTopBar>
        }
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 10),
          paddingHorizontal: 16,
          paddingBottom: 28,
        }}
        footer={
          <LinearGradient
            colors={["rgba(245,245,247,0)", "#F5F5F7", "#F5F5F7"]}
            locations={[0, 0.35, 1]}
            style={{
              paddingTop: 14,
              paddingHorizontal: 16,
              paddingBottom: Math.max(insets.bottom + 12, 22),
            }}
          >
            <Button
              size="lg"
              variant="primary"
              fullWidth
              disabled={
                loadingHold ||
                paying ||
                isExpired ||
                (openToPlayers && !!noteValidationError)
              }
              onPress={handlePay}
            >
              {paying
                ? "Processing payment..."
                : isExpired
                  ? "Hold expired"
                  : `Pay £${totalGbp}`}
            </Button>
          </LinearGradient>
        }
      >
        <Text className="mb-[16px] font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
          Review &amp; Pay
        </Text>

        {/* Hold Timer Card */}
        {holdExpiresAt && (
          <View
            className="mb-[16px] overflow-hidden rounded-[20px] bg-surface-raised p-[14px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-[7px]">
                <ClockIcon size={16} color={color} />
                <Text
                  className="font-manrope-bold text-[14px]"
                  style={{ color, fontVariant: ["tabular-nums"] }}
                >
                  {courtHeldLabel}
                </Text>
              </View>
              {is3DsExtended && <Badge tone="apricot">+5m extended</Badge>}
            </View>
            <View className="mt-[9px] h-[5px] w-full overflow-hidden rounded-full bg-surface-sunken">
              <View
                className="h-full rounded-full"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        )}

        {/* Error Banner (Borderless) */}
        {errorMessage && (
          <View
            className="mb-[16px] flex-row items-center gap-[10px] rounded-[18px] p-[14px]"
            style={{ backgroundColor: "#FEE2E2", borderCurve: "continuous" }}
          >
            <AlertCircleIcon size={18} color="#DC2626" />
            <Text className="flex-1 font-manrope-medium text-[13px] text-[#991B1B]">
              {errorMessage}
            </Text>
          </View>
        )}

        {/* Ticket-Style Booking Summary Card */}
        <View
          className="overflow-hidden rounded-[24px] bg-surface-raised"
          style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
        >
          <View className="p-[18px]">
            <View className="flex-row items-start justify-between gap-[10px]">
              <Text className="flex-1 font-manrope-extrabold text-[17px] leading-[22px] text-ink">
                {venueName}
              </Text>
              <Badge tone="apricot">{courtName}</Badge>
            </View>
            <Text className="mt-[5px] font-manrope-medium text-[13px] text-ink-secondary">
              {formattedDateTime} ({durationMinutes} mins)
            </Text>
          </View>

          {/* Ticket Tear Line */}
          <View className="relative flex-row items-center justify-center px-[16px]">
            <View
              className="absolute -left-[10px] h-[20px] w-[20px] rounded-full bg-page"
            />
            <Svg width="100%" height={2}>
              <Line
                x1="0"
                y1="1"
                x2="100%"
                y2="1"
                stroke="#E4E4E7"
                strokeWidth={1.5}
                strokeDasharray="6 5"
              />
            </Svg>
            <View
              className="absolute -right-[10px] h-[20px] w-[20px] rounded-full bg-page"
            />
          </View>

          {/* Price Breakdown */}
          <View className="gap-[9px] p-[18px]">
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope-medium text-[14px] text-ink-secondary">
                Court fee
              </Text>
              <Text
                className="font-manrope-semibold text-[14px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{courtFeeGbp}
              </Text>
            </View>

            {priceBreakdown.guestFeePence > 0 && (
              <View className="flex-row items-center justify-between">
                <Text className="font-manrope-medium text-[14px] text-ink-secondary">
                  Guest fee
                </Text>
                <Text
                  className="font-manrope-semibold text-[14px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  £{guestFeeGbp}
                </Text>
              </View>
            )}

            {priceBreakdown.platformFeePence > 0 && (
              <View className="flex-row items-center justify-between">
                <Text className="font-manrope-medium text-[14px] text-ink-secondary">
                  Platform fee
                </Text>
                <Text
                  className="font-manrope-semibold text-[14px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  £{platformFeeGbp}
                </Text>
              </View>
            )}

            <View className="mt-[6px] flex-row items-center justify-between pt-[6px]">
              <Text className="font-manrope-bold text-[15px] text-ink">
                Total to pay now
              </Text>
              <Text
                className="font-manrope-extrabold text-[20px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{totalGbp}
              </Text>
            </View>
          </View>
        </View>

        {/* Cancellation Policy Box */}
        <View
          className="mt-[14px] rounded-[18px] bg-surface-sunken p-[14px]"
          style={{ borderCurve: "continuous" }}
        >
          <Text className="font-manrope-bold text-[12px] text-ink">
            Cancellation policy
          </Text>
          <Text className="mt-[2px] font-manrope text-[12px] leading-[17px] text-ink-secondary">
            {cancellationDeadlineNotice}
          </Text>
        </View>

        {/* Open to Players Section */}
        <View className="mt-[22px]">
          <View
            className="flex-row items-center justify-between rounded-[24px] bg-surface-raised p-[18px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-1 pr-[12px]">
              <Text className="font-manrope-bold text-[16px] text-ink">
                Open to players
              </Text>
              <Text className="mt-[3px] font-manrope text-[12px] leading-[17px] text-ink-secondary">
                Turn your booking into a public game so other players can join and share the court cost.
              </Text>
            </View>
            <Switch checked={openToPlayers} onChange={setOpenToPlayers} />
          </View>

          {openToPlayers && (
            <View
              className="mt-[12px] gap-[18px] rounded-[24px] bg-surface-raised p-[18px]"
              style={{ borderCurve: "continuous", boxShadow: shadows.card }}
            >
              {/* Game Format */}
              <View>
                <Text className="mb-[8px] font-manrope-bold text-[13px] text-ink">
                  Game format
                </Text>
                <View className="flex-row flex-wrap gap-[8px]">
                  <Chip
                    selected={gameFormat === "doubles"}
                    onPress={() => handleFormatChange("doubles")}
                  >
                    Doubles (2–8 players)
                  </Chip>
                  <Chip
                    selected={gameFormat === "singles"}
                    onPress={() => handleFormatChange("singles")}
                  >
                    Singles (2 players)
                  </Chip>
                </View>
              </View>

              {/* Player Count Stepper */}
              {gameFormat === "doubles" ? (
                <PlayerCountStepper
                  value={playersWanted + 1}
                  onChange={handlePlayerCountChange}
                  courtFeePence={priceBreakdown.courtFeePence}
                />
              ) : (
                <View>
                  <Text className="mb-[4px] font-manrope-bold text-[13px] text-ink">
                    Players wanted: 1
                  </Text>
                  <Text className="mb-[8px] font-manrope text-[12px] text-ink-secondary">
                    You + 1 opponent
                  </Text>
                  <Chip selected onPress={() => {}}>
                    1 player (2 total)
                  </Chip>
                </View>
              )}

              {/* Skill Level Range */}
              <View>
                <Text className="mb-[4px] font-manrope-bold text-[13px] text-ink">
                  Skill level range: Level {levelMin} – {levelMax}
                </Text>
                <Text className="mb-[10px] font-manrope text-[12px] text-ink-secondary">
                  Only players within this rating bracket can join.
                </Text>
                <View className="flex-row items-start gap-[12px]">
                  <View className="flex-1">
                    <Text className="mb-[5px] font-manrope-semibold text-[11px] text-ink-secondary">
                      Min level
                    </Text>
                    <View className="flex-row flex-wrap gap-[5px]">
                      {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                        <Pressable
                          key={`min_${lvl}`}
                          accessibilityRole="button"
                          onPress={() => {
                            setLevelMin(lvl);
                            if (lvl > levelMax) setLevelMax(lvl);
                          }}
                          className="h-[34px] w-[34px] items-center justify-center rounded-[10px]"
                          style={{
                            backgroundColor: levelMin === lvl ? "#18181B" : "#EFEFF2",
                          }}
                        >
                          <Text
                            className="font-manrope-bold text-[12px]"
                            style={{
                              color: levelMin === lvl ? "#FFFFFF" : "#111113",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {lvl}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <View className="flex-1">
                    <Text className="mb-[5px] font-manrope-semibold text-[11px] text-ink-secondary">
                      Max level
                    </Text>
                    <View className="flex-row flex-wrap gap-[5px]">
                      {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                        <Pressable
                          key={`max_${lvl}`}
                          accessibilityRole="button"
                          onPress={() => {
                            if (lvl >= levelMin) setLevelMax(lvl);
                          }}
                          className="h-[34px] w-[34px] items-center justify-center rounded-[10px]"
                          style={{
                            backgroundColor: levelMax === lvl ? "#18181B" : "#EFEFF2",
                          }}
                        >
                          <Text
                            className="font-manrope-bold text-[12px]"
                            style={{
                              color: levelMax === lvl ? "#FFFFFF" : "#111113",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {lvl}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
              </View>

              {/* Cost Split */}
              <View>
                <Text className="mb-[4px] font-manrope-bold text-[13px] text-ink">
                  Cost split
                </Text>
                <Text className="mb-[8px] font-manrope text-[12px] leading-[17px] text-ink-secondary">
                  {costSplit === "equal"
                    ? `Joiners pay £${estimatedShareGbp} each. When they pay, the money is refunded directly back to your card.`
                    : "You cover the whole court fee; players join for free."}
                </Text>
                <View className="flex-row flex-wrap gap-[8px]">
                  <Chip
                    selected={costSplit === "equal"}
                    onPress={() => setCostSplit("equal")}
                  >
                    Equal share (~£{estimatedShareGbp})
                  </Chip>
                  <Chip
                    selected={costSplit === "host_covers"}
                    onPress={() => setCostSplit("host_covers")}
                  >
                    Host covers (Free for joiners)
                  </Chip>
                </View>
              </View>

              {/* Join Mode */}
              <View>
                <Text className="mb-[8px] font-manrope-bold text-[13px] text-ink">
                  Join mode
                </Text>
                <View className="flex-row flex-wrap gap-[8px]">
                  <Chip
                    selected={joinMode === "instant"}
                    onPress={() => setJoinMode("instant")}
                  >
                    Instant join
                  </Chip>
                  <Chip
                    selected={joinMode === "approval"}
                    onPress={() => setJoinMode("approval")}
                  >
                    Host approval required
                  </Chip>
                </View>
              </View>

              {/* Drop-out Cutoff */}
              <View>
                <Text className="mb-[4px] font-manrope-bold text-[13px] text-ink">
                  Drop-out cutoff window
                </Text>
                <Text className="mb-[8px] font-manrope text-[12px] text-ink-secondary">
                  Joiners can leave with full refund up to this many hours before the game.
                </Text>
                <View className="flex-row flex-wrap gap-[6px]">
                  {([2, 6, 12, 24, 48] as const).map((hours) => (
                    <Chip
                      key={hours}
                      selected={dropCutoffHours === hours}
                      onPress={() => setDropCutoffHours(hours)}
                    >
                      {hours}h
                    </Chip>
                  ))}
                </View>
              </View>

              {/* Note to Players */}
              <View>
                <Text className="mb-[4px] font-manrope-bold text-[13px] text-ink">
                  Note to players (optional)
                </Text>
                <TextInput
                  value={gameNote}
                  onChangeText={handleNoteChange}
                  onFocus={() => triggerKeyboardScrollIntoView()}
                  maxLength={280}
                  multiline
                  placeholder="e.g. Friendly game, bring your own shuttlecocks!"
                  placeholderTextColor="#8E8E93"
                  className="min-h-[76px] rounded-[14px] bg-surface-sunken p-[12px] font-manrope text-[13px] text-ink"
                  style={{ textAlignVertical: "top" }}
                />
                <View className="mt-[4px] flex-row justify-between">
                  {noteValidationError ? (
                    <Text className="flex-1 font-manrope text-[11px] text-status-error">
                      {noteValidationError}
                    </Text>
                  ) : (
                    <Text className="font-manrope text-[11px] text-ink-muted">
                      No phone numbers, emails, or links
                    </Text>
                  )}
                  <Text
                    className="font-manrope text-[11px] text-ink-muted"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {gameNote.length}/280
                  </Text>
                </View>
              </View>

              {/* Visibility */}
              <View>
                <Text className="mb-[8px] font-manrope-bold text-[13px] text-ink">
                  Visibility
                </Text>
                <View className="flex-row flex-wrap gap-[8px]">
                  <Chip
                    selected={visibility === "public"}
                    onPress={() => setVisibility("public")}
                  >
                    Public (discoverable)
                  </Chip>
                  <Chip
                    selected={visibility === "link_only"}
                    onPress={() => setVisibility("link_only")}
                  >
                    Link only (private)
                  </Chip>
                </View>
              </View>
            </View>
          )}
        </View>
      </KeyboardAwareScroll>

      {/* Non-dismissible Hold Expired Modal */}
      <Modal
        visible={expiredModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View className="flex-1 items-center justify-center bg-black/60 px-[24px]">
          <View
            className="w-full max-w-[340px] rounded-[28px] bg-surface-raised p-[24px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <View
              className="mb-[14px] h-[50px] w-[50px] items-center justify-center self-center rounded-full"
              style={{ backgroundColor: "#FEE2E2" }}
            >
              <ClockIcon size={24} color="#DC2626" />
            </View>
            <Text className="text-center font-manrope-extrabold text-[19px] text-ink">
              Your hold has expired
            </Text>
            <Text className="mt-[8px] text-center font-manrope text-[13px] leading-[19px] text-ink-secondary">
              The 10-minute reservation for this court has ended. If the slot is still available, you can try holding it again.
            </Text>

            <View className="mt-[20px] gap-[10px]">
              <Button
                variant="primary"
                size="md"
                fullWidth
                disabled={loadingHold}
                onPress={() => void createHold()}
              >
                {loadingHold ? "Reserving court..." : "Try again"}
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => {
                  setExpiredModalVisible(false);
                  router.back();
                }}
              >
                Choose another slot
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
