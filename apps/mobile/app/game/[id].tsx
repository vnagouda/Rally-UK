import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { BrandAvatar, ReliabilityBadgeImage, SkillBadgeImage } from "../../components/ds/BrandWidgets";
import { Button } from "../../components/ds/Button";
import { CourtBanner } from "../../components/ds/CourtBanner";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../../components/ds/KeyboardAwareScroll";
import { PressableScale } from "../../components/ds/PressableScale";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import { court } from "../../assets";
import { JoinedGameAnimation } from "../../src/animations";
import {
  AlertCircleIcon,
  ClockIcon,
  MapPinIcon,
  PlusIcon,
} from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { profileStore, useProfile } from "../../lib/profileStore";
import {
  completeSimulatedStripeWebhook,
  initStripePaymentSheet,
  presentStripePaymentSheet,
} from "../../lib/stripe";

interface GameParticipant {
  id: string;
  userId: string;
  displayName: string;
  role: "host" | "player";
  status:
    | "confirmed"
    | "pending_payment"
    | "requested"
    | "approved_pending_payment"
    | "declined"
    | "expired"
    | "left"
    | "removed_by_host";
  sharePence: number;
  guestFeePence: number;
  totalPaidPence: number;
  approvalExpiresAt?: string;
  note?: string;
}

interface WaitlistEntry {
  id: string;
  userId: string;
  position: number;
  status: "waiting" | "offered" | "expired" | "joined" | "left";
  offerExpiresAt?: string;
}

interface FullGameDetail {
  id: string;
  shortCode: string;
  bookingId: string;
  clubId: string;
  venueId: string;
  facilityId: string;
  venueName: string;
  facilityName: string;
  hostUserId: string;
  hostDisplayName: string;
  hostReliabilityPct: number;
  format: "singles" | "doubles";
  status: "open" | "full" | "closed" | "in_progress" | "completed" | "cancelled";
  joinMode: "instant" | "approval";
  costSplit: "equal" | "host_covers";
  visibility: "public" | "link_only";
  minPlayersToPlay: number;
  maxPlayers: number;
  playersWanted: number;
  levelMin: number;
  levelMax: number;
  dropCutoffHours: number;
  cutoffAt: string;
  startsAt: string;
  endsAt: string;
  courtFeePence: number;
  sharePence: number;
  guestFeePence: number;
  note?: string;
  participants: GameParticipant[];
  waitlist: WaitlistEntry[];
}

const FALLBACK_GAME_MAP: Record<string, FullGameDetail> = {
  "1": {
    id: "1",
    shortCode: "g_wrfc01",
    bookingId: "bk_demo_1",
    clubId: "club_wrfc",
    venueId: "ven_wrfc",
    facilityId: "fac_wrfc_court_1",
    venueName: "Wimbledon Racquets & Fitness Club",
    facilityName: "Court 1 (Championship)",
    hostUserId: "usr_player_1",
    hostDisplayName: "David S.",
    hostReliabilityPct: 95,
    format: "doubles",
    status: "open",
    joinMode: "instant",
    costSplit: "equal",
    visibility: "public",
    minPlayersToPlay: 4,
    maxPlayers: 4,
    playersWanted: 3,
    levelMin: 3,
    levelMax: 5,
    dropCutoffHours: 24,
    cutoffAt: "2026-11-20T18:00:00.000Z",
    startsAt: "2026-11-21T18:00:00.000Z",
    endsAt: "2026-11-21T19:00:00.000Z",
    courtFeePence: 2600,
    sharePence: 650,
    guestFeePence: 0,
    note: "Competitive social doubles, feather shuttles provided.",
    participants: [
      {
        id: "gp_1",
        userId: "usr_player_1",
        displayName: "David S.",
        role: "host",
        status: "confirmed",
        sharePence: 0,
        guestFeePence: 0,
        totalPaidPence: 2600,
      },
      {
        id: "gp_2",
        userId: "usr_player_4",
        displayName: "Emma W.",
        role: "player",
        status: "confirmed",
        sharePence: 650,
        guestFeePence: 0,
        totalPaidPence: 650,
      },
    ],
    waitlist: [],
  },
};

export default function GameDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const gameId = String(id || "gm_wrfc_open_1");
  const insets = useSafeAreaInsets();
  const myProfile = useProfile();
  const currentUserId = myProfile.userId;

  const [game, setGame] = useState<FullGameDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [viewerStatus, setViewerStatus] = useState<
    | "none"
    | "host"
    | "requested"
    | "approved_pending_payment"
    | "confirmed"
    | "waitlisted"
  >("none");
  const [viewerParticipantId, setViewerParticipantId] = useState<string | null>(null);
  const [requestNote, setRequestNote] = useState("");
  const [leaveModalVisible, setLeaveModalVisible] = useState(false);

  const syncViewerState = useCallback(
    (g: FullGameDetail) => {
      const uid = profileStore.getProfile().userId;
      if (g.hostUserId === uid) {
        setViewerStatus("host");
        const hostPart = g.participants.find((p) => p.userId === uid);
        setViewerParticipantId(hostPart?.id ?? null);
        return;
      }
      const myPart = g.participants.find(
        (p) =>
          p.userId === uid &&
          p.status !== "left" &&
          p.status !== "declined" &&
          p.status !== "expired" &&
          p.status !== "removed_by_host"
      );
      if (myPart) {
        setViewerParticipantId(myPart.id);
        if (myPart.status === "confirmed") {
          setViewerStatus("confirmed");
        } else if (myPart.status === "approved_pending_payment") {
          setViewerStatus("approved_pending_payment");
        } else if (myPart.status === "requested") {
          setViewerStatus("requested");
        } else {
          setViewerStatus("none");
        }
        return;
      }
      const myWl = g.waitlist?.find(
        (w) => w.userId === uid && (w.status === "waiting" || w.status === "offered")
      );
      if (myWl) {
        setViewerStatus("waitlisted");
        setViewerParticipantId(null);
        return;
      }
      setViewerStatus("none");
      setViewerParticipantId(null);
    },
    []
  );

  const loadGame = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<FullGameDetail>(`/v1/games/${gameId}`);
      if (res.data && res.data.id) {
        setGame(res.data);
        syncViewerState(res.data);
      } else {
        const fb = FALLBACK_GAME_MAP[gameId] ?? FALLBACK_GAME_MAP["1"]!;
        setGame(fb);
        syncViewerState(fb);
      }
    } catch {
      const fb = FALLBACK_GAME_MAP[gameId] ?? FALLBACK_GAME_MAP["1"]!;
      setGame(fb);
      syncViewerState(fb);
    } finally {
      setLoading(false);
    }
  }, [gameId, syncViewerState]);

  useFocusEffect(
    useCallback(() => {
      void loadGame();
    }, [loadGame])
  );

  const currentGame = game ?? FALLBACK_GAME_MAP["1"]!;
  const confirmedPlayers = useMemo(
    () => currentGame.participants.filter((p) => p.status === "confirmed"),
    [currentGame]
  );
  const pendingRequests = useMemo(
    () => currentGame.participants.filter((p) => p.status === "requested"),
    [currentGame]
  );
  const spotsLeft = Math.max(0, currentGame.maxPlayers - confirmedPlayers.length);
  const totalJoinPricePence = currentGame.sharePence + (currentGame.guestFeePence || 0);
  const isBeforeCutoff = useMemo(() => {
    return new Date(currentGame.cutoffAt).getTime() > Date.now();
  }, [currentGame.cutoffAt]);

  const formattedWhen = useMemo(() => {
    try {
      const s = new Date(currentGame.startsAt);
      const e = new Date(currentGame.endsAt);
      const dStr = s.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const sTime = `${String(s.getUTCHours()).padStart(2, "0")}:${String(
        s.getUTCMinutes()
      ).padStart(2, "0")}`;
      const eTime = `${String(e.getUTCHours()).padStart(2, "0")}:${String(
        e.getUTCMinutes()
      ).padStart(2, "0")}`;
      return `${dStr} · ${sTime}–${eTime}`;
    } catch {
      return "Sat 21 Nov · 18:00–19:00";
    }
  }, [currentGame.startsAt, currentGame.endsAt]);

  // P16: Instant Join + Stripe PaymentSheet
  const handleInstantJoin = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        participantId: string;
        paymentIntentId?: string;
        clientSecret?: string;
        stripeAccountId?: string;
        amountPence: number;
        status: string;
      }>(`/v1/games/${currentGame.id}/join`, { method: "POST" });

      if (res.error) {
        setFeedback({ type: "error", text: res.error.message || "Unable to join game." });
        return;
      }

      if (res.data?.clientSecret) {
        const initRes = await initStripePaymentSheet({
          paymentIntentClientSecret: res.data.clientSecret,
          merchantDisplayName: currentGame.venueName,
          stripeAccountId: res.data.stripeAccountId || "acct_wrfc",
        });
        if (initRes.error) {
          setFeedback({ type: "error", text: initRes.error.message });
          return;
        }
        const presentRes = await presentStripePaymentSheet();
        if (presentRes.error) {
          setFeedback({ type: "error", text: presentRes.error.message });
          return;
        }
        if (presentRes.simulated) {
          await completeSimulatedStripeWebhook({
            paymentIntentId: res.data.paymentIntentId,
            clientSecret: res.data.clientSecret,
            amountPence: res.data.amountPence ?? totalJoinPricePence,
            metadata: { participantId: res.data.participantId, gameId: currentGame.id },
          });
        }
      }

      await loadGame();
      setFeedback({
        type: "success",
        text: "Your payment succeeded and your spot in the game is confirmed!",
      });
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Unable to join game." });
    } finally {
      setSubmitting(false);
    }
  };

  // S3.2: Request to Join (Approval mode)
  const handleRequestToJoin = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ id: string; status: string }>(
        `/v1/games/${currentGame.id}/requests`,
        {
          method: "POST",
          body: JSON.stringify({ note: requestNote.trim() || undefined }),
        }
      );
      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      await loadGame();
      setFeedback({
        type: "success",
        text: "Join request sent! Once the host approves, you will have 2 hours to complete payment.",
      });
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Unable to send join request." });
    } finally {
      setSubmitting(false);
    }
  };

  // P16: Pay Approved Spot
  const handlePayApprovedSpot = async () => {
    if (!viewerParticipantId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        participantId: string;
        paymentIntentId?: string;
        clientSecret?: string;
        stripeAccountId?: string;
        amountPence: number;
      }>(`/v1/games/${currentGame.id}/participants/${viewerParticipantId}/pay`, {
        method: "POST",
      });

      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }

      if (res.data?.clientSecret) {
        const initRes = await initStripePaymentSheet({
          paymentIntentClientSecret: res.data.clientSecret,
          merchantDisplayName: currentGame.venueName,
          stripeAccountId: res.data.stripeAccountId || "acct_wrfc",
        });
        if (initRes.error) {
          setFeedback({ type: "error", text: initRes.error.message });
          return;
        }
        const presentRes = await presentStripePaymentSheet();
        if (presentRes.error) {
          setFeedback({ type: "error", text: presentRes.error.message });
          return;
        }
        if (presentRes.simulated) {
          await completeSimulatedStripeWebhook({
            paymentIntentId: res.data.paymentIntentId,
            clientSecret: res.data.clientSecret,
            amountPence: res.data.amountPence ?? totalJoinPricePence,
            metadata: { participantId: res.data.participantId, gameId: currentGame.id },
          });
        }
      }
      await loadGame();
      setFeedback({ type: "success", text: "Payment complete! You are confirmed in this game." });
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not complete payment." });
    } finally {
      setSubmitting(false);
    }
  };

  // S3.2: Join / Leave Waitlist
  const handleToggleWaitlist = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      if (viewerStatus === "waitlisted") {
        const res = await apiRequest(`/v1/games/${currentGame.id}/waitlist`, {
          method: "DELETE",
        });
        if (res.error) {
          setFeedback({ type: "error", text: res.error.message });
          return;
        }
        await loadGame();
        setFeedback({ type: "success", text: "Removed from waitlist." });
      } else {
        const res = await apiRequest(`/v1/games/${currentGame.id}/waitlist`, {
          method: "POST",
        });
        if (res.error) {
          setFeedback({ type: "error", text: res.error.message });
          return;
        }
        await loadGame();
        setFeedback({
          type: "success",
          text: "Added to waitlist! We'll notify you immediately if a spot opens up.",
        });
      }
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not update waitlist." });
    } finally {
      setSubmitting(false);
    }
  };

  // P21: Leave Game Confirmation
  const handleConfirmLeaveGame = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest(`/v1/games/${currentGame.id}/leave`, {
        method: "POST",
      });
      if (res.error) {
        setLeaveModalVisible(false);
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      setLeaveModalVisible(false);
      await loadGame();
      setFeedback({
        type: "success",
        text: isBeforeCutoff
          ? `Spot released! £${(totalJoinPricePence / 100).toFixed(2)} has been refunded in full.`
          : "You have left the game after the drop-out cutoff.",
      });
    } catch (e: any) {
      setLeaveModalVisible(false);
      setFeedback({ type: "error", text: e.message || "Could not leave game." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareGame = async () => {
    try {
      await Share.share({
        message: `Join our ${currentGame.format} badminton game at ${currentGame.venueName} (${formattedWhen}): https://rally.uk/g/${currentGame.shortCode}`,
      });
    } catch {
      // Ignore share cancellation
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color="#18181B" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-page">
      <KeyboardAwareScroll
        header={
          <HoveringTopBar horizontalPadding={20}>
            <TopBarAvatar
              showBack
              rightExtra={
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Share invite"
                  onPress={() => void handleShareGame()}
                  scaleTo={0.96}
                  hitSlop={6}
                >
                  <View
                    className="rounded-pill bg-surface px-[14px] py-[8px]"
                    style={{ boxShadow: shadows.pill }}
                  >
                    <Text className="font-manrope-bold text-[12px] text-ink">
                      Share invite
                    </Text>
                  </View>
                </PressableScale>
              }
            />
          </HoveringTopBar>
        }
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 48,
        }}
      >
        {/* Title & Venue Header */}
        <View className="flex-row items-start justify-between gap-[10px]">
          <View className="flex-1">
            <Text className="font-manrope-extrabold text-[24px] leading-[30px] tracking-[-0.4px] text-ink">
              {currentGame.format === "singles" ? "Singles" : "Doubles"} at{" "}
              {currentGame.venueName}
            </Text>
            <View className="mt-[6px] flex-row items-center gap-[6px]">
              <MapPinIcon size={14} color="#EA580C" />
              <Text
                className="flex-1 font-manrope-medium text-[13px] text-ink-secondary"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {currentGame.facilityName} · {formattedWhen}
              </Text>
            </View>
          </View>
        </View>

        {/* Badges Row */}
        <View className="mt-[14px] flex-row flex-wrap items-center gap-[8px]">
          <SkillBadgeImage level={currentGame.levelMin} size={26} />
          <Badge tone="obsidian">
            Level {currentGame.levelMin}–{currentGame.levelMax}
          </Badge>
          <Badge tone={currentGame.joinMode === "instant" ? "apricot" : "neutral"}>
            {currentGame.joinMode === "instant" ? "Instant join" : "Host approval"}
          </Badge>
          <Badge tone="neutral">
            {currentGame.visibility === "link_only" ? "Link-only" : "Public"}
          </Badge>
          <Badge tone="neutral">
            Up to {currentGame.maxPlayers} players
          </Badge>
        </View>

        {/* Host Note */}
        {currentGame.note ? (
          <View
            className="mt-[16px] rounded-[20px] bg-surface p-[16px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <Text className="font-manrope-semibold text-[12px] text-ink-secondary">
              Host note
            </Text>
            <Text className="mt-[4px] font-manrope text-[14px] leading-[20px] text-ink">
              {currentGame.note}
            </Text>
          </View>
        ) : null}

        {/* Players Slot Grid */}
        <View className="mt-[22px] flex-row items-center justify-between">
          <Text className="font-manrope-bold text-[17px] text-ink">
            Players ({confirmedPlayers.length}/{currentGame.maxPlayers})
          </Text>
          <Text
            className={`font-manrope-bold text-[13px] ${
              spotsLeft === 0 ? "text-ink-muted" : "text-apricot"
            }`}
          >
            {spotsLeft === 0
              ? "Game full"
              : `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} open`}
          </Text>
        </View>

        <View
          className="mt-[12px] items-center rounded-[22px] bg-surface p-[16px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <Image
            source={court}
            style={{ width: "100%", height: 108 }}
            resizeMode="contain"
          />
          <View className="mt-[12px] flex-row flex-wrap justify-center gap-[10px]">
            {Array.from({ length: currentGame.maxPlayers }).map((_, idx) => {
              const p = confirmedPlayers[idx];
              if (p) {
                return (
                  <PressableScale
                    key={p.id}
                    scaleTo={0.96}
                    onPress={() =>
                      router.push({
                        pathname: "/player/[id]" as any,
                        params: { id: p.userId },
                      })
                    }
                  >
                    <View className="w-[76px] items-center rounded-[16px] bg-surface-subtle p-[10px]">
                      <BrandAvatar userId={p.userId} size={44} />
                      <Text
                        numberOfLines={1}
                        className="mt-[6px] font-manrope-bold text-[12px] text-ink"
                      >
                        {p.displayName}
                      </Text>
                      <Text className="font-manrope-medium text-[10px] text-ink-secondary">
                        {p.role === "host" ? "Host" : "Confirmed"}
                      </Text>
                    </View>
                  </PressableScale>
                );
              }
              return (
                <View
                  key={`empty-${idx}`}
                  className="w-[76px] items-center justify-center rounded-[16px] bg-surface-sunken p-[10px]"
                >
                  <View className="h-[44px] w-[44px] items-center justify-center rounded-pill bg-apricot-subtle">
                    <PlusIcon color="#EA580C" size={16} />
                  </View>
                  <Text className="mt-[6px] font-manrope-semibold text-[11px] text-ink-secondary">
                    Open spot
                  </Text>
                  <Text
                    className="font-manrope-bold text-[10px] text-ink"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    £{(totalJoinPricePence / 100).toFixed(2)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Host Reliability Card */}
        <PressableScale
          scaleTo={0.98}
          onPress={() =>
            router.push({
              pathname: "/player/[id]" as any,
              params: { id: currentGame.hostUserId },
            })
          }
        >
          <View
            className="mt-[18px] flex-row items-center justify-between rounded-[20px] bg-surface p-[16px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row items-center gap-[12px] flex-1">
              <BrandAvatar userId={currentGame.hostUserId} size={42} />
              <View className="flex-1">
                <Text className="font-manrope-bold text-[14px] text-ink">
                  Hosted by {currentGame.hostDisplayName}
                </Text>
                <Text
                  className="mt-[2px] font-manrope text-[12px] text-ink-secondary"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  Court booked &amp; verified · {currentGame.hostReliabilityPct}% reliability
                </Text>
              </View>
            </View>
            <ReliabilityBadgeImage pct={currentGame.hostReliabilityPct} size={26} />
          </View>
        </PressableScale>

        {/* Share Price & Drop-out Cutoff Breakdown */}
        <View
          className="mt-[16px] rounded-[22px] bg-surface p-[18px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <Text className="font-manrope-bold text-[16px] text-ink">
            Cost split &amp; cancellation policy
          </Text>
          <View className="mt-[12px] gap-[8px]">
            <View className="flex-row justify-between">
              <Text className="font-manrope text-[13px] text-ink-secondary">
                Court share ({currentGame.costSplit === "host_covers" ? "Host covers" : `1/${currentGame.maxPlayers} equal split`})
              </Text>
              <Text
                className="font-manrope-semibold text-[13px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{(currentGame.sharePence / 100).toFixed(2)}
              </Text>
            </View>
            {currentGame.guestFeePence > 0 && (
              <View className="flex-row justify-between">
                <Text className="font-manrope text-[13px] text-ink-secondary">
                  Club non-member guest fee
                </Text>
                <Text
                  className="font-manrope-semibold text-[13px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  £{(currentGame.guestFeePence / 100).toFixed(2)}
                </Text>
              </View>
            )}
            <View className="mt-[4px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[10px]">
              <Text className="font-manrope-bold text-[14px] text-ink">
                Total to join
              </Text>
              <Text
                className="font-manrope-extrabold text-[16px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{(totalJoinPricePence / 100).toFixed(2)}
              </Text>
            </View>
          </View>

          <View className="mt-[12px] flex-row items-start gap-[8px] rounded-[14px] bg-surface-subtle p-[12px]">
            <ClockIcon size={15} color="#EA580C" />
            <Text className="flex-1 font-manrope text-[12px] leading-[17px] text-ink-secondary">
              Drop-out cutoff: {currentGame.dropCutoffHours}h before start. Leave before cutoff for a 100% refund; leaving after cutoff is non-refundable and counts as a late drop.
            </Text>
          </View>
        </View>

        {/* Venue Location Banner */}
        <Text className="mb-[10px] mt-[22px] font-manrope-bold text-[17px] text-ink">
          Venue location
        </Text>
        <View
          className="overflow-hidden rounded-[22px] bg-surface"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <CourtBanner
            variant="court"
            fadeToColor="#FFFFFF"
            height={140}
            venueName={currentGame.venueName}
          />
          <View className="px-[18px] pb-[16px] pt-[2px]">
            <Text className="font-manrope-bold text-[15px] text-ink">
              {currentGame.venueName}
            </Text>
            <View className="mt-[4px] flex-row items-center gap-[6px]">
              <MapPinIcon size={14} color="#EA580C" />
              <Text className="font-manrope text-[13px] text-ink-secondary">
                Cranbrook Rd, Wimbledon SW19 4HD
              </Text>
            </View>
          </View>
        </View>

        {/* Request Note Input when joinMode === 'approval' and not yet requested */}
        {currentGame.joinMode === "approval" &&
          spotsLeft > 0 &&
          viewerStatus === "none" && (
            <View className="mt-[18px]">
              <Text className="mb-[8px] font-manrope-bold text-[13px] text-ink">
                Optional note to host (no phone/email allowed)
              </Text>
              <TextInput
                value={requestNote}
                onChangeText={setRequestNote}
                onFocus={() => triggerKeyboardScrollIntoView()}
                placeholder="e.g. County doubles player, happy to play left or right side"
                placeholderTextColor="#8E8E93"
                className="rounded-[16px] bg-surface-sunken px-[14px] py-[12px] font-manrope text-[14px] text-ink"
              />
            </View>
          )}

        {/* Primary CTA Section (P15 / P16 / P21) */}
        <View className="mt-[24px] gap-[12px]">
          {feedback && (
            <View
              className={`rounded-[16px] p-[14px] ${
                feedback.type === "error" ? "bg-[#FEE2E2]" : "bg-emerald-subtle"
              }`}
            >
              <Text
                className={`font-manrope-semibold text-[13px] ${
                  feedback.type === "error" ? "text-[#991B1B]" : "text-[#15803D]"
                }`}
                selectable
              >
                {feedback.text}
              </Text>
            </View>
          )}

          {viewerStatus === "host" ? (
            <>
              <View className="items-center rounded-[18px] bg-apricot-subtle p-[14px]">
                <Text className="font-manrope-bold text-[14px] text-apricot">
                  You are hosting this game
                </Text>
                <Text className="mt-[3px] text-center font-manrope text-[12px] text-ink">
                  Manage your booking, court entry PIN, or close open spots anytime.
                </Text>
              </View>
              <Button
                size="lg"
                variant="primary"
                fullWidth
                onPress={() =>
                  router.push({
                    pathname: "/booking/[id]" as any,
                    params: { id: currentGame.bookingId },
                  })
                }
              >
                Manage court booking
              </Button>
            </>
          ) : viewerStatus === "confirmed" ? (
            <>
              <View className="items-center rounded-[20px] bg-emerald-subtle p-[14px]">
                <JoinedGameAnimation size={120} />
                <Text className="mt-[6px] font-manrope-bold text-[13px] text-[#15803D]">
                  You have a confirmed spot in this game.
                </Text>
              </View>
              <Button
                size="lg"
                variant="secondary"
                fullWidth
                onPress={() => setLeaveModalVisible(true)}
              >
                Leave game
              </Button>
            </>
          ) : viewerStatus === "approved_pending_payment" ? (
            <Button
              size="lg"
              variant="primary"
              fullWidth
              disabled={submitting}
              onPress={() => void handlePayApprovedSpot()}
            >
              {submitting
                ? "Processing..."
                : `Approved! Pay £${(totalJoinPricePence / 100).toFixed(2)}`}
            </Button>
          ) : viewerStatus === "requested" ? (
            <Button size="lg" variant="secondary" fullWidth disabled>
              Request pending host approval
            </Button>
          ) : spotsLeft === 0 || currentGame.status === "full" ? (
            <Button
              size="lg"
              variant={viewerStatus === "waitlisted" ? "secondary" : "primary"}
              fullWidth
              disabled={submitting}
              onPress={() => void handleToggleWaitlist()}
            >
              {viewerStatus === "waitlisted"
                ? "Leave waitlist"
                : "Game full · Join waitlist"}
            </Button>
          ) : currentGame.joinMode === "approval" ? (
            <Button
              size="lg"
              variant="primary"
              fullWidth
              disabled={submitting}
              onPress={() => void handleRequestToJoin()}
            >
              {submitting ? "Sending request..." : "Request to join"}
            </Button>
          ) : (
            <Button
              size="lg"
              variant="primary"
              fullWidth
              disabled={submitting}
              onPress={() => void handleInstantJoin()}
            >
              {submitting
                ? "Opening payment sheet..."
                : totalJoinPricePence === 0
                  ? "Instant join (Free)"
                  : `Instant join · Pay £${(totalJoinPricePence / 100).toFixed(2)}`}
            </Button>
          )}

          {(viewerStatus === "host" ||
            viewerStatus === "confirmed" ||
            currentGame.status === "completed") && (
            <Button
              size="md"
              variant="secondary"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: "/game/[id]/chat" as any,
                  params: { id: currentGame.id },
                })
              }
            >
              Open game message board
            </Button>
          )}

          {currentGame.status === "completed" && (
            <Button
              size="lg"
              variant="primary"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: "/game/[id]/rate" as any,
                  params: { id: currentGame.id },
                })
              }
            >
              Rate co-players &amp; attendance
            </Button>
          )}

          {pendingRequests.length > 0 && (
            <Text className="text-center font-manrope text-[12px] text-ink-secondary">
              {pendingRequests.length} join{" "}
              {pendingRequests.length === 1 ? "request" : "requests"} awaiting host review
            </Text>
          )}
        </View>
      </KeyboardAwareScroll>

      {/* P21: Leave Game Confirmation Modal */}
      <Modal
        visible={leaveModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setLeaveModalVisible(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/50 px-[24px]">
          <View
            className="w-full rounded-[26px] bg-surface p-[22px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <View className="flex-row items-center gap-[8px]">
              <AlertCircleIcon
                size={22}
                color={isBeforeCutoff ? "#16A34A" : "#DC2626"}
              />
              <Text className="font-manrope-bold text-[18px] text-ink">
                Leave this game?
              </Text>
            </View>

            {isBeforeCutoff ? (
              <View className="mt-[14px] rounded-[16px] bg-emerald-subtle p-[14px]">
                <Text className="font-manrope-bold text-[13px] text-[#15803D]">
                  Before drop-out cutoff ({currentGame.dropCutoffHours}h before start)
                </Text>
                <Text className="mt-[4px] font-manrope text-[13px] leading-[18px] text-[#166534]">
                  You will receive a 100% refund of £
                  {(totalJoinPricePence / 100).toFixed(2)} and no reliability penalty.
                </Text>
              </View>
            ) : (
              <View className="mt-[14px] rounded-[16px] bg-[#FEE2E2] p-[14px]">
                <Text className="font-manrope-bold text-[13px] text-[#991B1B]">
                  After drop-out cutoff (Late drop-out)
                </Text>
                <Text className="mt-[4px] font-manrope text-[13px] leading-[18px] text-[#991B1B]">
                  Your £{(totalJoinPricePence / 100).toFixed(2)} share has already been
                  committed to the court booker and is non-refundable (£0.00 refund).
                  Leaving now reduces your reliability score by 15%.
                </Text>
              </View>
            )}

            <View className="mt-[20px] flex-row gap-[10px]">
              <View className="flex-1">
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() => setLeaveModalVisible(false)}
                >
                  Keep my spot
                </Button>
              </View>
              <View className="flex-1">
                <Button
                  variant={isBeforeCutoff ? "primary" : "accent"}
                  size="md"
                  fullWidth
                  disabled={submitting}
                  onPress={() => void handleConfirmLeaveGame()}
                >
                  {submitting ? "Leaving..." : "Confirm leave"}
                </Button>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
