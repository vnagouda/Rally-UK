import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldAlert,
  Building2,
  Gavel,
  Sliders,
  History,
  AlertTriangle,
  CheckCircle2,
  Ban,
  Loader2,
  Percent,
} from 'lucide-react';
import { api } from '../lib/api';

type AdminTab = 'reports' | 'clubs' | 'sanctions' | 'flags' | 'audit';

export const A16PlatformAdmin: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('reports');

  // Sanctions form state
  const [targetUserId, setTargetUserId] = useState('usr_player_3');
  const [sanctionAction, setSanctionAction] = useState<'warn' | 'suspend' | 'ban'>('warn');
  const [sanctionDurationDays, setSanctionDurationDays] = useState(7);
  const [sanctionReason, setSanctionReason] = useState('');
  const [voidRatingId, setVoidRatingId] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const { data: reportsData, isLoading: loadingReports } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: () => api.getAdminReports(),
  });

  const { data: clubsData, isLoading: loadingClubs } = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => api.getAdminClubs(),
  });

  const { data: configData } = useQuery({
    queryKey: ['admin-config'],
    queryFn: () => api.getPlatformConfig(),
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => api.getAuditLogs(),
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      reportId,
      status,
      resolutionNote,
    }: {
      reportId: string;
      status: 'in_review' | 'actioned' | 'dismissed';
      resolutionNote?: string;
    }) => api.resolveAdminReport(reportId, { status, resolutionNote }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      setStatusFeedback('Report status updated and recorded in audit log.');
    },
  });

  const updateClubMutation = useMutation({
    mutationFn: ({
      clubId,
      status,
      platformFeeBps,
      platformFeeFixedPence,
    }: {
      clubId: string;
      status?: 'pending' | 'active' | 'suspended';
      platformFeeBps?: number;
      platformFeeFixedPence?: number;
    }) =>
      api.updateAdminClub(clubId, {
        status,
        platformFeeBps,
        platformFeeFixedPence,
        reason: 'Updated from A16 Platform Admin console',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-clubs'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      setStatusFeedback('Club fee / status updated and logged.');
    },
  });

  const sanctionMutation = useMutation({
    mutationFn: () =>
      api.sanctionUser(targetUserId.trim(), {
        action: sanctionAction,
        reason: sanctionReason.trim(),
        durationDays: sanctionAction === 'suspend' ? sanctionDurationDays : undefined,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      setStatusFeedback(
        `Applied ${sanctionAction} to ${targetUserId}. Cancelled bookings: ${res.cancelledBookings ?? 0}, refunded: £${(
          (res.totalRefundedPence ?? 0) / 100
        ).toFixed(2)}.`
      );
      setSanctionReason('');
    },
  });

  const voidRatingMutation = useMutation({
    mutationFn: () => api.voidRating(voidRatingId.trim(), voidReason.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      setStatusFeedback(`Rating ${voidRatingId} voided and Bayesian level recomputed.`);
      setVoidRatingId('');
      setVoidReason('');
    },
  });

  const toggleFlagMutation = useMutation({
    mutationFn: (patch: Record<string, any>) => api.updatePlatformConfig(patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-config'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
    },
  });

  const reports = reportsData?.reports ?? [];
  const clubs = clubsData?.clubs ?? [];
  const config = configData?.config ?? {};
  const auditLogs = auditData?.auditLogs ?? [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Platform Admin</h1>
            <span className="text-xs font-mono bg-rose-100 text-rose-800 px-2 py-0.5 rounded border border-rose-200">
              A16 · TOTP Enforced
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Moderation queue, safeguarding alerts, multi-club fee configuration, sanctions &amp; audit trail.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'reports', label: 'Moderation & Reports', icon: ShieldAlert },
            { id: 'clubs', label: 'Clubs & Fees', icon: Building2 },
            { id: 'sanctions', label: 'Sanctions & Voids', icon: Gavel },
            { id: 'flags', label: 'Feature Flags', icon: Sliders },
            { id: 'audit', label: 'Audit Log', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as AdminTab)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {statusFeedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{statusFeedback}</span>
          </div>
          <button
            onClick={() => setStatusFeedback(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Moderation Queue & Safeguarding Alerts */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Moderation &amp; Safeguarding Reports ({reports.length})
            </h2>
            <span className="text-xs text-slate-500">
              Underage / safeguarding alerts are sorted first with critical priority.
            </span>
          </div>
          {loadingReports ? (
            <div className="p-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
            </div>
          ) : reports.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No open moderation reports or automated R-RAT-5 alerts.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {reports.map((rep) => (
                <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {rep.priority === 'critical' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          CRITICAL SAFEGUARDING
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-mono">
                        {rep.category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      Target: {rep.targetUserId} · Reported by {rep.reporterId}
                    </p>
                    <p className="text-xs text-slate-600">{rep.text}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        resolveMutation.mutate({
                          reportId: rep.id,
                          status: 'actioned',
                          resolutionNote: 'Actioned by platform admin',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
                    >
                      Action
                    </button>
                    <button
                      onClick={() =>
                        resolveMutation.mutate({
                          reportId: rep.id,
                          status: 'dismissed',
                          resolutionNote: 'Dismissed after review',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Clubs & Platform Fees (ADR-0003) */}
      {activeTab === 'clubs' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-800">
              Registered Clubs &amp; Platform Fee Configuration (ADR-0003)
            </h2>
          </div>
          {loadingClubs ? (
            <div className="p-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {clubs.map((club) => (
                <div key={club.clubId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{club.name}</span>
                      <span className="text-xs font-mono text-slate-500">({club.clubId})</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          club.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {club.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-600">
                      <span className="flex items-center gap-1">
                        <Percent className="w-3 h-3" />
                        Fee: {club.platformFeeBps} bps + {club.platformFeeFixedPence}p fixed
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() =>
                        updateClubMutation.mutate({
                          clubId: club.clubId,
                          platformFeeBps: club.platformFeeBps === 0 ? 150 : 0,
                          platformFeeFixedPence: club.platformFeeFixedPence === 0 ? 20 : 0,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Toggle Pilot Fee (0 vs 1.5% + 20p)
                    </button>
                    <button
                      onClick={() =>
                        updateClubMutation.mutate({
                          clubId: club.clubId,
                          status: club.status === 'active' ? 'suspended' : 'active',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                    >
                      {club.status === 'active' ? 'Suspend Club' : 'Activate Club'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: User Sanctions & Rating Voids */}
      {activeTab === 'sanctions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Ban className="w-4 h-4 text-rose-600" />
              User Warning, Suspension &amp; Ban (R-BAN-1)
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target User ID
              </label>
              <input
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                placeholder="usr_player_3"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sanction Action
                </label>
                <select
                  value={sanctionAction}
                  onChange={(e) => setSanctionAction(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="warn">Warn</option>
                  <option value="suspend">Suspend (1–90 days)</option>
                  <option value="ban">Permanent Ban (R-BAN-1 Cascade)</option>
                </select>
              </div>
              {sanctionAction === 'suspend' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={sanctionDurationDays}
                    onChange={(e) => setSanctionDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mandatory Audit Reason
              </label>
              <textarea
                value={sanctionReason}
                onChange={(e) => setSanctionReason(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                placeholder="Reason recorded in immutable audit_log..."
              />
            </div>
            <button
              disabled={sanctionMutation.isPending || sanctionReason.trim().length < 3}
              onClick={() => sanctionMutation.mutate()}
              className="w-full py-2.5 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50"
            >
              Execute Sanction
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Void Malicious Peer Rating (R-RAT-10)</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rating ID
              </label>
              <input
                value={voidRatingId}
                onChange={(e) => setVoidRatingId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                placeholder="rat_..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Voiding
              </label>
              <input
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                placeholder="e.g. Retaliatory outlier rating after dispute"
              />
            </div>
            <button
              disabled={voidRatingMutation.isPending || !voidRatingId.trim()}
              onClick={() => voidRatingMutation.mutate()}
              className="w-full py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              Void Rating &amp; Recompute Bayesian Score
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: Feature Flags */}
      {activeTab === 'flags' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Remote Feature Flags &amp; Config</h2>
          <div className="divide-y divide-slate-100">
            {Object.entries(config).map(([k, v]) => (
              <div key={k} className="py-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-800">{k}</div>
                  <div className="text-xs font-mono text-slate-500">Current: {String(v)}</div>
                </div>
                {typeof v === 'boolean' && (
                  <button
                    onClick={() => toggleFlagMutation.mutate({ [k]: !v })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      v
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {v ? 'Enabled' : 'Disabled'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Immutable Audit Log */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-800">
              Append-Only Admin Audit Log ({auditLogs.length})
            </h2>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No administrative actions recorded in this session yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">{log.action}</span>
                    <span className="text-slate-500">{log.createdAt}</span>
                  </div>
                  <p className="text-slate-600">
                    Actor: <span className="font-mono">{log.actorId}</span> → {log.targetType}{' '}
                    <span className="font-mono">{log.targetId}</span>
                  </p>
                  {log.reason && <p className="text-slate-700 italic">“{log.reason}”</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
