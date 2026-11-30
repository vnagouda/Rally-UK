import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Trash2, ShieldCheck, Loader2 } from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

export const A14Staff: React.FC = () => {
  const clubId = getCurrentClubId();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<'club_staff' | 'club_manager'>('club_staff');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['club-staff', clubId],
    queryFn: () => api.getClubStaff(clubId),
  });

  const inviteMutation = useMutation({
    mutationFn: () => api.inviteClubStaff(clubId, { email, firstName, lastName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['club-staff', clubId] });
      setEmail('');
      setFirstName('');
      setLastName('');
      setErrorMsg(null);
    },
    onError: (err: any) => setErrorMsg(err.message || 'Could not invite staff member'),
  });

  const removeMutation = useMutation({
    mutationFn: (staffId: string) => api.removeClubStaff(clubId, staffId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['club-staff', clubId] });
    },
  });

  const staffList = data?.staff ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Club Staff Management</h1>
          <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
            A14
          </span>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Manage reception staff and club managers (managers require RFC 6238 TOTP 2FA on login).
        </p>
      </div>

      {/* Invite Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <UserPlus className="w-4 h-4 text-teal-600" />
          <span>Invite Staff Member</span>
        </div>
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            {errorMsg}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="frontdesk@wrfc.co.uk"
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First name"
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last name"
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as any)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          >
            <option value="club_staff">Receptionist (No TOTP)</option>
            <option value="club_manager">Club Manager (TOTP 2FA)</option>
          </select>
        </div>
        <button
          disabled={inviteMutation.isPending || !email.trim()}
          onClick={() => inviteMutation.mutate()}
          className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50"
        >
          Send Staff Invite
        </button>
      </div>

      {/* Staff Roster */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 text-sm font-bold text-slate-800">
          Active Staff Accounts ({staffList.length})
        </div>
        {isLoading ? (
          <div className="p-8 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {staffList.map((s: any) => (
              <div key={s.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm text-slate-900">
                    {s.firstName} {s.lastName}
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>{s.email}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                      <ShieldCheck className="w-3 h-3 text-teal-600" />
                      {s.role}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => removeMutation.mutate(s.id)}
                  className="p-2 text-slate-400 hover:text-rose-600"
                  title="Revoke staff access"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
