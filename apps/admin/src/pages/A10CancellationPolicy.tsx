import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Percent,
  Clock,
  Plus,
  Trash2,
  Save,
  Calculator,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Info,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

interface RefundTier {
  id: string;
  hoursBeforeStart: number;
  refundPercentage: number;
}

const DEFAULT_WRFC_TIERS: RefundTier[] = [
  { id: 'tier_48', hoursBeforeStart: 48, refundPercentage: 100 },
  { id: 'tier_24', hoursBeforeStart: 24, refundPercentage: 75 },
  { id: 'tier_12', hoursBeforeStart: 12, refundPercentage: 50 },
  { id: 'tier_2', hoursBeforeStart: 2, refundPercentage: 0 },
];

export const A10CancellationPolicy: React.FC = () => {
  const clubId = getCurrentClubId();
  const [tiers, setTiers] = useState<RefundTier[]>(DEFAULT_WRFC_TIERS);
  const [graceMinutes, setGraceMinutes] = useState<number>(15);
  const [rebookedRefundEnabled, setRebookedRefundEnabled] = useState<boolean>(true);
  const [maxDropCutoffHours, setMaxDropCutoffHours] = useState<number>(24);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Live Preview Calculator State
  const [simBookingAmount, setSimBookingAmount] = useState<string>('24.00');
  const [simHoursBeforeStart, setSimHoursBeforeStart] = useState<number>(36);
  const [simMinutesSinceBooking, setSimMinutesSinceBooking] = useState<number>(5);

  useEffect(() => {
    async function loadPolicies() {
      try {
        const data = await api.getCancellationPolicies(clubId);
        if (Array.isArray(data) && data.length > 0) {
          setTiers(
            data.map((t: any, idx: number) => ({
              id: t.id || `tier_${idx}`,
              hoursBeforeStart: t.hoursBeforeStart ?? 24,
              refundPercentage: t.refundPercentage ?? 100,
            }))
          );
          if (data[0]?.graceMinutes !== undefined) {
            setGraceMinutes(data[0].graceMinutes);
          }
        }
      } catch {
        // Fallback to defaults
      }
    }
    loadPolicies();
  }, [clubId]);

  const handleAddTier = () => {
    const newTier: RefundTier = {
      id: `tier_${Date.now()}`,
      hoursBeforeStart: 6,
      refundPercentage: 25,
    };
    setTiers((prev) => [...prev, newTier].sort((a, b) => b.hoursBeforeStart - a.hoursBeforeStart));
  };

  const handleUpdateTier = (id: string, field: 'hoursBeforeStart' | 'refundPercentage', value: number) => {
    setTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
  };

  const handleDeleteTier = (id: string) => {
    setTiers((prev) => prev.filter((t) => t.id !== id));
  };

  // Live Calculator Calculation
  const calculateRefund = () => {
    const totalPence = Math.round(parseFloat(simBookingAmount || '0') * 100);

    // 1. Grace period check (if cancelled within grace minutes of booking, 100% refund)
    if (simMinutesSinceBooking <= graceMinutes) {
      return {
        percent: 100,
        amountPence: totalPence,
        reason: `Grace Period Active (${simMinutesSinceBooking}m ≤ ${graceMinutes}m grace window) → 100% full refund`,
      };
    }

    // 2. Scan tiers in descending order of hoursBeforeStart
    const sorted = [...tiers].sort((a, b) => b.hoursBeforeStart - a.hoursBeforeStart);
    for (const tier of sorted) {
      if (simHoursBeforeStart >= tier.hoursBeforeStart) {
        const refundPence = Math.round((totalPence * tier.refundPercentage) / 100);
        return {
          percent: tier.refundPercentage,
          amountPence: refundPence,
          reason: `Matched Tier: ≥ ${tier.hoursBeforeStart}h prior to start (${simHoursBeforeStart}h elapsed) → ${tier.refundPercentage}% refund`,
        };
      }
    }

    return {
      percent: 0,
      amountPence: 0,
      reason: `Below minimum cancellation tier (${simHoursBeforeStart}h before start) → 0% refund`,
    };
  };

  const simResult = calculateRefund();

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const payload = tiers.map((t) => ({
        id: t.id,
        hoursBeforeStart: t.hoursBeforeStart,
        refundPercentage: t.refundPercentage,
        graceMinutes,
      }));

      await api.setCancellationPolicies(clubId, payload);

      setStatusMessage({
        type: 'success',
        text: 'Cancellation tiers, grace period, and refund rules saved successfully!',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to save cancellation policy.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900">Cancellation Policy &amp; Refund Tiers</h2>
            <span className="text-xs bg-teal-100 text-teal-800 font-mono px-2 py-0.5 rounded font-semibold">
              A10
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Build tiered refund thresholds, booking grace periods, re-booked slot protections, and simulate refund calculations in real time.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Policy'}</span>
        </button>
      </div>

      {/* Notifications */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl flex items-start gap-3 text-sm ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="font-medium">{statusMessage.text}</span>
        </div>
      )}

      {/* Policy Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Grace Period */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Grace Period (Minutes)
            </label>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Window after booking where 100% refund is guaranteed for accidental bookings:
          </p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={120}
              value={graceMinutes}
              onChange={(e) => setGraceMinutes(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold"
            />
            <span className="text-xs text-slate-500 font-medium">mins</span>
          </div>
          <div className="text-[11px] text-teal-700 bg-teal-50 p-2 rounded">
            Default: <strong>15 minutes</strong> (Spec §6.1 / A10)
          </div>
        </div>

        {/* Max Game Drop-Out Cutoff */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Max Game Drop-Out Cutoff
            </label>
            <ShieldAlert className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Hard cutoff before start where matchmaking drops are locked:
          </p>
          <select
            value={maxDropCutoffHours}
            onChange={(e) => setMaxDropCutoffHours(parseInt(e.target.value))}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium"
          >
            <option value={2}>2 Hours</option>
            <option value={6}>6 Hours</option>
            <option value={12}>12 Hours</option>
            <option value={24}>24 Hours (Default / Spec §6.1)</option>
            <option value={48}>48 Hours</option>
          </select>
          <div className="text-[11px] text-slate-500">
            Players dropping after this forfeit their spot fee.
          </div>
        </div>

        {/* Re-Booked Slot Refund */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Re-Booked Slot Protection
            </label>
            <Percent className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Automatic refund if another member re-books the released court:
          </p>
          <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer bg-slate-50">
            <input
              type="checkbox"
              checked={rebookedRefundEnabled}
              onChange={(e) => setRebookedRefundEnabled(e.target.checked)}
              className="w-4 h-4 text-teal-600 rounded border-slate-300"
            />
            <span className="text-xs font-semibold text-slate-800">
              Enabled (Full Refund on Re-Sale)
            </span>
          </label>
          <div className="text-[11px] text-slate-500">
            Ensures fairness and eliminates double-charging for the same slot.
          </div>
        </div>
      </div>

      {/* Tiered Refund Builder */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
              Cancellation Refund Tiers (Hours Prior to Start)
            </h3>
            <p className="text-xs text-slate-500">
              System assesses the highest matching tier at the moment cancellation is requested.
            </p>
          </div>
          <button
            onClick={handleAddTier}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Tier</span>
          </button>
        </div>

        <div className="p-4 space-y-3">
          {tiers
            .slice()
            .sort((a, b) => b.hoursBeforeStart - a.hoursBeforeStart)
            .map((tier) => (
              <div
                key={tier.id}
                className="flex items-center justify-between gap-4 p-3 bg-slate-50/80 rounded-lg border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-slate-600">If cancelled ≥</span>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={168}
                      value={tier.hoursBeforeStart}
                      onChange={(e) =>
                        handleUpdateTier(
                          tier.id,
                          'hoursBeforeStart',
                          parseInt(e.target.value) || 0
                        )
                      }
                      className="w-20 px-2 py-1 border border-slate-300 rounded font-mono font-bold text-sm text-center"
                    />
                    <span className="text-xs text-slate-500 ml-1.5 font-medium">hours before start</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600">Refund:</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={tier.refundPercentage}
                      onChange={(e) =>
                        handleUpdateTier(
                          tier.id,
                          'refundPercentage',
                          parseInt(e.target.value) || 0
                        )
                      }
                      className="w-16 px-2 py-1 border border-slate-300 rounded font-mono font-bold text-sm text-center"
                    />
                    <span className="text-sm font-bold text-teal-700">%</span>
                  </div>

                  <button
                    onClick={() => handleDeleteTier(tier.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    title="Remove Tier"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Live Preview Refund Calculator */}
      <div className="bg-slate-900 text-white rounded-xl shadow-lg p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Calculator className="w-5 h-5 text-teal-400" />
          <h3 className="font-bold text-base tracking-tight">
            Live Cancellation Refund Simulator
          </h3>
          <span className="text-[10px] bg-teal-900 text-teal-300 px-2 py-0.5 rounded font-mono">
            Interactive Test
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-slate-400 font-medium mb-1.5">
              Original Booking Total (£)
            </label>
            <input
              type="number"
              step="1.00"
              value={simBookingAmount}
              onChange={(e) => setSimBookingAmount(e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white font-mono font-bold text-sm"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1.5">
              Minutes Since Booking Created
            </label>
            <input
              type="number"
              min={0}
              value={simMinutesSinceBooking}
              onChange={(e) => setSimMinutesSinceBooking(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white font-mono font-bold text-sm"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1.5">
              Hours Remaining Before Slot
            </label>
            <input
              type="number"
              min={0}
              value={simHoursBeforeStart}
              onChange={(e) => setSimHoursBeforeStart(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white font-mono font-bold text-sm"
            />
          </div>
        </div>

        {/* Calculation Result */}
        <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400 font-medium">Calculated Refund Result:</div>
            <div className="text-xs text-teal-300 mt-1 font-mono">{simResult.reason}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold font-mono text-white">
              £{(simResult.amountPence / 100).toFixed(2)}
            </div>
            <div className="text-xs font-semibold text-teal-400">
              {simResult.percent}% of original payment
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
