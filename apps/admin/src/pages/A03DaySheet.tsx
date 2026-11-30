import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Plus,
  Users,
  ShieldAlert,
  Wrench,
  CloudRain,
  Radio,
  ExternalLink,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';
import { A04BookingDetailSlideOver } from './A04BookingDetailSlideOver';
import { DaySheetResponseDto, DaySheetSlotDto } from '@sportsapp/shared';

// Helper to check if a date string is the UK Autumn DST transition day (last Sunday of October)
function isUkAutumnDstSunday(dateStr: string): boolean {
  try {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return false;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // 0-indexed
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    // Month is October (9), day of week is Sunday (0), day of month >= 25
    return month === 9 && d.getDay() === 0 && day >= 25;
  } catch {
    return false;
  }
}

// Format local date YYYY-MM-DD
function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const A03DaySheet: React.FC = () => {
  const clubId = getCurrentClubId();
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateString(new Date()));
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [isSlideOverOpen, setIsSlideOverOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Update current time every minute for "Now" line
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const todayStr = useMemo(() => toDateString(new Date()), []);
  const isViewingToday = selectedDate === todayStr;

  // 30s auto-polling via React Query refetchInterval: 30000 (Spec §5.2 A03)
  const {
    data: daySheet,
    isLoading,
    isRefetching,
    refetch,
    dataUpdatedAt,
  } = useQuery<DaySheetResponseDto>({
    queryKey: ['daySheet', clubId, selectedDate],
    queryFn: () => api.getDaySheet(clubId, selectedDate),
    refetchInterval: 30000,
  });

  // Fallback courts if daySheet doesn't have courts
  const { data: facilities } = useQuery({
    queryKey: ['facilities', clubId],
    queryFn: () => api.getFacilities(clubId),
  });

  const courts = useMemo(() => {
    if (daySheet?.courts && daySheet.courts.length > 0) {
      return daySheet.courts;
    }
    if (facilities && facilities.length > 0) {
      return facilities.map((f: any) => ({
        id: f.id,
        name: f.name,
        number: f.courtNumber,
        sportId: 'sport_badminton',
        isActive: f.isActive ?? true,
      }));
    }
    // WRFC Default Courts
    return [
      { id: 'court_1', name: 'Court 1', number: 1 },
      { id: 'court_2', name: 'Court 2', number: 2 },
      { id: 'court_3', name: 'Court 3', number: 3 },
      { id: 'court_4', name: 'Court 4', number: 4 },
      { id: 'court_5', name: 'Court 5', number: 5 },
      { id: 'court_6', name: 'Court 6', number: 6 },
    ];
  }, [daySheet?.courts, facilities]);

  // Determine if DST dual-row is required (R-TIME-1..4)
  const isDstAmbiguous = Boolean(
    daySheet?.isDstAmbiguous || isUkAutumnDstSunday(selectedDate)
  );

  // Build time rows
  const timeRows = useMemo(() => {
    const baseHours: Array<{ label: string; startHour: number; isDstDuplicate?: boolean; dstLabel?: string }> = [];

    // Standard club hours 07:00 to 22:00
    for (let h = 7; h <= 22; h++) {
      const timeStr = `${String(h).padStart(2, '0')}:00`;

      if (h === 1 && isDstAmbiguous) {
        // Autumn fallback: 01:00 happens twice! First BST, then GMT
        baseHours.push({ label: '01:00 BST', startHour: 1, isDstDuplicate: false, dstLabel: 'BST' });
        baseHours.push({ label: '01:00 GMT', startHour: 1, isDstDuplicate: true, dstLabel: 'GMT' });
      } else {
        baseHours.push({ label: timeStr, startHour: h });
      }
    }

    return baseHours;
  }, [isDstAmbiguous]);

  // Navigation handlers
  const handlePrevDay = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const date = new Date(y, m - 1, d - 1);
    setSelectedDate(toDateString(date));
  };

  const handleNextDay = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const date = new Date(y, m - 1, d + 1);
    setSelectedDate(toDateString(date));
  };

  const handleToday = () => {
    setSelectedDate(todayStr);
  };

  const handleSlotClick = (slot: DaySheetSlotDto | undefined) => {
    if (!slot) return;
    if (slot.bookingId) {
      setSelectedBookingId(slot.bookingId);
      setIsSlideOverOpen(true);
    }
  };

  // Find slot for a given court and time row
  const getSlotForCell = (courtId: string, timeRow: { label: string; startHour: number; dstLabel?: string }) => {
    if (!daySheet?.slots) return undefined;

    return daySheet.slots.find((s) => {
      const matchesCourt = s.courtId === courtId || s.facilityId === courtId;
      if (!matchesCourt) return false;

      // If DST label is set (e.g. BST vs GMT)
      if (timeRow.dstLabel && s.dstLabel) {
        return s.dstLabel === timeRow.dstLabel;
      }

      // Check start time hour
      const slotStart = new Date(s.startsAt);
      const slotHour = slotStart.getUTCHours(); // or local hours depending on API
      const localHour = slotStart.getHours();

      const timeRowHourStr = timeRow.label.slice(0, 2);
      const slotStartStr = `${String(localHour).padStart(2, '0')}:00`;
      const slotStartsAtStr = s.startsAt.includes('T') ? s.startsAt.split('T')[1].slice(0, 5) : '';

      return (
        s.localLabel?.startsWith(timeRowHourStr) ||
        slotStartsAtStr.startsWith(timeRowHourStr) ||
        localHour === timeRow.startHour ||
        slotHour === timeRow.startHour
      );
    });
  };

  // Compute Now Line vertical position (approximate % or row highlight)
  const currentHour = currentTime.getHours();
  const currentMinute = currentTime.getMinutes();

  return (
    <div className="space-y-6">
      {/* Top Header & Day Sheet Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">A03 Day Sheet</h1>
            <span className="text-xs font-mono bg-teal-50 text-teal-700 px-2.5 py-0.5 rounded-full border border-teal-200 font-semibold">
              Court Schedule Grid
            </span>
            {isDstAmbiguous && (
              <span className="text-xs bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-semibold border border-amber-300 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Autumn Fallback DST Active (Dual 01:00 Rows)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time multi-court schedule with live 30s auto-refresh and instant booking slide-over
          </p>
        </div>

        {/* Date Selector & Auto-Refresh Indicator */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Live Sync Status */}
          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <Radio className={`w-3.5 h-3.5 ${isRefetching ? 'text-amber-500 animate-spin' : 'text-emerald-500 animate-pulse'}`} />
            <span className="font-mono">
              30s Live Sync
            </span>
            <button
              onClick={() => refetch()}
              className="ml-1 p-1 hover:text-slate-800 rounded transition-colors"
              title="Refresh schedule now"
            >
              <RefreshCw className={`w-3 h-3 ${isRefetching ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Date Picker Controls */}
          <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden">
            <button
              onClick={handlePrevDay}
              className="p-2 text-slate-600 hover:bg-slate-100 border-r border-slate-200 transition-colors"
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 px-3 py-1.5">
              <CalendarIcon className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
              />
            </div>

            <button
              onClick={handleNextDay}
              className="p-2 text-slate-600 hover:bg-slate-100 border-l border-slate-200 transition-colors"
              title="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={handleToday}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              isViewingToday
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Today
          </button>
        </div>
      </div>

      {/* Legend & Summary Bar */}
      <div className="bg-white px-5 py-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between text-xs text-slate-600 gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-5">
          <span className="font-semibold text-slate-800">Legend:</span>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300"></span>
            <span>Available / Free</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-teal-50 border border-teal-500"></span>
            <span className="font-medium text-teal-900">Rally Booking</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-teal-50/60 border-2 border-dashed border-teal-500"></span>
            <span className="font-medium text-teal-900">Open Game (Matchmaking)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-slate-200 border border-slate-400"></span>
            <span>Club Block</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-amber-100 border border-amber-400 text-amber-900"></span>
            <span>MyCourts / External Block</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400">
          Last updated: {new Date(dataUpdatedAt).toLocaleTimeString('en-GB')}
        </div>
      </div>

      {/* Day Sheet Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse select-none min-w-[760px]">
            {/* Table Header: Court Columns */}
            <thead>
              <tr className="bg-slate-900 text-white text-xs border-b border-slate-800">
                <th className="w-24 p-3.5 text-left font-mono font-medium text-slate-400 sticky left-0 bg-slate-900 z-10 border-r border-slate-800">
                  Time
                </th>
                {courts.map((court) => (
                  <th
                    key={court.id}
                    className="p-3.5 text-center font-semibold text-slate-100 border-r border-slate-800 last:border-r-0"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{court.name}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            {/* Table Body: Time Rows */}
            <tbody className="divide-y divide-slate-100 text-xs">
              {timeRows.map((timeRow, rowIdx) => {
                const isCurrentHour =
                  isViewingToday && currentHour === timeRow.startHour && !timeRow.isDstDuplicate;

                return (
                  <tr
                    key={`${timeRow.label}-${rowIdx}`}
                    className={`relative group ${
                      timeRow.isDstDuplicate ? 'bg-amber-50/30' : 'hover:bg-slate-50/50'
                    }`}
                  >
                    {/* Time Label Column */}
                    <td className="p-3 font-mono font-semibold text-slate-600 bg-slate-50/80 sticky left-0 z-10 border-r border-slate-200 whitespace-nowrap">
                      <div className="flex items-center justify-between">
                        <span>{timeRow.label}</span>
                        {timeRow.dstLabel && (
                          <span
                            className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase ${
                              timeRow.dstLabel === 'BST'
                                ? 'bg-amber-200 text-amber-900'
                                : 'bg-blue-200 text-blue-900'
                            }`}
                          >
                            {timeRow.dstLabel}
                          </span>
                        )}
                      </div>

                      {/* Red Now indicator badge if current hour */}
                      {isCurrentHour && (
                        <div className="text-[10px] text-rose-600 font-bold flex items-center gap-1 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping"></span>
                          <span>NOW</span>
                        </div>
                      )}
                    </td>

                    {/* Court Cells */}
                    {courts.map((court) => {
                      const slot = getSlotForCell(court.id, timeRow);

                      // Cell rendering by slot type
                      return (
                        <td
                          key={`${court.id}-${timeRow.label}`}
                          className="p-1.5 border-r border-slate-100 last:border-r-0 h-16 min-w-[120px] align-top relative"
                        >
                          {/* Red Now Line across cells if viewing today */}
                          {isCurrentHour && (
                            <div
                              className="absolute left-0 right-0 border-t-2 border-rose-500 z-2 pointer-events-none"
                              style={{
                                top: `${(currentMinute / 60) * 100}%`,
                              }}
                            />
                          )}

                          {slot ? (
                            slot.status === 'booking' ||
                            slot.status === 'booked' ||
                            slot.bookingId ? (
                              slot.gameId || slot.gameFormat ? (
                                /* Open Game Cell */
                                <div
                                  onClick={() => handleSlotClick(slot)}
                                  className="h-full w-full p-2 rounded-xl bg-teal-50/80 border-2 border-dashed border-teal-500 text-teal-950 flex flex-col justify-between cursor-pointer hover:bg-teal-100/90 transition-all shadow-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold truncate text-[11px]">
                                      {slot.bookerName || 'Rally Player'}
                                    </span>
                                    <span className="text-[10px] bg-teal-600 text-white font-mono px-1.5 py-0.5 rounded font-bold">
                                      {slot.participantsCount || 3}/
                                      {slot.maxPlayers || (slot.gameFormat === 'singles' ? 2 : 4)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-teal-700 font-medium">
                                    <span className="capitalize">
                                      {slot.gameFormat || 'Doubles'}
                                    </span>
                                    {slot.pricePence ? (
                                      <span className="font-mono">
                                        £{(slot.pricePence / 100).toFixed(2)}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              ) : (
                                /* Confirmed Booking Cell */
                                <div
                                  onClick={() => handleSlotClick(slot)}
                                  className="h-full w-full p-2 rounded-xl bg-teal-50 border border-teal-500 text-teal-900 flex flex-col justify-between cursor-pointer hover:bg-teal-100 transition-all shadow-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold truncate text-[11px]">
                                      {slot.bookerName || 'Rally Booking'}
                                    </span>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-teal-700 font-medium">
                                    <span>Standard</span>
                                    {slot.pricePence ? (
                                      <span className="font-mono font-semibold">
                                        £{(slot.pricePence / 100).toFixed(2)}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              )
                            ) : slot.status === 'block' || slot.status === 'blocked' ? (
                              /* Club Block Cell */
                              <div className="h-full w-full p-2 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 flex flex-col justify-between shadow-xs">
                                <div className="flex items-center gap-1.5 text-slate-800 font-semibold text-[11px]">
                                  <Wrench className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                                  <span className="truncate">
                                    {slot.title || 'Club Maintenance'}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-500 capitalize">
                                  Blocked by Club
                                </span>
                              </div>
                            ) : slot.status === 'external_block' ? (
                              /* MyCourts / External Block */
                              <div className="h-full w-full p-2 rounded-xl bg-amber-50 border border-amber-400 text-amber-900 flex flex-col justify-between shadow-xs">
                                <div className="flex items-center gap-1 font-semibold text-[11px]">
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                                  <span className="truncate">
                                    {slot.title || 'MyCourts Sync'}
                                  </span>
                                </div>
                                <span className="text-[10px] text-amber-700 font-medium">
                                  External Block
                                </span>
                              </div>
                            ) : (
                              /* Available / Free Slot */
                              <div className="h-full w-full rounded-xl border border-dashed border-slate-200 hover:border-teal-400 hover:bg-teal-50/30 flex items-center justify-center text-slate-300 hover:text-teal-600 transition-colors group/cell cursor-pointer">
                                <span className="text-[11px] font-medium opacity-0 group-hover/cell:opacity-100 flex items-center gap-1">
                                  <Plus className="w-3 h-3" />
                                  Available
                                </span>
                              </div>
                            )
                          ) : (
                            /* Default Empty / Free Slot */
                            <div className="h-full w-full rounded-xl border border-dashed border-slate-200 hover:border-teal-400 hover:bg-teal-50/30 flex items-center justify-center text-slate-300 hover:text-teal-600 transition-colors group/cell cursor-pointer">
                              <span className="text-[11px] font-medium opacity-0 group-hover/cell:opacity-100 flex items-center gap-1">
                                <Plus className="w-3 h-3" />
                                Available
                              </span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* A04 Booking Detail Slide-Over */}
      <A04BookingDetailSlideOver
        isOpen={isSlideOverOpen}
        onClose={() => {
          setIsSlideOverOpen(false);
          setSelectedBookingId(null);
        }}
        bookingId={selectedBookingId}
        onBookingUpdated={() => {
          refetch();
        }}
        allCourts={courts}
      />
    </div>
  );
};
