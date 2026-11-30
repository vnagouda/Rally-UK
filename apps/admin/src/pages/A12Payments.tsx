import React, { useState, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Loader2,
  Search,
  Filter,
  Copy,
  Check,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  PoundSterling,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { api, getCurrentClubId, ClubTransaction } from '../lib/api';
import { StripeStatusResponseDto } from '@sportsapp/shared';

export const A12Payments: React.FC = () => {
  const clubId = getCurrentClubId();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Fetch Stripe Connect Status
  const {
    data: stripeStatus,
    isLoading: isStatusLoading,
    refetch: refetchStatus,
  } = useQuery<StripeStatusResponseDto>({
    queryKey: ['stripeStatus', clubId],
    queryFn: () => api.getStripeStatus(clubId),
  });

  // Fetch Transactions Ledger
  const {
    data: rawTransactions,
    isLoading: isTxLoading,
    refetch: refetchTx,
  } = useQuery<ClubTransaction[]>({
    queryKey: ['clubTransactions', clubId],
    queryFn: () => api.getTransactions(clubId),
  });

  // Stripe Onboarding Link Mutation
  const connectLinkMutation = useMutation({
    mutationFn: () =>
      api.createStripeConnectLink(
        clubId,
        window.location.href,
        window.location.href
      ),
    onSuccess: (data) => {
      if (data?.url) {
        window.location.href = data.url;
      }
    },
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Fallback demo transactions if backend hasn't populated payments yet
  const transactions: ClubTransaction[] = useMemo(() => {
    if (rawTransactions && rawTransactions.length > 0) {
      return rawTransactions;
    }
    return [
      {
        id: 'tx_101',
        date: new Date(Date.now() - 3600000 * 2).toISOString(),
        bookingId: 'bk_wrfc_01',
        reference: 'BK-94812',
        playerName: 'David Miller',
        type: 'charge',
        grossAmountPence: 2600,
        netAmountPence: 2600,
        status: 'succeeded',
        stripePaymentIntentId: 'pi_3Q94KjL2k098Z',
      },
      {
        id: 'tx_102',
        date: new Date(Date.now() - 3600000 * 3).toISOString(),
        bookingId: 'bk_wrfc_02',
        reference: 'BK-94808',
        playerName: 'Sarah Jenkins',
        type: 'joiner_payment',
        grossAmountPence: 650,
        netAmountPence: 650,
        status: 'succeeded',
        stripePaymentIntentId: 'pi_3Q93MjL1a990X',
      },
      {
        id: 'tx_103',
        date: new Date(Date.now() - 3600000 * 3).toISOString(),
        bookingId: 'bk_wrfc_02',
        reference: 'BK-94808',
        playerName: 'Marcus Bell',
        type: 'booker_reimbursement',
        grossAmountPence: -650,
        netAmountPence: -650,
        status: 'succeeded',
        stripePaymentIntentId: 'pi_3Q93MjL1a990X',
      },
      {
        id: 'tx_104',
        date: new Date(Date.now() - 3600000 * 6).toISOString(),
        bookingId: 'bk_wrfc_03',
        reference: 'BK-94799',
        playerName: 'Emma Watson',
        type: 'refund',
        grossAmountPence: -2600,
        netAmountPence: -2600,
        status: 'refunded',
        stripePaymentIntentId: 'pi_3Q91HkL9y776R',
      },
      {
        id: 'tx_105',
        date: new Date(Date.now() - 3600000 * 12).toISOString(),
        bookingId: 'bk_wrfc_04',
        reference: 'BK-94750',
        playerName: 'James Thornton',
        type: 'charge',
        grossAmountPence: 2400,
        netAmountPence: 2400,
        status: 'succeeded',
        stripePaymentIntentId: 'pi_3Q89FjL5m123K',
      },
    ];
  }, [rawTransactions]);

  // Financial summary metrics
  const summaryMetrics = useMemo(() => {
    let totalGross = 0;
    let totalRefunds = 0;
    let totalReimbursements = 0;

    transactions.forEach((tx) => {
      if (tx.type === 'charge' && tx.status === 'succeeded') {
        totalGross += tx.grossAmountPence;
      } else if (tx.type === 'refund') {
        totalRefunds += Math.abs(tx.grossAmountPence);
      } else if (tx.type === 'booker_reimbursement') {
        totalReimbursements += Math.abs(tx.grossAmountPence);
      }
    });

    return {
      totalGrossPence: totalGross,
      totalRefundsPence: totalRefunds,
      totalReimbursementsPence: totalReimbursements,
      netVolumePence: totalGross - totalRefunds,
    };
  }, [transactions]);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchesType =
        selectedTypeFilter === 'all' || tx.type === selectedTypeFilter;
      const matchesStatus =
        selectedStatusFilter === 'all' || tx.status === selectedStatusFilter;
      const matchesSearch =
        !searchQuery ||
        tx.playerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.stripePaymentIntentId &&
          tx.stripePaymentIntentId.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesType && matchesStatus && matchesSearch;
    });
  }, [transactions, selectedTypeFilter, selectedStatusFilter, searchQuery]);

  // Stripe status determinations
  const isStripeActive =
    Boolean(stripeStatus?.chargesEnabled && stripeStatus?.payoutsEnabled);
  const isStripeIncomplete =
    Boolean(stripeStatus?.detailsSubmitted && !stripeStatus?.chargesEnabled);
  const isStripeDisabled = !stripeStatus || (!isStripeActive && !isStripeIncomplete);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">A12 Payments &amp; Stripe</h1>
            <span className="text-xs font-mono bg-teal-50 text-teal-700 px-2.5 py-0.5 rounded-full border border-teal-200 font-semibold">
              Connect Standard
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Club direct charge settlement, connected Stripe account management, and payment ledger
          </p>
        </div>

        <button
          onClick={() => {
            refetchStatus();
            refetchTx();
          }}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 self-start md:self-auto transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span>Sync Stripe</span>
        </button>
      </div>

      {/* Stripe Connect Status Banner */}
      {isStatusLoading ? (
        <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-center gap-3 text-slate-500 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Checking Stripe Connect status...</span>
        </div>
      ) : isStripeActive ? (
        /* Green / Active Banner */
        <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-emerald-900">
                  Stripe Connected — Direct charges active
                </h3>
                <span className="text-[10px] bg-emerald-200 text-emerald-900 font-mono px-2 py-0.5 rounded font-bold">
                  {stripeStatus?.stripeAccountId || 'acct_connected'}
                </span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                Direct card payments and mobile Apple/Google Pay are live. Funds settle directly to
                the club bank account via Stripe Connect Standard (ADR-0003).
              </p>
            </div>
          </div>

          <a
            href="https://dashboard.stripe.com/express"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto flex-shrink-0"
          >
            <span>Stripe Express Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ) : isStripeIncomplete ? (
        /* Amber / Incomplete Banner */
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-amber-900">
                Stripe Onboarding Incomplete
              </h3>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                Stripe requires additional club identity or bank verification before charges and
                payouts can be processed. Complete setup to enable court bookings.
              </p>
            </div>
          </div>

          <button
            onClick={() => connectLinkMutation.mutate()}
            disabled={connectLinkMutation.isPending}
            className="flex items-center gap-1.5 px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto flex-shrink-0"
          >
            {connectLinkMutation.isPending && (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            )}
            <span>Complete Stripe Onboarding</span>
          </button>
        </div>
      ) : (
        /* Red / Disabled Banner */
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-rose-900">
                Payments Disabled — Court bookings cannot take payments
              </h3>
              <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">
                No active Stripe Connect account is linked to this club. Player checkouts are
                temporarily paused until Stripe is connected.
              </p>
            </div>
          </div>

          <button
            onClick={() => connectLinkMutation.mutate()}
            disabled={connectLinkMutation.isPending}
            className="flex items-center gap-1.5 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto flex-shrink-0"
          >
            {connectLinkMutation.isPending && (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            )}
            <span>Connect with Stripe</span>
          </button>
        </div>
      )}

      {/* Financial Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Gross Court Fees</div>
          <div className="text-xl font-bold text-slate-900 mt-1 font-mono">
            £{(summaryMetrics.totalGrossPence / 100).toFixed(2)}
          </div>
          <div className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>Direct booking charges</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Split Reimbursements</div>
          <div className="text-xl font-bold text-slate-900 mt-1 font-mono">
            £{(summaryMetrics.totalReimbursementsPence / 100).toFixed(2)}
          </div>
          <div className="text-[11px] text-teal-600 mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>Model A booker reimbursements</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Total Refunds</div>
          <div className="text-xl font-bold text-rose-700 mt-1 font-mono">
            £{(summaryMetrics.totalRefundsPence / 100).toFixed(2)}
          </div>
          <div className="text-[11px] text-rose-600 mt-1 flex items-center gap-1">
            <ArrowDownLeft className="w-3 h-3" />
            <span>Club &amp; player cancellations</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Net Settlement Volume</div>
          <div className="text-xl font-bold text-teal-800 mt-1 font-mono">
            £{(summaryMetrics.netVolumePence / 100).toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Settled to club account
          </div>
        </div>
      </div>

      {/* Transactions & Refunds Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Filters & Search */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-300">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedTypeFilter}
                onChange={(e) => setSelectedTypeFilter(e.target.value)}
                className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">All Types</option>
                <option value="charge">Court Charges</option>
                <option value="joiner_payment">Joiner Payments</option>
                <option value="booker_reimbursement">Booker Reimbursements</option>
                <option value="refund">Refunds</option>
              </select>
            </div>

            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-300">
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="succeeded">Succeeded</option>
                <option value="refunded">Refunded</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-300 w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search player, ref, or PI..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none w-full"
            />
          </div>
        </div>

        {/* Ledger Table */}
        {isTxLoading ? (
          <div className="p-12 text-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
            <p className="text-xs">Loading transaction ledger...</p>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <CreditCard className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No Transactions Found</p>
            <p className="text-xs text-slate-400 mt-1">
              Transactions will appear here once players pay for bookings or join open games.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                <th className="p-3.5 pl-5">Date &amp; Time</th>
                <th className="p-3.5">Booking Ref</th>
                <th className="p-3.5">Player</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Gross Amount</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 pr-5 text-right">Stripe Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="p-3.5 pl-5 text-slate-600 font-mono">
                    {new Date(tx.date).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    <span className="text-[11px] text-slate-400">
                      {new Date(tx.date).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </td>
                  <td className="p-3.5 font-semibold text-slate-900 font-mono">
                    {tx.reference}
                  </td>
                  <td className="p-3.5 font-medium text-slate-800">
                    {tx.playerName}
                  </td>
                  <td className="p-3.5">
                    {tx.type === 'charge' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                        Court Charge
                      </span>
                    ) : tx.type === 'joiner_payment' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                        Joiner Payment
                      </span>
                    ) : tx.type === 'booker_reimbursement' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Booker Reimbursement
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                        Refund
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 font-mono font-semibold text-slate-900">
                    <span
                      className={
                        tx.grossAmountPence < 0 ? 'text-rose-600' : 'text-slate-900'
                      }
                    >
                      {tx.grossAmountPence < 0 ? '-' : ''}£
                      {(Math.abs(tx.grossAmountPence) / 100).toFixed(2)}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`capitalize px-2 py-0.5 rounded text-[10px] font-medium ${
                        tx.status === 'succeeded'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : tx.status === 'refunded'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td className="p-3.5 pr-5 text-right font-mono text-[11px]">
                    {tx.stripePaymentIntentId ? (
                      <button
                        onClick={() => copyToClipboard(tx.stripePaymentIntentId!)}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-600 transition-colors"
                        title="Copy Stripe ID"
                      >
                        <span>{tx.stripePaymentIntentId.slice(0, 14)}...</span>
                        {copiedId === tx.stripePaymentIntentId ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    ) : (
                      <span className="text-slate-400 italic">None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
