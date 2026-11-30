import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Plus,
  Trash2,
  Calendar,
  Clock,
  Wrench,
  CloudRain,
  Trophy,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCw,
  Search,
  Filter,
  Users,
  PoundSterling,
  Building2,
  Info,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';
import { CourtBlockDto, CourtBlockResponseDto } from '@sportsapp/shared';

const REASONS = [
  { value: 'maintenance', label: 'Facility Maintenance', icon: Wrench, color: 'text-amber-700 bg-amber-50 border-amber-200' },
  { value: 'weather_or_leak', label: 'Weather or Roof Leak', icon: CloudRain, color: 'text-blue-700 bg-blue-50 border-blue-200' },
  { value: 'club_event', label: 'Club Tournament / Event', icon: Trophy, color: 'text-purple-700 bg-purple-50 border-purple-200' },
  { value: 'mycourts', label: 'MyCourts / External Block', icon: ShieldAlert, color: 'text-orange-700 bg-orange-50 border-orange-200' },
  { value: 'other', label: 'Other Operational Closure', icon: Ban, color: 'text-slate-700 bg-slate-50 border-slate-200' },
];

export const A05BlocksClosures: React.FC = () => {
  const clubId = getCurrentClubId();
  const queryClient = useQueryClient();

  // Search & Filter state
  const [selectedCourtFilter, setSelectedCourtFilter] = useState<string>('all');
  const [selectedReasonFilter, setSelectedReasonFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [isNewBlockOpen, setIsNewBlockOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [blockToDelete, setBlockToDelete] = useState<CourtBlockDto | null>(null);

  // Form state
  const [allCourtsSelected, setAllCourtsSelected] = useState(false);
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().split('T')[0];
  });
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('12:00');
  const [reason, setReason] = useState<string>('maintenance');
  const [note, setNote] = useState<string>('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringWeeks, setRecurringWeeks] = useState<number>(4);

  // Preview Result State
  const [previewResult, setPreviewResult] = useState<CourtBlockResponseDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch Facilities
  const { data: facilities } = useQuery({
    queryKey: ['facilities', clubId],
    queryFn: () => api.getFacilities(clubId),
  });

  // Fetch Blocks
  const {
    data: blocks,
    isLoading,
    refetch,
  } = useQuery<CourtBlockDto[]>({
    queryKey: ['courtBlocks', clubId],
    queryFn: () => api.getBlocks(clubId),
  });

  const courtList = facilities || [
    { id: 'court_1', name: 'Court 1' },
    { id: 'court_2', name: 'Court 2' },
    { id: 'court_3', name: 'Court 3' },
    { id: 'court_4', name: 'Court 4' },
    { id: 'court_5', name: 'Court 5' },
    { id: 'court_6', name: 'Court 6' },
  ];

  // Helper to build UTC ISO string
  const buildIsoTimestamps = () => {
    const startsAt = new Date(`${startDate}T${startTime}:00`).toISOString();
    const endsAt = new Date(`${startDate}T${endTime}:00`).toISOString();
    return { startsAt, endsAt };
  };

  // Preview Mutation
  const previewMutation = useMutation({
    mutationFn: () => {
      const { startsAt, endsAt } = buildIsoTimestamps();
      const targetFacilities = allCourtsSelected
        ? courtList.map((f: any) => f.id)
        : selectedFacilityIds;

      return api.previewBlock(clubId, {
        facilityId: targetFacilities[0] || courtList[0].id,
        facilityIds: targetFacilities,
        startsAt,
        endsAt,
        reason,
        note,
        recurrenceRule: isRecurring ? `FREQ=WEEKLY;COUNT=${recurringWeeks}` : undefined,
      });
    },
    onSuccess: (data) => {
      setPreviewResult(data);
      setIsPreviewOpen(true);
    },
    onError: (err: any) => {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to calculate block preview impact.',
      });
    },
  });

  // Create Block Mutation
  const createBlockMutation = useMutation({
    mutationFn: () => {
      const { startsAt, endsAt } = buildIsoTimestamps();
      const targetFacilities = allCourtsSelected
        ? courtList.map((f: any) => f.id)
        : selectedFacilityIds;

      return api.createBlock(clubId, {
        facilityId: targetFacilities[0] || courtList[0].id,
        facilityIds: targetFacilities,
        startsAt,
        endsAt,
        reason,
        note,
        preview: false,
        recurrenceRule: isRecurring ? `FREQ=WEEKLY;COUNT=${recurringWeeks}` : undefined,
      });
    },
    onSuccess: (data) => {
      setIsPreviewOpen(false);
      setIsNewBlockOpen(false);
      resetForm();
      const affectedCount = data.affectedBookings?.length || data.affectedCount || 0;
      setFeedback({
        type: 'success',
        message: `Court block successfully created.${
          affectedCount > 0
            ? ` ${affectedCount} overlapping booking(s) cancelled with 100% refund.`
            : ''
        }`,
      });
      queryClient.invalidateQueries({ queryKey: ['courtBlocks', clubId] });
      queryClient.invalidateQueries({ queryKey: ['daySheet'] });
      refetch();
    },
    onError: (err: any) => {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to create court block.',
      });
    },
  });

  // Delete Block Mutation
  const deleteBlockMutation = useMutation({
    mutationFn: (blockId: string) => api.deleteBlock(clubId, blockId),
    onSuccess: () => {
      setBlockToDelete(null);
      setFeedback({
        type: 'success',
        message: 'Court block removed successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['courtBlocks', clubId] });
      queryClient.invalidateQueries({ queryKey: ['daySheet'] });
      refetch();
    },
    onError: (err: any) => {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to delete block.',
      });
    },
  });

  const resetForm = () => {
    setSelectedFacilityIds([]);
    setAllCourtsSelected(false);
    setReason('maintenance');
    setNote('');
    setIsRecurring(false);
    setRecurringWeeks(4);
    setPreviewResult(null);
  };

  const handleCourtToggle = (courtId: string) => {
    if (selectedFacilityIds.includes(courtId)) {
      setSelectedFacilityIds(selectedFacilityIds.filter((id) => id !== courtId));
      setAllCourtsSelected(false);
    } else {
      const next = [...selectedFacilityIds, courtId];
      setSelectedFacilityIds(next);
      if (next.length === courtList.length) {
        setAllCourtsSelected(true);
      }
    }
  };

  const handleAllCourtsToggle = () => {
    if (allCourtsSelected) {
      setAllCourtsSelected(false);
      setSelectedFacilityIds([]);
    } else {
      setAllCourtsSelected(true);
      setSelectedFacilityIds(courtList.map((f: any) => f.id));
    }
  };

  // Filtered blocks
  const filteredBlocks = useMemo(() => {
    if (!blocks) return [];
    return blocks.filter((b) => {
      const matchesCourt =
        selectedCourtFilter === 'all' || b.facilityId === selectedCourtFilter;
      const matchesReason =
        selectedReasonFilter === 'all' || b.reason === selectedReasonFilter;
      const matchesSearch =
        !searchQuery ||
        (b.note && b.note.toLowerCase().includes(searchQuery.toLowerCase())) ||
        b.reason.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCourt && matchesReason && matchesSearch;
    });
  }, [blocks, selectedCourtFilter, selectedReasonFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">A05 Blocks &amp; Closures</h1>
            <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-semibold">
              Court Outage Management
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Schedule single or recurring court maintenance with automated 100% refund cascade (R-CAN-2, G-11)
          </p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setIsNewBlockOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Court Block</span>
        </button>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCourtFilter}
              onChange={(e) => setSelectedCourtFilter(e.target.value)}
              className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Courts</option>
              {courtList.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedReasonFilter}
              onChange={(e) => setSelectedReasonFilter(e.target.value)}
              className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Reasons</option>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search notes or reason..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none w-full"
          />
        </div>
      </div>

      {/* Blocks Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
            <p className="text-xs">Loading active court blocks...</p>
          </div>
        ) : filteredBlocks.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Ban className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No Court Blocks Found</p>
            <p className="text-xs text-slate-400 mt-1">
              All courts are currently open for bookings and player matchmaking.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                <th className="p-3.5 pl-5">Court</th>
                <th className="p-3.5">Schedule</th>
                <th className="p-3.5">Reason</th>
                <th className="p-3.5">Note / Description</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredBlocks.map((block) => {
                const courtName =
                  courtList.find((c: any) => c.id === block.facilityId)?.name ||
                  `Court ${block.facilityId?.slice(-3) || '1'}`;
                const reasonMeta =
                  REASONS.find((r) => r.value === block.reason) || REASONS[0];
                const ReasonIcon = reasonMeta.icon;

                return (
                  <tr key={block.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 pl-5 font-semibold text-slate-900">
                      {courtName}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-col">
                        <span className="font-medium text-slate-900">
                          {new Date(block.startsAt).toLocaleDateString('en-GB', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(block.startsAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          -{' '}
                          {new Date(block.endsAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${reasonMeta.color}`}
                      >
                        <ReasonIcon className="w-3 h-3 flex-shrink-0" />
                        <span>{reasonMeta.label}</span>
                      </span>
                    </td>
                    <td className="p-3.5 max-w-xs truncate text-slate-600">
                      {block.note || <span className="text-slate-400 italic">No notes</span>}
                    </td>
                    <td className="p-3.5">
                      {block.seriesId ? (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-200 font-medium">
                          <RotateCw className="w-3 h-3" />
                          Recurring (G-11)
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">Single Block</span>
                      )}
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <button
                        onClick={() => setBlockToDelete(block)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                        title="Delete court block"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* New Block Modal */}
      {isNewBlockOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div>
              <h3 className="text-base font-bold text-slate-900">Create Court Block</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Reserve courts for maintenance, weather closures, or club events
              </p>
            </div>

            {/* Court Selection */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-700">
                  Select Court(s)
                </label>
                <button
                  type="button"
                  onClick={handleAllCourtsToggle}
                  className="text-xs text-teal-600 hover:text-teal-700 font-medium"
                >
                  {allCourtsSelected ? 'Clear All' : 'Select All Courts'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {courtList.map((c: any) => {
                  const isChecked =
                    allCourtsSelected || selectedFacilityIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleCourtToggle(c.id)}
                      className={`p-2 rounded-lg border text-xs font-medium text-left flex items-center justify-between transition-colors ${
                        isChecked
                          ? 'bg-teal-50 border-teal-500 text-teal-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{c.name}</span>
                      {isChecked && <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date & Time Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Reason Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Block
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Note */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Note / Description (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Annual floor varnishing, emergency roof repair"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Recurring Series Toggle (G-11) */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="rounded text-teal-600 focus:ring-teal-500 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Recurring Weekly Series (G-11)
                </span>
              </label>
              {isRecurring && (
                <div className="pt-2 pl-6 flex items-center gap-2 text-xs text-slate-600">
                  <span>Repeat for</span>
                  <select
                    value={recurringWeeks}
                    onChange={(e) => setRecurringWeeks(Number(e.target.value))}
                    className="p-1 rounded border border-slate-300 text-xs bg-white"
                  >
                    <option value={2}>2 weeks</option>
                    <option value={4}>4 weeks</option>
                    <option value={8}>8 weeks</option>
                    <option value={12}>12 weeks</option>
                  </select>
                  <span>on this day and time</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsNewBlockOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => previewMutation.mutate()}
                disabled={
                  (!allCourtsSelected && selectedFacilityIds.length === 0) ||
                  previewMutation.isPending
                }
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50 flex items-center gap-2"
              >
                {previewMutation.isPending && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Preview Impact</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Impact Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">
                Block Impact &amp; 100% Refund Confirmation
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Creating this block will automatically cancel any conflicting bookings under rule{' '}
                <strong>R-CAN-2</strong> and issue immediate 100% Stripe refunds.
              </p>
            </div>

            {/* Impact Metric Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-[11px] text-slate-500">Affected Bookings</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">
                  {previewResult?.affectedBookings?.length || previewResult?.affectedCount || 0}
                </div>
              </div>
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200">
                <div className="text-[11px] text-rose-700 font-medium">Total Player Refunds</div>
                <div className="text-xl font-bold text-rose-900 mt-0.5 font-mono">
                  £{((previewResult?.totalRefundPence || 0) / 100).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Affected Bookings List */}
            {previewResult?.affectedBookings && previewResult.affectedBookings.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Affected Players:</div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {previewResult.affectedBookings.map((b) => (
                    <div
                      key={b.id}
                      className="p-2.5 text-xs flex items-center justify-between bg-white"
                    >
                      <div>
                        <div className="font-semibold text-slate-800">
                          {b.userName || `Player ${b.userId?.slice(0, 6) || b.id.slice(0, 6)}`}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {b.startsAt ? new Date(b.startsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Scheduled'}
                        </div>
                      </div>
                      <div className="font-mono text-rose-600 font-semibold">
                        £{((b.refundPence || b.courtFeePence || 0) / 100).toFixed(2)} refund
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={() => createBlockMutation.mutate()}
                disabled={createBlockMutation.isPending}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 flex items-center gap-2"
              >
                {createBlockMutation.isPending && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Confirm &amp; Create Block</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {blockToDelete && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Remove Court Block?</h3>
            <p className="text-xs text-slate-600">
              This will reopen the court for booking during this time slot.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setBlockToDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteBlockMutation.mutate(blockToDelete.id)}
                disabled={deleteBlockMutation.isPending}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                Remove Block
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
