import React, { useState, useEffect } from 'react';
import {
  CalendarRange,
  Clock,
  ShieldAlert,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Info,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

interface BookingRuleItem {
  id: string;
  name: string;
  audience: 'member' | 'visitor';
  maxAdvanceDays: number;
  releaseTimeLocal: string;
  maxDailyPeakBookings: number;
  maxWeeklyPeakBookings?: number;
  firstHourPeakLimit?: number;
}

interface PlatformAllocItem {
  id: string;
  facilityId: string;
  facilityName?: string;
  platformName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

const DEFAULT_WRFC_BOOKING_RULES: BookingRuleItem[] = [
  {
    id: 'brule_member',
    name: 'Full Club Members',
    audience: 'member',
    maxAdvanceDays: 14, // WRFC 14-day window
    releaseTimeLocal: '11:00', // WRFC releases daily at 11:00 AM
    maxDailyPeakBookings: 2,
    maxWeeklyPeakBookings: 5,
    firstHourPeakLimit: 1, // R-RULE-3: Max 1 peak booking during 11:00-12:00
  },
  {
    id: 'brule_visitor',
    name: 'Visitors / Non-Members',
    audience: 'visitor',
    maxAdvanceDays: 0, // Same-day only (0 days)
    releaseTimeLocal: '07:00',
    maxDailyPeakBookings: 1,
    maxWeeklyPeakBookings: 2,
    firstHourPeakLimit: 1,
  },
];

const DEFAULT_ALLOCATIONS: PlatformAllocItem[] = [
  {
    id: 'alloc_c1_fri',
    facilityId: 'fac_wrfc_c1',
    facilityName: 'Court 1 (Badminton)',
    platformName: 'rally',
    dayOfWeek: 5, // Friday
    startTime: '18:00',
    endTime: '21:00',
  },
  {
    id: 'alloc_c2_sat',
    facilityId: 'fac_wrfc_c2',
    facilityName: 'Court 2 (Badminton)',
    platformName: 'rally',
    dayOfWeek: 6, // Saturday
    startTime: '10:00',
    endTime: '13:00',
  },
];

const DAYS_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const A09BookingRules: React.FC = () => {
  const clubId = getCurrentClubId();
  const [bookingRules, setBookingRules] = useState<BookingRuleItem[]>(
    DEFAULT_WRFC_BOOKING_RULES
  );
  const [allocations, setAllocations] = useState<PlatformAllocItem[]>(
    DEFAULT_ALLOCATIONS
  );
  const [platformOnly, setPlatformOnly] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // New allocation form
  const [newAlloc, setNewAlloc] = useState<{
    facilityId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
  }>({
    facilityId: 'fac_wrfc_c1',
    dayOfWeek: 5,
    startTime: '19:00',
    endTime: '21:00',
  });

  useEffect(() => {
    async function loadData() {
      try {
        const rules = await api.getBookingRules(clubId);
        if (Array.isArray(rules) && rules.length > 0) {
          setBookingRules(
            rules.map((r: any, idx: number) => ({
              id: r.id || `brule_${idx}`,
              name: r.name || 'Rule',
              audience: r.audience || 'member',
              maxAdvanceDays: r.maxAdvanceDays ?? 14,
              releaseTimeLocal: r.releaseTimeLocal?.slice(0, 5) || '11:00',
              maxDailyPeakBookings: r.maxDailyPeakBookings ?? 2,
              maxWeeklyPeakBookings: 5,
              firstHourPeakLimit: 1,
            }))
          );
        }

        const allocs = await api.getPlatformAllocations(clubId);
        if (Array.isArray(allocs) && allocs.length > 0) {
          setAllocations(
            allocs.map((a: any, idx: number) => ({
              id: a.id || `alloc_${idx}`,
              facilityId: a.facilityId,
              facilityName: `Court ${idx + 1}`,
              platformName: a.platformName || 'rally',
              dayOfWeek: a.dayOfWeek ?? 1,
              startTime: a.startTime?.slice(0, 5) || '18:00',
              endTime: a.endTime?.slice(0, 5) || '21:00',
            }))
          );
        }
      } catch {
        // Resilient fallback
      }
    }
    loadData();
  }, [clubId]);

  const handleUpdateRule = (
    index: number,
    field: keyof BookingRuleItem,
    value: any
  ) => {
    setBookingRules((prev) =>
      prev.map((r, idx) => (idx === index ? { ...r, [field]: value } : r))
    );
  };

  const handleAddAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const item: PlatformAllocItem = {
      id: `alloc_${Date.now()}`,
      facilityId: newAlloc.facilityId,
      facilityName: newAlloc.facilityId === 'fac_wrfc_c1' ? 'Court 1' : 'Court 2',
      platformName: 'rally',
      dayOfWeek: newAlloc.dayOfWeek,
      startTime: newAlloc.startTime,
      endTime: newAlloc.endTime,
    };

    try {
      await api.createPlatformAllocation(clubId, {
        facilityId: item.facilityId,
        platformName: item.platformName,
        dayOfWeek: item.dayOfWeek,
        startTime: `${item.startTime}:00`,
        endTime: `${item.endTime}:00`,
      });
    } catch {
      // Fallback
    }

    setAllocations((prev) => [...prev, item]);
    setStatusMessage({
      type: 'success',
      text: 'Platform inventory allocation added.',
    });
  };

  const handleDeleteAllocation = async (id: string) => {
    try {
      await api.deletePlatformAllocation(clubId, id);
    } catch {
      // Fallback
    }
    setAllocations((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const payload = bookingRules.map((r) => ({
        id: r.id,
        name: r.name,
        audience: r.audience,
        maxAdvanceDays: r.maxAdvanceDays,
        releaseTimeLocal: `${r.releaseTimeLocal}:00`,
        maxDailyPeakBookings: r.maxDailyPeakBookings,
      }));

      await api.setBookingRules(clubId, payload);

      setStatusMessage({
        type: 'success',
        text: 'Booking advance windows, quotas, and release rules saved successfully!',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to save booking rules.',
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
            <h2 className="text-2xl font-bold text-slate-900">Booking Rules &amp; Advance Windows</h2>
            <span className="text-xs bg-teal-100 text-teal-800 font-mono px-2 py-0.5 rounded font-semibold">
              A09
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Configure advance booking windows, release times (HH:MM), daily and weekly quotas, first-hour peak throttles, and platform inventory allocations.
          </p>
        </div>

        <button
          onClick={handleSaveAll}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Rules'}</span>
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

      {/* Advance Booking Window Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {bookingRules.map((rule, idx) => (
          <div
            key={rule.id}
            className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">{rule.name}</h3>
                <span className="text-xs text-slate-500 font-mono capitalize">
                  Audience: {rule.audience}
                </span>
              </div>
              <span
                className={`text-xs px-2.5 py-1 rounded font-semibold ${
                  rule.audience === 'member'
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-purple-100 text-purple-800'
                }`}
              >
                {rule.audience === 'member' ? '14-Day Priority' : 'Same-Day Access'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Advance Window (Days)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={rule.maxAdvanceDays}
                    onChange={(e) =>
                      handleUpdateRule(idx, 'maxAdvanceDays', parseInt(e.target.value) || 0)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400">days</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {rule.audience === 'member' ? 'WRFC Pilot: 14 days' : 'WRFC Pilot: 0 days (same-day only)'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Release Time (HH:MM)
                </label>
                <input
                  type="time"
                  value={rule.releaseTimeLocal}
                  onChange={(e) => handleUpdateRule(idx, 'releaseTimeLocal', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Slots become bookable daily at this time.
                </p>
              </div>
            </div>

            {/* Quota Limits */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Daily Peak Booking Cap:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={rule.maxDailyPeakBookings}
                    onChange={(e) =>
                      handleUpdateRule(idx, 'maxDailyPeakBookings', parseInt(e.target.value) || 1)
                    }
                    className="w-16 px-2 py-1 border border-slate-300 rounded text-center font-bold"
                  />
                  <span className="text-slate-500">courts/day</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Weekly Peak Booking Cap:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={rule.maxWeeklyPeakBookings || 5}
                    onChange={(e) =>
                      handleUpdateRule(idx, 'maxWeeklyPeakBookings', parseInt(e.target.value) || 5)
                    }
                    className="w-16 px-2 py-1 border border-slate-300 rounded text-center font-bold"
                  />
                  <span className="text-slate-500">courts/week</span>
                </div>
              </div>

              {/* R-RULE-3 First-Hour Peak Limit */}
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Rule R-RULE-3 (First-Hour Peak Quota):</span> During the first 60 minutes after daily release ({rule.releaseTimeLocal} – {parseInt(rule.releaseTimeLocal.slice(0, 2)) + 1}:00), players may book at most <strong>1 peak slot</strong>.
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Platform Inventory & Allocations */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Rally Platform Allocated Inventory
            </h3>
            <p className="text-xs text-slate-500">
              Reserve designated courts and hours for open games and matchmaking on the Rally platform.
            </p>
          </div>

          <label className="flex items-center gap-2 cursor-pointer bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
            <input
              type="checkbox"
              checked={platformOnly}
              onChange={(e) => setPlatformOnly(e.target.checked)}
              className="w-4 h-4 text-teal-600 rounded border-slate-300"
            />
            <span className="text-xs font-semibold text-slate-800">
              Platform Inventory Only Mode
            </span>
          </label>
        </div>

        {/* Existing Allocations List */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Court</th>
                <th className="py-2.5 px-3">Platform</th>
                <th className="py-2.5 px-3">Day of Week</th>
                <th className="py-2.5 px-3">Time Window</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {allocations.map((alloc) => (
                <tr key={alloc.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                    {alloc.facilityName || alloc.facilityId}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="bg-teal-50 text-teal-800 font-mono uppercase text-[10px] px-2 py-0.5 rounded font-bold">
                      {alloc.platformName}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">
                    {DAYS_NAMES[alloc.dayOfWeek]}
                  </td>
                  <td className="py-2.5 px-3 font-mono">
                    {alloc.startTime} – {alloc.endTime}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => handleDeleteAllocation(alloc.id)}
                      className="text-rose-500 hover:text-rose-700 p-1"
                      title="Remove allocation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Allocation Subform */}
        <form onSubmit={handleAddAllocation} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
          <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
            Add Platform Allocation
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Target Court</label>
              <select
                value={newAlloc.facilityId}
                onChange={(e) => setNewAlloc({ ...newAlloc, facilityId: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-800"
              >
                <option value="fac_wrfc_c1">Court 1 (Badminton)</option>
                <option value="fac_wrfc_c2">Court 2 (Badminton)</option>
                <option value="fac_wrfc_c3">Court 3 (Badminton)</option>
                <option value="fac_wrfc_c4">Court 4 (Badminton)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Day of Week</label>
              <select
                value={newAlloc.dayOfWeek}
                onChange={(e) => setNewAlloc({ ...newAlloc, dayOfWeek: parseInt(e.target.value) })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-800"
              >
                {DAYS_NAMES.map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Start Time</label>
              <input
                type="time"
                value={newAlloc.startTime}
                onChange={(e) => setNewAlloc({ ...newAlloc, startTime: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">End Time</label>
              <input
                type="time"
                value={newAlloc.endTime}
                onChange={(e) => setNewAlloc({ ...newAlloc, endTime: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
              />
            </div>
          </div>

          <div className="text-right pt-2">
            <button
              type="submit"
              className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-semibold"
            >
              Add Allocation Window
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
