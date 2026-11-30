import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { BrandAvatar } from "../../components/ds/BrandWidgets";
import { Button } from "../../components/ds/Button";
import { Chip } from "../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { KeyboardSafeModalView } from "../../components/ds/KeyboardAwareScroll";
import { PlayerCountStepper } from "../../components/ds/PlayerCountStepper";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import {
  AlertCircleIcon,
  CloseIcon,
  LockIcon,
} from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";

interface Participant {
  id: string;
  userId: string;
  displayName?: string;
  role: "host" | "joiner" | "player";
  status: string;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    photoUrl?: string | null;
  };
  sharePence?: number;
}

interface GameDetail {
  id: string;
  status: string;
  format?: "singles" | "doubles";
  maxPlayers?: number;
  minPlayers?: number;
  levelMin?: number;
  levelMax?: number;
  splitMode?: "equal" | "host_covers";
  sharePence?: number;
  joinMode?: "instant" | "approval";
  visibility?: "public" | "link_only";
  note?: string | null;
  participants?: Participant[];
}

interface BookingDetail {
  id: string;
  clubId: string;
  facilityId: string;
  courtName?: string;
  venueName?: string;
  clubName?: string;
  userId: string;
  startsAt: string;
  endsAt: string;
  status: string;
  courtFeePence: number;
  totalAmountPence: number;
  currency: string;
  accessPin?: string;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  refundAmountPence?: number;
  game?: GameDetail | null;
}

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // P19: Open to Players Sheet state
  const [openSheetVisible, setOpenSheetVisible] = useState(false);
  const [openFormat, setOpenFormat] = useState<"doubles" | "singles">("doubles");
  const [openPlayersWanted, setOpenPlayersWanted] = useState<number>(3);
  const [openLevelMin, setOpenLevelMin] = useState<number>(3);
  const [openLevelMax, setOpenLevelMax] = useState<number>(5);
  const [openCostSplit, setOpenCostSplit] = useState<"equal" | "host_covers">("equal");
  const [openJoinMode, setOpenJoinMode] = useState<"instant" | "approval">("instant");
  const [openVisibility, setOpenVisibility] = useState<"public" | "link_only">("public");
  const [openCutoffHours, setOpenCutoffHours] = useState<number>(24);
  const [openNote, setOpenNote] = useState<string>("");

  const fetchBooking = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await apiRequest<BookingDetail>(`/v1/bookings/${id}`);
      if (res.data) {
        setBooking(res.data);
      } else {
        setErrorMessage(res.error?.message || "Failed to load booking details.");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Network error loading booking.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void fetchBooking();
    }, [fetchBooking])
  );

  // Request approval/decline handlers
  const handleParticipantRequest = async (
    participantId: string,
    action: "approve" | "decline"
  ) => {
    if (!booking?.game?.id) return;
    setActionLoading(true);
    setNoticeMessage(null);
    setErrorMessage(null);

    try {
      const res = await apiRequest(
        `/v1/games/${booking.game.id}/requests/${participantId}/${action}`,
        { method: "POST" }
      );
      if (res.error) {
        setErrorMessage(res.error.message || `Could not ${action} request.`);
      } else {
        setNoticeMessage(`Request ${action === "approve" ? "approved" : "declined"}.`);
        void fetchBooking();
      }
    } catch (err: any) {
      setErrorMessage(err.message || `Failed to ${action} request.`);
    } finally {
      setActionLoading(false);
    }
  };

  // Close game handler
  const handleCloseGame = async () => {
    if (!booking?.game?.id) return;
    setActionLoading(true);
    setNoticeMessage(null);
    setErrorMessage(null);

    try {
      const res = await apiRequest(`/v1/games/${booking.game.id}/close`, {
        method: "POST",
      });
      if (res.error) {
        setErrorMessage(res.error.message || "Could not close game.");
      } else {
        setNoticeMessage("Game closed — new players can no longer join.");
        void fetchBooking();
      }
    } catch (e: any) {
      setErrorMessage(e.message || "Could not close game.");
    } finally {
      setActionLoading(false);
    }
  };

  // Check if booking is more than 2h away
  const canOpenGame = useMemo(() => {
    if (!booking || (booking.game && booking.game.status !== "cancelled")) return false;
    if (booking.status !== "confirmed") return false;
    const diffHours = (new Date(booking.startsAt).getTime() - Date.now()) / (1000 * 3600);
    return diffHours > 2;
  }, [booking]);

  const canCancel = useMemo(() => {
    if (!booking) return false;
    return !["cancelled_by_user", "cancelled_by_club", "completed"].includes(booking.status);
  }, [booking]);

  // Split reimbursements calculation (Split Model A, Spec §5.1 P18, R-SPLIT-1..5)
  const reimbursements = useMemo(() => {
    if (!booking) {
      return {
        originalFeeGbp: "26.00",
        joinerCount: 0,
        reimbursedGbp: "0.00",
        netCostGbp: "26.00",
      };
    }

    const originalFee = booking.courtFeePence || 2600;
    const confirmedJoiners = (booking.game?.participants || []).filter(
      (p) => p.role !== "host" && p.status === "confirmed"
    );

    const sharePence =
      booking.game?.sharePence ||
      Math.floor(originalFee / (booking.game?.maxPlayers || 4));

    const totalReimbursed = confirmedJoiners.reduce(
      (acc, p) => acc + (p.sharePence || sharePence),
      0
    );
    const netCost = Math.max(0, originalFee - totalReimbursed);

    return {
      originalFeeGbp: (originalFee / 100).toFixed(2),
      joinerCount: confirmedJoiners.length,
      reimbursedGbp: (totalReimbursed / 100).toFixed(2),
      netCostGbp: (netCost / 100).toFixed(2),
    };
  }, [booking]);

  // Schedule formatting
  const formattedSchedule = useMemo(() => {
    if (!booking?.startsAt) return "Thu 20 Nov · 18:00 - 18:40";
    try {
      const s = new Date(booking.startsAt);
      const e = new Date(booking.endsAt || s.getTime() + 40 * 60 * 1000);
      const dateStr = s.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const sStr = `${String(s.getUTCHours()).padStart(2, "0")}:${String(
        s.getUTCMinutes()
      ).padStart(2, "0")}`;
      const eStr = `${String(e.getUTCHours()).padStart(2, "0")}:${String(
        e.getUTCMinutes()
      ).padStart(2, "0")}`;
      return `${dateStr} · ${sStr} - ${eStr}`;
    } catch {
      return "Thu 20 Nov · 18:00 - 18:40";
    }
  }, [booking]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color="#18181B" />
      </View>
    );
  }

  if (errorMessage && !booking) {
    return (
      <View className="flex-1 items-center justify-center bg-page px-[24px]">
        <View
          className="w-full items-center rounded-[24px] bg-surface p-[24px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <AlertCircleIcon size={32} color="#DC2626" />
          <Text className="mt-[12px] text-center font-manrope-bold text-[18px] text-ink">
            Booking Not Found
          </Text>
          <Text className="mt-[6px] text-center font-manrope text-[14px] text-ink-secondary">
            {errorMessage}
          </Text>
          <View className="mt-[20px]">
            <Button variant="primary" size="md" onPress={() => router.back()}>
              Go Back
            </Button>
          </View>
        </View>
      </View>
    );
  }

  const isCancelledByClub = booking?.status === "cancelled_by_club";
  const isCancelledByUser = booking?.status === "cancelled_by_user";
  const isCompleted = booking?.status === "completed";

  const participants = booking?.game?.participants || [];
  const pendingRequests = participants.filter((p) => p.status === "requested");
  const confirmedParticipants = participants.filter(
    (p) => p.status === "confirmed" || p.role === "host"
  );

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <TopBarAvatar showBack />
      </HoveringTopBar>

      <ScrollView
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
      >
        <View className="flex-row items-center justify-between gap-[10px]">
          <Text className="flex-1 font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
            Booking details
          </Text>
          {isCancelledByClub ? (
            <Badge tone="danger">Cancelled by club</Badge>
          ) : isCancelledByUser ? (
            <Badge tone="neutral">Cancelled</Badge>
          ) : isCompleted ? (
            <Badge tone="neutral">Completed</Badge>
          ) : (
            <Badge tone="emerald">Confirmed</Badge>
          )}
        </View>

        {noticeMessage && (
          <View className="mt-[14px] rounded-[16px] bg-emerald-subtle p-[14px]">
            <Text className="font-manrope-semibold text-[13px] text-[#15803D]" selectable>
              {noticeMessage}
            </Text>
          </View>
        )}
        {errorMessage && (
          <View className="mt-[14px] rounded-[16px] bg-[#FEE2E2] p-[14px]">
            <Text className="font-manrope-semibold text-[13px] text-[#991B1B]" selectable>
              {errorMessage}
            </Text>
          </View>
        )}

        {/* Club Cancellation Banner */}
        {isCancelledByClub && (
          <View className="mt-[16px] rounded-[20px] bg-[#FEE2E2] p-[16px]">
            <View className="flex-row items-center gap-[8px]">
              <AlertCircleIcon size={20} color="#DC2626" />
              <Text className="font-manrope-bold text-[15px] text-[#991B1B]">
                Cancelled by the club
              </Text>
            </View>
            <Text className="mt-[6px] font-manrope text-[13px] leading-[18px] text-[#991B1B]">
              Reason: {booking?.cancellationReason || "Court unavailable / emergency maintenance"}.
            </Text>
            <Text className="mt-[4px] font-manrope-semibold text-[13px] text-[#991B1B]">
              Everyone has been refunded in full. Refunds take 5–10 working days.
            </Text>
          </View>
        )}

        {/* Booker Summary Card */}
        <View
          className="mt-[16px] rounded-[22px] bg-surface p-[18px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <Text className="font-manrope-bold text-[17px] text-ink">
            {booking?.venueName || booking?.clubName || "Wimbledon Racquets & Fitness Club"}
          </Text>
          <View className="mt-[8px] flex-row flex-wrap items-center gap-[8px]">
            <Badge tone="apricot">{booking?.courtName || "Court 1"}</Badge>
            <Text
              className="font-manrope-medium text-[13px] text-ink-secondary"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {formattedSchedule}
            </Text>
          </View>

          {/* Access PIN Notice */}
          {!isCancelledByClub && !isCancelledByUser && (
            <View className="mt-[14px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
              <View className="flex-row items-center gap-[8px]">
                <LockIcon size={16} color="#EA580C" />
                <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
                  Court entry PIN
                </Text>
              </View>
              <Text
                className="font-manrope-extrabold text-[16px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
                selectable
              >
                {booking?.accessPin || "4821"}
              </Text>
            </View>
          )}
        </View>

        {/* Payment & Reimbursements */}
        <View
          className="mt-[16px] rounded-[22px] bg-surface p-[18px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <Text className="font-manrope-bold text-[16px] text-ink">
            Payment &amp; Reimbursements
          </Text>
          <Text className="mt-[4px] font-manrope text-[12px] leading-[17px] text-ink-secondary">
            You paid the court fee upfront. Each player who joins reimburses your card automatically.
          </Text>

          <View className="mt-[14px] gap-[10px]">
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope text-[13px] text-ink-secondary">
                Court fee paid at checkout
              </Text>
              <Text
                className="font-manrope-semibold text-[13px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{reimbursements.originalFeeGbp}
              </Text>
            </View>

            {reimbursements.joinerCount > 0 && (
              <View className="flex-row items-center justify-between">
                <Text className="font-manrope-semibold text-[13px] text-emerald">
                  Reimbursed to you ({reimbursements.joinerCount}{" "}
                  {reimbursements.joinerCount === 1 ? "joiner" : "joiners"})
                </Text>
                <Text
                  className="font-manrope-bold text-[13px] text-emerald"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  -£{reimbursements.reimbursedGbp}
                </Text>
              </View>
            )}

            <View className="mt-[4px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
              <Text className="font-manrope-bold text-[14px] text-ink">
                Your net cost
              </Text>
              <Text
                className="font-manrope-extrabold text-[17px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{reimbursements.netCostGbp}
              </Text>
            </View>
          </View>
        </View>

        {/* Participants & Pending Requests */}
        {booking?.game && (
          <View
            className="mt-[16px] rounded-[22px] bg-surface p-[18px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope-bold text-[16px] text-ink">
                Participants ({confirmedParticipants.length}/{booking.game.maxPlayers || 4})
              </Text>
              <Badge tone="apricot">
                {booking.game.format === "singles" ? "Singles" : "Doubles"}
              </Badge>
            </View>

            {/* Confirmed Players List */}
            <View className="mt-[14px] gap-[10px]">
              {confirmedParticipants.map((p, idx) => (
                <View
                  key={p.id || idx}
                  className="flex-row items-center justify-between rounded-[14px] bg-surface-subtle p-[12px]"
                >
                  <View className="flex-row items-center gap-[10px]">
                    <BrandAvatar userId={p.userId || p.id || `p_${idx}`} size={36} />
                    <View>
                      <Text className="font-manrope-bold text-[14px] text-ink">
                        {p.displayName ||
                          (p.user ? `${p.user.firstName} ${p.user.lastName?.[0] || ""}.` : "You")}
                      </Text>
                      <Text className="font-manrope text-[11px] text-ink-secondary">
                        {p.role === "host" ? "Host / Booker" : "Joiner"}
                      </Text>
                    </View>
                  </View>
                  {p.role === "host" ? (
                    <Badge tone="obsidian">Host</Badge>
                  ) : (
                    <Badge tone="emerald">Confirmed</Badge>
                  )}
                </View>
              ))}
            </View>

            {/* Pending Requests for Approval Join Mode */}
            {pendingRequests.length > 0 && (
              <View className="mt-[18px]">
                <Text className="font-manrope-bold text-[13px] text-ink">
                  Pending join requests ({pendingRequests.length})
                </Text>
                <View className="mt-[10px] gap-[10px]">
                  {pendingRequests.map((req) => (
                    <View
                      key={req.id}
                      className="rounded-[16px] bg-apricot-subtle p-[14px]"
                    >
                      <View className="flex-row items-center justify-between">
                        <Text className="font-manrope-bold text-[14px] text-ink">
                          {req.user
                            ? `${req.user.firstName} ${req.user.lastName?.[0] || ""}.`
                            : "New player"}
                        </Text>
                        <Badge tone="apricot">Awaiting approval</Badge>
                      </View>
                      <View className="mt-[10px] flex-row gap-[8px]">
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={actionLoading}
                          onPress={() => void handleParticipantRequest(req.id, "approve")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={actionLoading}
                          onPress={() => void handleParticipantRequest(req.id, "decline")}
                        >
                          Decline
                        </Button>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* Booker Actions */}
        {!isCancelledByClub && (
          <View className="mt-[24px] gap-[12px]">
            {/* P19: Open to players if not opened yet (>= 2h before start) */}
            {canOpenGame && (
              <Button
                size="lg"
                variant="primary"
                fullWidth
                onPress={() => setOpenSheetVisible(true)}
              >
                Open court to players
              </Button>
            )}

            {/* View live game if already open */}
            {booking?.game && (
              <Button
                size="lg"
                variant="primary"
                fullWidth
                onPress={() =>
                  router.push({
                    pathname: "/game/[id]",
                    params: { id: booking.game!.id },
                  })
                }
              >
                View live game page
              </Button>
            )}

            {/* Close game if currently open */}
            {booking?.game && booking.game.status === "open" && (
              <Button
                size="lg"
                variant="secondary"
                fullWidth
                disabled={actionLoading}
                onPress={handleCloseGame}
              >
                Close game to new players
              </Button>
            )}

            {/* Cancel booking CTA */}
            {canCancel && (
              <Button
                size="lg"
                variant="ghost"
                fullWidth
                onPress={() => {
                  router.push({
                    pathname: "/booking/[id]/cancel" as any,
                    params: { id: String(id) },
                  });
                }}
              >
                Cancel booking
              </Button>
            )}
          </View>
        )}
      </ScrollView>

      {/* P19: Open to Players Modal Sheet (preserving KeyboardSafeModalView) */}
      <Modal
        visible={openSheetVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setOpenSheetVisible(false)}
      >
        <KeyboardSafeModalView className="flex-1 justify-end bg-black/45">
          <View
            className="rounded-t-[28px] bg-surface p-[20px]"
            style={{
              paddingBottom: Math.max(insets.bottom + 14, 24),
              boxShadow: shadows.raised,
            }}
          >
            <View className="flex-row items-center justify-between pb-[12px]">
              <Text className="font-manrope-extrabold text-[20px] text-ink">
                Open court to players
              </Text>
              <IconButton
                label="Close"
                variant="elevated"
                onPress={() => setOpenSheetVisible(false)}
              >
                <CloseIcon color="#18181B" size={16} />
              </IconButton>
            </View>

            <ScrollView
              style={{ maxHeight: 420 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Format */}
              <Text className="mt-[10px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Format
              </Text>
              <View className="flex-row flex-wrap gap-[8px]">
                <Chip
                  selected={openFormat === "doubles"}
                  onPress={() => {
                    setOpenFormat("doubles");
                    setOpenPlayersWanted(3);
                  }}
                >
                  Doubles (2–8 players)
                </Chip>
                <Chip
                  selected={openFormat === "singles"}
                  onPress={() => {
                    setOpenFormat("singles");
                    setOpenPlayersWanted(1);
                  }}
                >
                  Singles (1 joiner)
                </Chip>
              </View>

              {/* Players Wanted Stepper */}
              {openFormat === "doubles" ? (
                <View className="mt-[14px]">
                  <PlayerCountStepper
                    value={openPlayersWanted + 1}
                    onChange={(total) => setOpenPlayersWanted(total - 1)}
                    courtFeePence={booking?.courtFeePence || 2600}
                  />
                </View>
              ) : null}

              {/* Skill Level Range */}
              <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Skill level range ({openLevelMin} – {openLevelMax})
              </Text>
              <View className="flex-row flex-wrap gap-[8px]">
                {[
                  { label: "All (1–7)", min: 1, max: 7 },
                  { label: "Social (2–4)", min: 2, max: 4 },
                  { label: "Intermediate (3–5)", min: 3, max: 5 },
                  { label: "Advanced (5–7)", min: 5, max: 7 },
                ].map((preset) => (
                  <Chip
                    key={preset.label}
                    selected={openLevelMin === preset.min && openLevelMax === preset.max}
                    onPress={() => {
                      setOpenLevelMin(preset.min);
                      setOpenLevelMax(preset.max);
                    }}
                  >
                    {preset.label}
                  </Chip>
                ))}
              </View>

              {/* Cost Split */}
              <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Cost split
              </Text>
              <View className="flex-row flex-wrap gap-[8px]">
                <Chip
                  selected={openCostSplit === "equal"}
                  onPress={() => setOpenCostSplit("equal")}
                >
                  Equal split (£
                  {(
                    Math.floor(
                      (booking?.courtFeePence || 2600) / (openPlayersWanted + 1)
                    ) / 100
                  ).toFixed(2)}{" "}
                  / player)
                </Chip>
                <Chip
                  selected={openCostSplit === "host_covers"}
                  onPress={() => setOpenCostSplit("host_covers")}
                >
                  I cover court fee
                </Chip>
              </View>

              {/* Join Mode & Visibility */}
              <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Join mode &amp; visibility
              </Text>
              <View className="flex-row flex-wrap gap-[8px]">
                <Chip
                  selected={openJoinMode === "instant"}
                  onPress={() => setOpenJoinMode("instant")}
                >
                  Instant join
                </Chip>
                <Chip
                  selected={openJoinMode === "approval"}
                  onPress={() => setOpenJoinMode("approval")}
                >
                  Host approval
                </Chip>
                <Chip
                  selected={openVisibility === "public"}
                  onPress={() => setOpenVisibility("public")}
                >
                  Public feed
                </Chip>
                <Chip
                  selected={openVisibility === "link_only"}
                  onPress={() => setOpenVisibility("link_only")}
                >
                  Link-only
                </Chip>
              </View>

              {/* Drop-out Cutoff */}
              <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Drop-out cutoff before start
              </Text>
              <View className="flex-row flex-wrap gap-[8px]">
                {[6, 12, 24, 48].map((hrs) => (
                  <Chip
                    key={hrs}
                    selected={openCutoffHours === hrs}
                    onPress={() => setOpenCutoffHours(hrs)}
                  >
                    {hrs}h
                  </Chip>
                ))}
              </View>

              {/* Note */}
              <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink">
                Game note (no phone/email allowed)
              </Text>
              <TextInput
                value={openNote}
                onChangeText={setOpenNote}
                placeholder="e.g. Feather shuttles provided, friendly competitive pace"
                placeholderTextColor="#8E8E93"
                className="rounded-[14px] bg-surface-sunken px-[14px] py-[12px] font-manrope text-[14px] text-ink"
              />
            </ScrollView>

            <View className="mt-[18px] flex-row gap-[10px]">
              <View className="flex-1">
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() => setOpenSheetVisible(false)}
                >
                  Cancel
                </Button>
              </View>
              <View className="flex-1">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  disabled={actionLoading}
                  onPress={async () => {
                    if (!booking?.id) return;
                    setActionLoading(true);
                    try {
                      const res = await apiRequest<{ id: string }>(
                        `/v1/bookings/${booking.id}/game`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            format: openFormat,
                            playersWanted: openPlayersWanted,
                            levelMin: openLevelMin,
                            levelMax: openLevelMax,
                            costSplit: openCostSplit,
                            joinMode: openJoinMode,
                            visibility: openVisibility,
                            dropCutoffHours: openCutoffHours,
                            note: openNote.trim() || undefined,
                          }),
                        }
                      );
                      if (res.error) {
                        setErrorMessage(res.error.message);
                        setOpenSheetVisible(false);
                        return;
                      }
                      setOpenSheetVisible(false);
                      void fetchBooking();
                      if (res.data?.id) {
                        router.push({
                          pathname: "/game/[id]",
                          params: { id: res.data.id },
                        });
                      }
                    } catch (e: any) {
                      setErrorMessage(e.message || "Could not open booking to players.");
                      setOpenSheetVisible(false);
                    } finally {
                      setActionLoading(false);
                    }
                  }}
                >
                  {actionLoading ? "Publishing..." : "Publish game"}
                </Button>
              </View>
            </View>
          </View>
        </KeyboardSafeModalView>
      </Modal>
    </View>
  );
}
