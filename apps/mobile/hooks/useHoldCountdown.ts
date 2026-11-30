import { useEffect, useMemo, useRef, useState } from "react";

export interface UseHoldCountdownOptions {
  totalDurationSeconds?: number;
  onExpired?: () => void;
}

export interface UseHoldCountdownResult {
  secondsRemaining: number;
  formattedTime: string;
  courtHeldLabel: string;
  isAmber: boolean;
  isRed: boolean;
  isExpired: boolean;
  progressPct: number;
  color: string;
}

/**
 * Hook to manage court hold countdown timer (Spec §5.1 P10, R-HOLD-1..7).
 * Default hold is 10 minutes (600s), with color thresholds:
 * - Green: > 2 minutes (> 120s)
 * - Amber: <= 2 minutes (<= 120s and > 60s)
 * - Red: <= 1 minute (<= 60s)
 * Triggers onExpired callback when timer reaches 0.
 */
export function useHoldCountdown(
  holdExpiresAt?: string | null,
  options?: UseHoldCountdownOptions
): UseHoldCountdownResult {
  const totalDurationSeconds = options?.totalDurationSeconds ?? 600;
  const onExpiredRef = useRef(options?.onExpired);
  onExpiredRef.current = options?.onExpired;

  const calculateSecondsRemaining = () => {
    if (!holdExpiresAt) return 0;
    const targetTime = new Date(holdExpiresAt).getTime();
    if (isNaN(targetTime)) return 0;
    const diffMs = targetTime - Date.now();
    return Math.max(0, Math.floor(diffMs / 1000));
  };

  const [secondsRemaining, setSecondsRemaining] = useState<number>(calculateSecondsRemaining);
  const expiredTriggeredRef = useRef(false);

  useEffect(() => {
    // Reset expired trigger if holdExpiresAt is updated (e.g., 3DS extension)
    expiredTriggeredRef.current = false;
    const initialSeconds = calculateSecondsRemaining();
    setSecondsRemaining(initialSeconds);

    if (initialSeconds <= 0 && holdExpiresAt) {
      expiredTriggeredRef.current = true;
      onExpiredRef.current?.();
      return;
    }

    const intervalId = setInterval(() => {
      const remaining = calculateSecondsRemaining();
      setSecondsRemaining(remaining);

      if (remaining <= 0) {
        clearInterval(intervalId);
        if (!expiredTriggeredRef.current) {
          expiredTriggeredRef.current = true;
          onExpiredRef.current?.();
        }
      }
    }, 500);

    return () => clearInterval(intervalId);
  }, [holdExpiresAt]);

  return useMemo(() => {
    const isExpired = secondsRemaining <= 0;
    const isRed = !isExpired && secondsRemaining <= 60;
    const isAmber = !isExpired && !isRed && secondsRemaining <= 120;

    const minutes = Math.floor(secondsRemaining / 60);
    const seconds = secondsRemaining % 60;
    const formattedTime = `${minutes}:${String(seconds).padStart(2, "0")}`;
    const courtHeldLabel = isExpired ? "Hold expired" : `Court held for ${formattedTime}`;

    const color = isExpired || isRed ? "#DC2626" : isAmber ? "#D97706" : "#16A34A";
    const progressPct = Math.min(
      100,
      Math.max(0, (secondsRemaining / totalDurationSeconds) * 100)
    );

    return {
      secondsRemaining,
      formattedTime,
      courtHeldLabel,
      isAmber,
      isRed,
      isExpired,
      progressPct,
      color,
    };
  }, [secondsRemaining, totalDurationSeconds]);
}
