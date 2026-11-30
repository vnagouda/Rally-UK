import React, { useState, useEffect } from 'react';
import {
  Clock,
  Calendar,
  Save,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Info,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

interface DaySchedule {
  dayIndex: number;
  dayName: string;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

const DEFAULT_SCHEDULE: DaySchedule[] = [
  { dayIndex: 1, dayName: 'Monday', isOpen: true, openTime: '07:00', closeTime: '23:00' },
  { dayIndex: 2, dayName: 'Tuesday', isOpen: true, openTime: '07:00', closeTime: '23:00' },
  { dayIndex: 3, dayName: 'Wednesday', isOpen: true, openTime: '07:00', closeTime: '23:00' },
  { dayIndex: 4, dayName: 'Thursday', isOpen: true, openTime: '07:00', closeTime: '23:00' },
  { dayIndex: 5, dayName: 'Friday', isOpen: true, openTime: '07:00', closeTime: '23:00' },
  { dayIndex: 6, dayName: 'Saturday', isOpen: true, openTime: '08:00', closeTime: '22:00' },
  { dayIndex: 0, dayName: 'Sunday', isOpen: true, openTime: '08:00', closeTime: '21:00' },
];

export const A07HoursSlots: React.FC = () => {
  const clubId = getCurrentClubId();
  const [schedule, setSchedule] = useState<DaySchedule[]>(DEFAULT_SCHEDULE);
  const [slotDuration, setSlotDuration] = useState<number>(60);
  const [allowedDurations, setAllowedDurations] = useState<number[]>([60, 120]);
  const [startAlignment, setStartAlignment] = useState<string>('00');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    async function loadSlotData() {
      try {
        const templates = await api.getSlotTemplates(clubId);
        if (Array.isArray(templates) && templates.length > 0) {
          // If templates exist, adopt first template's duration
          if (templates[0]?.slotDurationMinutes) {
            setSlotDuration(templates[0].slotDurationMinutes);
          }
        }
      } catch {
        // Fallback to default state
      }
    }
    loadSlotData();
  }, [clubId]);

  const handleToggleDay = (index: number) => {
    setSchedule((prev) =>
      prev.map((day, idx) =>
        idx === index ? { ...day, isOpen: !day.isOpen } : day
      )
    );
  };

  const handleTimeChange = (
    index: number,
    field: 'openTime' | 'closeTime',
    value: string
  ) => {
    setSchedule((prev) =>
      prev.map((day, idx) =>
        idx === index ? { ...day, [field]: value } : day
      )
    );
  };

  const handleToggleDuration = (duration: number) => {
    setAllowedDurations((prev) =>
      prev.includes(duration)
        ? prev.filter((d) => d !== duration)
        : [...prev, duration].sort((a, b) => a - b)
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);

    try {
      // Build slot templates for API
      const templatesToSave = schedule
        .filter((d) => d.isOpen)
        .map((d) => ({
          dayOfWeek: d.dayIndex,
          startTime: `${d.openTime}:00`,
          endTime: `${d.closeTime}:00`,
          slotDurationMinutes: slotDuration,
          isActive: true,
        }));

      await api.setSlotTemplates(clubId, templatesToSave);

      setStatusMessage({
        type: 'success',
        text: 'Opening hours, slot template intervals, and duration rules saved successfully.',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to persist hours and slot settings.',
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
            <h2 className="text-2xl font-bold text-slate-900">Opening Hours &amp; Slot Configuration</h2>
            <span className="text-xs bg-teal-100 text-teal-800 font-mono px-2 py-0.5 rounded font-semibold">
              A07
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Configure club weekly operating schedules, standard slot length, start alignment, and booking duration options.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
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

      {/* Spec Constraint Warning */}
      <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
        <Info className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-900">Spec §5.2 A07 Constraint:</span> Changes to opening hours and slot templates apply strictly to future unbooked slots. Existing confirmed reservations and blocks are protected and untouched.
        </div>
      </div>

      {/* Slot Engine Parameters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Base Slot Length */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Base Slot Length
            </label>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Standard court session interval (Spec §5.2 options):
          </p>
          <select
            value={slotDuration}
            onChange={(e) => setSlotDuration(parseInt(e.target.value))}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-teal-500"
          >
            <option value={30}>30 Minutes</option>
            <option value={40}>40 Minutes</option>
            <option value={45}>45 Minutes</option>
            <option value={60}>60 Minutes (Standard / WRFC)</option>
            <option value={90}>90 Minutes</option>
            <option value={120}>120 Minutes (2 Hours)</option>
          </select>
          <div className="text-[11px] text-teal-700 bg-teal-50 p-2 rounded border border-teal-100">
            Pilot WRFC uses <strong>60-minute</strong> slots.
          </div>
        </div>

        {/* Start Alignment */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Start Alignment
            </label>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Grid starting minute alignment:
          </p>
          <div className="space-y-2">
            <label className="flex items-center gap-2 p-2 border rounded-lg cursor-pointer hover:bg-slate-50 text-sm">
              <input
                type="radio"
                name="alignment"
                value="00"
                checked={startAlignment === '00'}
                onChange={(e) => setStartAlignment(e.target.value)}
                className="text-teal-600 focus:ring-teal-500"
              />
              <span className="font-medium text-slate-800">On the hour (:00)</span>
            </label>
            <label className="flex items-center gap-2 p-2 border rounded-lg cursor-pointer hover:bg-slate-50 text-sm">
              <input
                type="radio"
                name="alignment"
                value="30"
                checked={startAlignment === '30'}
                onChange={(e) => setStartAlignment(e.target.value)}
                className="text-teal-600 focus:ring-teal-500"
              />
              <span className="font-medium text-slate-800">On the half-hour (:30)</span>
            </label>
          </div>
        </div>

        {/* Allowed Durations */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Permitted Durations
            </label>
            <HelpCircle className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-500">
            Multiples bookable by players:
          </p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {[30, 40, 60, 90, 120].map((dur) => (
              <label
                key={dur}
                className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={allowedDurations.includes(dur)}
                  onChange={() => handleToggleDuration(dur)}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span className="text-xs font-medium text-slate-700">{dur} mins</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly Operating Hours Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
            Weekly Operating Schedule (Europe/London)
          </h3>
          <span className="text-xs text-slate-500">24-hour time format</span>
        </div>

        <div className="divide-y divide-slate-100">
          {schedule.map((day, idx) => (
            <div
              key={day.dayName}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                day.isOpen ? 'bg-white' : 'bg-slate-50/70 opacity-60'
              }`}
            >
              <div className="flex items-center gap-3 w-40">
                <input
                  type="checkbox"
                  checked={day.isOpen}
                  onChange={() => handleToggleDay(idx)}
                  className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
                />
                <span className="font-semibold text-slate-900 text-sm">{day.dayName}</span>
              </div>

              {day.isOpen ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-medium">Open:</span>
                    <input
                      type="time"
                      value={day.openTime}
                      onChange={(e) => handleTimeChange(idx, 'openTime', e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-mono"
                    />
                  </div>
                  <span className="text-slate-400 font-bold">to</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-medium">Close:</span>
                    <input
                      type="time"
                      value={day.closeTime}
                      onChange={(e) => handleTimeChange(idx, 'closeTime', e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-mono"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 font-medium italic">
                  Closed all day
                </div>
              )}

              <div className="text-right text-xs text-slate-500 min-w-[80px]">
                {day.isOpen ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-medium">
                    Open
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-600 bg-slate-200 px-2 py-0.5 rounded font-medium">
                    Closed
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
