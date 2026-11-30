import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, BarChart3, PoundSterling, Loader2 } from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

export const A13Reports: React.FC = () => {
  const clubId = getCurrentClubId();

  const { data: summary, isLoading } = useQuery({
    queryKey: ['club-report-summary', clubId],
    queryFn: () => api.getClubReportSummary(clubId),
  });

  const handleDownloadCsv = async () => {
    const csv = await api.getClubReportCsv(clubId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rally-${clubId}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Utilisation &amp; Revenue Reports</h1>
            <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
              A13
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Court utilisation, direct-charge revenue, Split Model A reimbursements &amp; CSV export.
          </p>
        </div>

        <button
          onClick={() => void handleDownloadCsv()}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Download className="w-4 h-4" />
          Export CSV Ledger
        </button>
      </div>

      {isLoading || !summary ? (
        <div className="p-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Court Utilisation</span>
              <BarChart3 className="w-4 h-4 text-teal-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary.utilisationPct}%
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Across {summary.courtsCount} active courts
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Confirmed Bookings</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary.confirmedBookings}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Cancelled: {summary.cancelledBookings}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Gross Court Fees</span>
              <PoundSterling className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-700">
              £{(summary.grossRevenuePence / 100).toFixed(2)}
            </div>
            <div className="mt-1 text-xs text-slate-500">Direct Stripe Connect charges</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Net Club Revenue</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              £{(summary.netRevenuePence / 100).toFixed(2)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Refunded/Reimbursed: £{(summary.refundedPence / 100).toFixed(2)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
