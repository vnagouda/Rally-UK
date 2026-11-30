import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Mail, AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import { api, setClubSession } from '../lib/api';

export const A01StaffLogin: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('manager@wrfc.co.uk');
  const [password, setPassword] = useState('Password123!');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await api.login({
        email,
        password,
        totpCode: totpCode.trim() || undefined,
      });

      setClubSession({
        token: res.accessToken,
        clubId: res.staffAccount.clubId,
        staffAccount: res.staffAccount,
      });

      navigate('/courts');
    } catch (err: any) {
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);

      if (err.code === 'ACCOUNT_LOCKED' || newAttempts >= 10) {
        setError(
          'Account locked due to 10 repeated failed attempts. Please contact platform administration or wait 15 minutes.'
        );
      } else {
        setError(
          err.message || 'Authentication failed. Please verify credentials and TOTP code.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoFill = (role: 'manager' | 'staff') => {
    if (role === 'manager') {
      setEmail('manager@wrfc.co.uk');
      setPassword('Password123!');
      // Calculate or suggest TOTP, or leave empty to trigger TOTP requirement
      setTotpCode('');
    } else {
      setEmail('staff@wrfc.co.uk');
      setPassword('Password123!');
      setTotpCode('');
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-slate-950 p-8 text-center text-white relative">
          <img
            src="/brand/logo-icon-color-dark.png"
            alt="Rally"
            className="w-12 h-12 mx-auto mb-3 object-contain"
          />
          <h2 className="text-2xl font-bold tracking-tight">Rally Club Portal</h2>
          <p className="text-slate-400 text-xs mt-1">Staff Authentication (Spec A01)</p>
          <span className="absolute top-4 right-4 bg-teal-900/60 text-teal-300 text-[10px] font-mono px-2 py-0.5 rounded border border-teal-700/50">
            A01
          </span>
        </div>

        {/* Security Warning */}
        <div className="bg-amber-50 px-6 py-3 border-b border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Security Policy (Spec §9.2):</span> Staff sessions last 12 hours. 10 consecutive authentication failures trigger an automatic 15-minute account lockout.
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@wrfc.co.uk"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                TOTP 2FA Code
              </label>
              <span className="text-[11px] text-teal-600 font-medium">
                Mandatory for Managers
              </span>
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                pattern="[0-9]*"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit authenticator code"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-colors"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              WRFC Seed TOTP: Enter current code from authenticator app or leaving empty will test staff role.
            </p>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow hover:shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isLoading ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <span>Sign In to Dashboard</span>
            )}
          </button>

          {/* Quick Credential Helpers */}
          <div className="pt-4 border-t border-slate-100">
            <div className="text-[11px] text-slate-500 text-center font-medium mb-2">
              Development Quick-Fill Credentials:
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleDemoFill('manager')}
                className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-left"
              >
                <div className="font-semibold text-slate-800">WRFC Manager</div>
                <div className="text-[10px] text-slate-500 font-mono">manager@wrfc.co.uk</div>
              </button>
              <button
                type="button"
                onClick={() => handleDemoFill('staff')}
                className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-left"
              >
                <div className="font-semibold text-slate-800">WRFC Reception</div>
                <div className="text-[10px] text-slate-500 font-mono">staff@wrfc.co.uk</div>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
