import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, CheckCircle2, XCircle, Users, Loader2 } from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

export const A11Memberships: React.FC = () => {
  const clubId = getCurrentClubId();
  const queryClient = useQueryClient();
  const [csvText, setCsvText] = useState(
    'membershipNumber,surname,email,expiresAt\nWRFC-1001,Smith,david@wrfc.co.uk,2027-12-31T00:00:00.000Z'
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['club-memberships', clubId],
    queryFn: () => api.getClubMemberships(clubId),
  });

  const importMutation = useMutation({
    mutationFn: () => api.importClubMemberships(clubId, csvText),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['club-memberships', clubId] });
      setFeedback(
        `Imported ${res.importedCount} roster entries (${res.autoApprovedPending} pending requests auto-approved).`
      );
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      api.reviewClubMembership(clubId, id, decision),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['club-memberships', clubId] });
      setFeedback('Membership status updated.');
    },
  });

  const memberships = data?.memberships ?? [];
  const roster = data?.roster ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Club Memberships</h1>
            <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
              A11 · F22
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Import WRFC member rosters via CSV and review member link verification requests.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {/* CSV Upload Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Upload className="w-4 h-4 text-teal-600" />
          <span>CSV Roster Import (Auto-matches pending requests)</span>
        </div>
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={4}
          className="w-full p-3 border border-slate-200 rounded-lg font-mono text-xs"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Active roster entries stored: {roster.length}
          </span>
          <button
            disabled={importMutation.isPending}
            onClick={() => importMutation.mutate()}
            className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50"
          >
            Import CSV Roster
          </button>
        </div>
      </div>

      {/* Verification Queue */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-700" />
          <h2 className="text-sm font-bold text-slate-800">
            Member Link Requests ({memberships.length})
          </h2>
        </div>
        {isLoading ? (
          <div className="p-8 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
          </div>
        ) : memberships.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No member verification requests yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {memberships.map((m: any) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm text-slate-900">
                    {m.surname} · #{m.membershipNumber}
                  </div>
                  <div className="text-xs text-slate-500">
                    User: {m.userId} · Status:{' '}
                    <span className="font-semibold capitalize">{m.status}</span>
                  </div>
                </div>
                {m.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => reviewMutation.mutate({ id: m.id, decision: 'approve' })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      onClick={() => reviewMutation.mutate({ id: m.id, decision: 'reject' })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
