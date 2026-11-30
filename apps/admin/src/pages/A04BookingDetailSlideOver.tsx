import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  X,
  User,
  Mail,
  Phone,
  CreditCard,
  ArrowRightLeft,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Copy,
  Check,
  Loader2,
  Users,
  PoundSterling,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';
import { BookingDetailResponseDto } from '@sportsapp/shared';

interface A04BookingDetailSlideOverProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string | null;
  onBookingUpdated?: () => void;
  allCourts?: Array<{ id: string; name: string }>;
}

export const A04BookingDetailSlideOver: React.FC<A04BookingDetailSlideOverProps> = ({
  isOpen,
  onClose,
  bookingId,
  onBookingUpdated,
  allCourts = [],
}) => {
  const clubId = getCurrentClubId();
  const queryClient = useQueryClient();

  // Dialog & Form states
  const [copiedId, setCopiedId] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [targetFacilityId, setTargetFacilityId] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Fetch Booking Details
  const {
    data: booking,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<BookingDetailResponseDto>({
    queryKey: ['bookingDetail', clubId, bookingId],
    queryFn: () => api.getBookingDetail(clubId, bookingId!),
    enabled: isOpen && !!bookingId,
  });

  // Fetch Facilities for court move
  const { data: facilities } = useQuery({
    queryKey: ['facilities', clubId],
    queryFn: () => api.getFacilities(clubId),
    enabled: isOpen && !!bookingId,
  });

  const availableFacilities = facilities || allCourts;

  // Mutation: Cancel Booking (R-CAN-2)
  const cancelMutation = useMutation({
    mutationFn: (reason: string) =>
      api.cancelBookingByClub(clubId, bookingId!, reason),
    onSuccess: (data) => {
      setShowCancelModal(false);
      setCancelReason('');
      setActionFeedback({
        type: 'success',
        message: `Booking cancelled successfully. 100% refund of £${(
          (data.refundPence || booking?.totalAmountPence || 0) / 100
        ).toFixed(2)} processed.`,
      });
      queryClient.invalidateQueries({ queryKey: ['daySheet'] });
      queryClient.invalidateQueries({ queryKey: ['bookingDetail', clubId, bookingId] });
      refetch();
      if (onBookingUpdated) onBookingUpdated();
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        message: err.message || 'Failed to cancel booking',
      });
    },
  });

  // Mutation: Move Court (R-CAN-3)
  const moveMutation = useMutation({
    mutationFn: (newFacilityId: string) =>
      api.moveBookingCourt(clubId, bookingId!, newFacilityId),
    onSuccess: () => {
      setShowMoveModal(false);
      setTargetFacilityId('');
      setActionFeedback({
        type: 'success',
        message: 'Booking successfully moved to the new court.',
      });
      queryClient.invalidateQueries({ queryKey: ['daySheet'] });
      queryClient.invalidateQueries({ queryKey: ['bookingDetail', clubId, bookingId] });
      refetch();
      if (onBookingUpdated) onBookingUpdated();
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        message: err.message || 'Failed to move booking to target court.',
      });
    },
  });

  // Mutation: Mark Attendance (R-NOSHOW-1)
  const attendanceMutation = useMutation({
    mutationFn: (status: 'attended' | 'no_show') =>
      api.markAttendance(clubId, bookingId!, status),
    onSuccess: (_, status) => {
      setActionFeedback({
        type: 'success',
        message: status === 'attended' ? 'Marked as Checked In / Attended.' : 'Marked as No-Show.',
      });
      queryClient.invalidateQueries({ queryKey: ['daySheet'] });
      queryClient.invalidateQueries({ queryKey: ['bookingDetail', clubId, bookingId] });
      refetch();
      if (onBookingUpdated) onBookingUpdated();
    },
    onError: (err: any) => {
      setActionFeedback({
        type: 'error',
        message: err.message || 'Failed to update attendance.',
      });
    },
  });

  if (!isOpen) return null;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const currentCourt =
    availableFacilities?.find((f: any) => f.id === booking?.facilityId) || {
      id: booking?.facilityId,
      name: `Court ${booking?.facilityId?.slice(-3) || '1'}`,
    };

  const isCancelled =
    booking?.status === 'cancelled_by_club' ||
    booking?.status === 'cancelled_by_user' ||
    (booking?.status as string) === 'cancelled';

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-xl bg-white shadow-2xl flex flex-col border-l border-slate-200">
          {/* Header */}
          <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-teal-400 bg-teal-950/80 px-2 py-0.5 rounded border border-teal-800">
                  A04 Booking Detail
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  #{bookingId?.slice(0, 10)}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white mt-1">Court Reservation</h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              aria-label="Close panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Feedback banner */}
          {actionFeedback && (
            <div
              className={`px-6 py-3 text-sm flex items-center justify-between ${
                actionFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-b border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {actionFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                )}
                <span>{actionFeedback.message}</span>
              </div>
              <button
                onClick={() => setActionFeedback(null)}
                className="text-slate-400 hover:text-slate-600 text-xs"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Loading / Error States */}
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 mb-3" />
              <p className="text-sm font-medium">Loading booking details...</p>
            </div>
          ) : isError || !booking ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500">
              <AlertTriangle className="w-10 h-10 text-rose-500 mb-3" />
              <p className="text-base font-semibold text-slate-800">Failed to load booking</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm text-center">
                {(error as any)?.message || 'The booking details could not be retrieved from the server.'}
              </p>
              <button
                onClick={() => refetch()}
                className="mt-4 px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800"
              >
                Retry
              </button>
            </div>
          ) : (
            /* Scrollable Content Body */
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Cancellation Banner if cancelled */}
              {isCancelled && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                  <div className="flex items-start gap-3">
                    <XCircle className="w-5 h-5 text-rose-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-semibold text-sm">
                        {booking.status === 'cancelled_by_club'
                          ? 'Cancelled by Club'
                          : 'Cancelled Booking'}
                      </h4>
                      <p className="text-xs text-rose-700 mt-0.5">
                        {booking.cancellationReason || 'No reason provided'}
                      </p>
                      {booking.refundAmountPence ? (
                        <p className="text-xs font-semibold text-rose-800 mt-1.5">
                          Total refunded: £{(booking.refundAmountPence / 100).toFixed(2)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {/* Court & Time Summary Card */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-teal-600" />
                    <span className="font-bold text-slate-900 text-base">
                      {currentCourt?.name || 'Court'}
                    </span>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-medium capitalize ${
                      booking.status === 'confirmed'
                        ? 'bg-teal-100 text-teal-800 border border-teal-200'
                        : booking.status === 'completed'
                        ? 'bg-blue-100 text-blue-800 border border-blue-200'
                        : isCancelled
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {booking.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <span>
                      {new Date(booking.startsAt).toLocaleDateString('en-GB', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <span>
                      {new Date(booking.startsAt).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })}{' '}
                      -{' '}
                      {new Date(booking.endsAt).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Booker Info */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Booker Information
                </h3>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-sm">
                        {booking.userId ? booking.userId.slice(0, 2).toUpperCase() : 'BK'}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {booking.game?.participants?.[0]?.user
                            ? `${booking.game.participants[0].user.firstName} ${booking.game.participants[0].user.lastName}`
                            : `Player ${booking.userId.slice(0, 8)}`}
                        </div>
                        <div className="text-xs text-slate-500">Booker / Host</div>
                      </div>
                    </div>
                    <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium border border-slate-200 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-teal-600" />
                      WRFC Member
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      <span className="truncate">player.{booking.userId.slice(0, 6)}@example.co.uk</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      <span>+44 7700 900{booking.userId.slice(-3)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Attendance & Front Desk Tracking (R-NOSHOW-1) */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Front Desk Attendance
                </h3>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      Court Check-in Status
                    </div>
                    <div className="text-xs text-slate-500">
                      Record player attendance or flag no-show (R-NOSHOW-1)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => attendanceMutation.mutate('attended')}
                      disabled={attendanceMutation.isPending || isCancelled}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Check In</span>
                    </button>
                    <button
                      onClick={() => attendanceMutation.mutate('no_show')}
                      disabled={attendanceMutation.isPending || isCancelled}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4 text-rose-600" />
                      <span>No-Show</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Participants & Game Details */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Participants {booking.game ? `(${booking.game.format || 'Doubles'})` : '(Single Court)'}
                  </h3>
                  {booking.game && (
                    <span className="text-xs text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 font-medium">
                      Open Game ({booking.game.status})
                    </span>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-xs divide-y divide-slate-100">
                  {booking.game?.participants && booking.game.participants.length > 0 ? (
                    booking.game.participants.map((p, idx) => (
                      <div key={p.id || idx} className="p-3 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center font-medium text-slate-700">
                            {p.user?.firstName ? p.user.firstName[0] : 'P'}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {p.user ? `${p.user.firstName} ${p.user.lastName}` : `Participant ${idx + 1}`}
                            </div>
                            <div className="text-[11px] text-slate-400 capitalize">{p.role}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {p.sharePence ? (
                            <span className="font-mono text-slate-600">
                              £{(p.sharePence / 100).toFixed(2)}
                            </span>
                          ) : null}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize ${
                              p.status === 'confirmed' || p.status === 'attended'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : p.status === 'no_show'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
                          B
                        </div>
                        <span className="font-semibold text-slate-800">
                          Primary Booker (Solo booking)
                        </span>
                      </div>
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-medium">
                        Confirmed
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment & Refund Timeline */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Payment &amp; Refund Ledger
                </h3>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Gross Court Fee:</span>
                    <span className="font-semibold text-slate-900 font-mono text-sm">
                      £{(booking.courtFeePence / 100).toFixed(2)}
                    </span>
                  </div>

                  {booking.stripePaymentIntentId && (
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                      <span className="text-slate-500">Stripe Payment Intent:</span>
                      <button
                        onClick={() => copyToClipboard(booking.stripePaymentIntentId!)}
                        className="flex items-center gap-1 font-mono text-teal-600 hover:text-teal-700 text-[11px]"
                      >
                        <span>{booking.stripePaymentIntentId.slice(0, 16)}...</span>
                        {copiedId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}

                  {/* Split Reimbursements timeline if game was opened */}
                  {booking.game?.participants && booking.game.participants.length > 1 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-700">
                        Joiner Split Reimbursements (Model A):
                      </div>
                      {booking.game.participants
                        .filter((p) => p.role === 'joiner' && p.status === 'confirmed')
                        .map((j, jIdx) => (
                          <div
                            key={jIdx}
                            className="flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 px-2 py-1 rounded"
                          >
                            <span>
                              Reimbursement from {j.user?.firstName || `Joiner ${jIdx + 1}`}
                            </span>
                            <span className="font-mono text-emerald-600 font-medium">
                              -£{((j.sharePence || 0) / 100).toFixed(2)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}

                  {booking.refundAmountPence ? (
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 text-rose-700 font-semibold">
                      <span>Total Refund Issued:</span>
                      <span className="font-mono">
                        £{(booking.refundAmountPence / 100).toFixed(2)}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Club Operations Action Buttons */}
              {!isCancelled && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Club Actions
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {/* Move Court (R-CAN-3) */}
                    <button
                      onClick={() => setShowMoveModal(true)}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 hover:border-slate-400 bg-white text-slate-700 hover:text-slate-900 text-xs font-semibold shadow-xs transition-colors"
                    >
                      <ArrowRightLeft className="w-4 h-4 text-teal-600" />
                      <span>Move Court</span>
                    </button>

                    {/* Cancel with 100% refund (R-CAN-2) */}
                    <button
                      onClick={() => setShowCancelModal(true)}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-rose-300 hover:border-rose-400 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold shadow-xs transition-colors"
                    >
                      <XCircle className="w-4 h-4 text-rose-600" />
                      <span>Cancel (100% Refund)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* R-CAN-2: Cancellation Warning Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Cancel Court Booking (100% Refund)
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Under rule <strong>R-CAN-2</strong>, cancellations executed by the club issue an{' '}
              <strong>automatic 100% refund</strong> (£
              {((booking?.totalAmountPence || 0) / 100).toFixed(2)}) back to the booker and
              full refunds to any joined players. This cannot be undone.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Club Cancellation
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Court 3 maintenance, roof leak, club event"
                rows={3}
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowCancelModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
              >
                Go Back
              </button>
              <button
                onClick={() => cancelMutation.mutate(cancelReason)}
                disabled={cancelMutation.isPending}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 flex items-center gap-2"
              >
                {cancelMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm &amp; Refund 100%</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* R-CAN-3: Move Court Modal */}
      {showMoveModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center mb-4">
              <ArrowRightLeft className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Move Booking to Another Court
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Under rule <strong>R-CAN-3</strong>, the club can move this booking to an available
              court at the exact same start and end time.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Destination Court
              </label>
              <select
                value={targetFacilityId}
                onChange={(e) => setTargetFacilityId(e.target.value)}
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
              >
                <option value="">-- Choose an available court --</option>
                {availableFacilities
                  ?.filter((f: any) => f.id !== booking?.facilityId)
                  .map((f: any) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowMoveModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={() => moveMutation.mutate(targetFacilityId)}
                disabled={!targetFacilityId || moveMutation.isPending}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50 flex items-center gap-2"
              >
                {moveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Move</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
