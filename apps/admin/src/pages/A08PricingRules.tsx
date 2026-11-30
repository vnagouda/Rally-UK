import React, { useState, useEffect, useMemo } from 'react';
import {
  PoundSterling,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  Calendar,
  X,
  Info,
  Layers,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

export interface UIPriceRule {
  id: string;
  name: string;
  audience: 'member' | 'visitor';
  days: number[]; // 0 = Sun, 1 = Mon ... 6 = Sat
  startLocal: string; // HH:MM
  endLocal: string; // HH:MM
  hourlyRatePence: number;
  guestFeePence: number;
  isPeak: boolean;
  priority: number;
}

const DEFAULT_WRFC_RULES: UIPriceRule[] = [
  {
    id: 'rule_member_peak',
    name: 'Member Peak Hours',
    audience: 'member',
    days: [1, 2, 3, 4, 5], // Mon-Fri
    startLocal: '17:00',
    endLocal: '22:00',
    hourlyRatePence: 1400, // £14.00
    guestFeePence: 400, // £4.00
    isPeak: true,
    priority: 10,
  },
  {
    id: 'rule_member_offpeak',
    name: 'Member Standard & Off-Peak',
    audience: 'member',
    days: [0, 1, 2, 3, 4, 5, 6], // Mon-Sun
    startLocal: '07:00',
    endLocal: '23:00',
    hourlyRatePence: 1000, // £10.00
    guestFeePence: 400, // £4.00
    isPeak: false,
    priority: 1,
  },
  {
    id: 'rule_visitor_peak',
    name: 'Visitor Peak Hours',
    audience: 'visitor',
    days: [1, 2, 3, 4, 5],
    startLocal: '17:00',
    endLocal: '22:00',
    hourlyRatePence: 2600, // £26.00
    guestFeePence: 0,
    isPeak: true,
    priority: 10,
  },
  {
    id: 'rule_visitor_offpeak',
    name: 'Visitor Off-Peak',
    audience: 'visitor',
    days: [0, 1, 2, 3, 4, 5, 6],
    startLocal: '07:00',
    endLocal: '23:00',
    hourlyRatePence: 2000, // £20.00
    guestFeePence: 0,
    isPeak: false,
    priority: 1,
  },
];

const DAYS_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS_RANGE = [
  '07:00', '08:00', '09:00', '10:00', '11:00', '12:00',
  '13:00', '14:00', '15:00', '16:00', '17:00', '18:00',
  '19:00', '20:00', '21:00', '22:00'
];

export const A08PricingRules: React.FC = () => {
  const clubId = getCurrentClubId();
  const [rules, setRules] = useState<UIPriceRule[]>(DEFAULT_WRFC_RULES);
  const [selectedPreviewDay, setSelectedPreviewDay] = useState<number>(1); // Monday
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Form Modal for adding/editing a rule
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleForm, setRuleForm] = useState<{
    name: string;
    audience: 'member' | 'visitor';
    days: number[];
    startLocal: string;
    endLocal: string;
    hourlyRatePounds: string;
    guestFeePounds: string;
    isPeak: boolean;
    priority: number;
  }>({
    name: '',
    audience: 'member',
    days: [1, 2, 3, 4, 5],
    startLocal: '17:00',
    endLocal: '22:00',
    hourlyRatePounds: '14.00',
    guestFeePounds: '4.00',
    isPeak: true,
    priority: 5,
  });

  useEffect(() => {
    async function loadRules() {
      try {
        const data = await api.getPriceRules(clubId);
        if (Array.isArray(data) && data.length > 0) {
          setRules(
            data.map((r: any, idx: number) => ({
              id: r.id || `rule_${idx}`,
              name: r.name || `Pricing Rule ${idx + 1}`,
              audience: r.audience || 'member',
              days: Array.isArray(r.days)
                ? r.days
                : typeof r.days === 'string'
                ? JSON.parse(r.days)
                : [0, 1, 2, 3, 4, 5, 6],
              startLocal: r.startLocal?.slice(0, 5) || '07:00',
              endLocal: r.endLocal?.slice(0, 5) || '23:00',
              hourlyRatePence: r.hourlyRatePence || 1000,
              guestFeePence: r.guestFeePence || 0,
              isPeak: Boolean(r.isPeak),
              priority: r.priority || 0,
            }))
          );
        }
      } catch {
        // Fallback
      }
    }
    loadRules();
  }, [clubId]);

  // Evaluator function to match rule for a given day and hour
  const findMatchingRule = (
    audience: 'member' | 'visitor',
    dayIndex: number,
    time: string
  ): UIPriceRule | null => {
    const matching = rules
      .filter(
        (r) =>
          r.audience === audience &&
          r.days.includes(dayIndex) &&
          r.startLocal <= time &&
          time < r.endLocal
      )
      .sort((a, b) => b.priority - a.priority);

    return matching[0] || null;
  };

  // Gap Detection: Scan all 7 days and all hours (07:00 - 22:00)
  const gaps = useMemo(() => {
    const unpricedGaps: { day: number; hour: string; audience: 'member' | 'visitor' }[] = [];

    for (let day = 0; day < 7; day++) {
      for (const hour of HOURS_RANGE) {
        if (!findMatchingRule('member', day, hour)) {
          unpricedGaps.push({ day, hour, audience: 'member' });
        }
        if (!findMatchingRule('visitor', day, hour)) {
          unpricedGaps.push({ day, hour, audience: 'visitor' });
        }
      }
    }

    return unpricedGaps;
  }, [rules]);

  const hasGaps = gaps.length > 0;

  const handleOpenAdd = () => {
    setEditingRuleId(null);
    setRuleForm({
      name: 'Off-Peak Rate',
      audience: 'member',
      days: [0, 1, 2, 3, 4, 5, 6],
      startLocal: '07:00',
      endLocal: '23:00',
      hourlyRatePounds: '10.00',
      guestFeePounds: '4.00',
      isPeak: false,
      priority: 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rule: UIPriceRule) => {
    setEditingRuleId(rule.id);
    setRuleForm({
      name: rule.name,
      audience: rule.audience,
      days: [...rule.days],
      startLocal: rule.startLocal,
      endLocal: rule.endLocal,
      hourlyRatePounds: (rule.hourlyRatePence / 100).toFixed(2),
      guestFeePounds: (rule.guestFeePence / 100).toFixed(2),
      isPeak: rule.isPeak,
      priority: rule.priority,
    });
    setIsModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const ratePence = Math.round(parseFloat(ruleForm.hourlyRatePounds || '0') * 100);
    const guestPence = Math.round(parseFloat(ruleForm.guestFeePounds || '0') * 100);

    if (editingRuleId) {
      setRules((prev) =>
        prev.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                name: ruleForm.name,
                audience: ruleForm.audience,
                days: ruleForm.days,
                startLocal: ruleForm.startLocal,
                endLocal: ruleForm.endLocal,
                hourlyRatePence: ratePence,
                guestFeePence: guestPence,
                isPeak: ruleForm.isPeak,
                priority: ruleForm.priority,
              }
            : r
        )
      );
    } else {
      const newRule: UIPriceRule = {
        id: `rule_${Date.now()}`,
        name: ruleForm.name,
        audience: ruleForm.audience,
        days: ruleForm.days,
        startLocal: ruleForm.startLocal,
        endLocal: ruleForm.endLocal,
        hourlyRatePence: ratePence,
        guestFeePence: guestPence,
        isPeak: ruleForm.isPeak,
        priority: ruleForm.priority,
      };
      setRules((prev) => [...prev, newRule]);
    }
    setIsModalOpen(false);
  };

  const handleDeleteRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleFillGaps = () => {
    // Automatically add catch-all base rules if missing
    const hasMemberCatchAll = rules.some(
      (r) =>
        r.audience === 'member' &&
        r.startLocal <= '07:00' &&
        r.endLocal >= '23:00' &&
        r.days.length === 7
    );

    const hasVisitorCatchAll = rules.some(
      (r) =>
        r.audience === 'visitor' &&
        r.startLocal <= '07:00' &&
        r.endLocal >= '23:00' &&
        r.days.length === 7
    );

    const additions: UIPriceRule[] = [];
    if (!hasMemberCatchAll) {
      additions.push({
        id: `rule_fill_member_${Date.now()}`,
        name: 'Member Baseline Rate',
        audience: 'member',
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: '07:00',
        endLocal: '23:00',
        hourlyRatePence: 1000,
        guestFeePence: 400,
        isPeak: false,
        priority: 1,
      });
    }

    if (!hasVisitorCatchAll) {
      additions.push({
        id: `rule_fill_visitor_${Date.now()}`,
        name: 'Visitor Baseline Rate',
        audience: 'visitor',
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: '07:00',
        endLocal: '23:00',
        hourlyRatePence: 2000,
        guestFeePence: 0,
        isPeak: false,
        priority: 1,
      });
    }

    setRules((prev) => [...prev, ...additions]);
    setStatusMessage({
      type: 'success',
      text: 'Baseline catch-all rules added to eliminate unpriced gaps.',
    });
  };

  const handlePublish = async () => {
    if (hasGaps) {
      setStatusMessage({
        type: 'error',
        text: `Publish Blocked (Spec A08): ${gaps.length} unpriced slot gap(s) detected. All operating hours must be priced before publishing.`,
      });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);

    try {
      const payload = rules.map((r) => ({
        id: r.id,
        name: r.name,
        audience: r.audience,
        days: r.days,
        startLocal: `${r.startLocal}:00`,
        endLocal: `${r.endLocal}:00`,
        hourlyRatePence: r.hourlyRatePence,
        guestFeePence: r.guestFeePence,
        isPeak: r.isPeak,
        priority: r.priority,
      }));

      await api.setPriceRules(clubId, payload as any);

      setStatusMessage({
        type: 'success',
        text: 'Pricing rules validated with 0 gaps and published successfully!',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to publish pricing rules.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900">Pricing Rules &amp; Rate Engine</h2>
            <span className="text-xs bg-teal-100 text-teal-800 font-mono px-2 py-0.5 rounded font-semibold">
              A08
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Configure member vs visitor hourly rates, guest fees, peak tiers, priority ordering, and live calendar preview.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Rule</span>
          </button>
          <button
            onClick={handlePublish}
            disabled={isSaving || hasGaps}
            className="inline-flex items-center gap-2 px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <PoundSterling className="w-4 h-4" />
            <span>{isSaving ? 'Validating...' : 'Publish Pricing'}</span>
          </button>
        </div>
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
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="font-medium">{statusMessage.text}</span>
        </div>
      )}

      {/* Unpriced Gaps Alert Banner */}
      {hasGaps ? (
        <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900 text-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Publish Blocked (Spec §5.2 A08): {gaps.length} Unpriced Hour Gaps Detected!
              </div>
              <p className="text-xs text-rose-700 mt-0.5">
                Rally rules mandate 100% price coverage across all operating hours. Red cells in the preview below represent hours with no active pricing rule.
              </p>
            </div>
          </div>
          <button
            onClick={handleFillGaps}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm whitespace-nowrap"
          >
            Auto-Fill Base Catch-All
          </button>
        </div>
      ) : (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>Complete 100% pricing coverage verified. No unpriced slot gaps detected.</span>
        </div>
      )}

      {/* Pricing Rules Priority Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
              Active Pricing Rules (Priority Hierarchy)
            </h3>
            <p className="text-xs text-slate-500">
              Rules with higher priority evaluate first to resolve overlapping time windows.
            </p>
          </div>
          <span className="text-xs font-mono bg-slate-200 px-2 py-0.5 rounded text-slate-700">
            {rules.length} Rules
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Rule Name</th>
                <th className="py-3 px-4">Audience</th>
                <th className="py-3 px-4">Active Days</th>
                <th className="py-3 px-4">Time Window</th>
                <th className="py-3 px-4">Court Rate / hr</th>
                <th className="py-3 px-4">Guest Fee</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules
                .slice()
                .sort((a, b) => b.priority - a.priority)
                .map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded font-mono font-bold text-xs bg-slate-100 text-slate-800 border border-slate-300">
                        P{rule.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{rule.name}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                          rule.audience === 'member'
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'bg-purple-50 text-purple-800 border border-purple-200'
                        }`}
                      >
                        {rule.audience}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">
                      {rule.days.length === 7
                        ? 'Every day'
                        : rule.days.map((d) => DAYS_NAMES[d]).join(', ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">
                      {rule.startLocal} – {rule.endLocal}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                      £{(rule.hourlyRatePence / 100).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {rule.guestFeePence > 0
                        ? `£${(rule.guestFeePence / 100).toFixed(2)}`
                        : '£0.00'}
                    </td>
                    <td className="py-3 px-4">
                      {rule.isPeak ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          Peak
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
                          Standard
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleOpenEdit(rule)}
                          className="text-xs text-teal-600 hover:text-teal-800 font-medium"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteRule(rule.id)}
                          className="text-xs text-rose-500 hover:text-rose-700 font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive 7-Day Price Calendar Preview */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal-600" />
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
              Price Calendar Preview &amp; Gap Inspection
            </h3>
          </div>
          {/* Day Selector */}
          <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg">
            {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => (
              <button
                key={dayIdx}
                onClick={() => setSelectedPreviewDay(dayIdx)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  selectedPreviewDay === dayIdx
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {DAYS_NAMES[dayIdx]}
              </button>
            ))}
          </div>
        </div>

        {/* Hourly Price Grid */}
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {HOURS_RANGE.map((hour) => {
              const memberRule = findMatchingRule('member', selectedPreviewDay, hour);
              const visitorRule = findMatchingRule('visitor', selectedPreviewDay, hour);
              const isUnpriced = !memberRule || !visitorRule;

              return (
                <div
                  key={hour}
                  className={`p-3 rounded-lg border text-xs transition-colors ${
                    isUnpriced
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-slate-50/60 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono font-bold text-sm mb-1.5">
                    <span>{hour} – {parseInt(hour.slice(0, 2)) + 1}:00</span>
                    {memberRule?.isPeak && (
                      <span className="text-[10px] font-sans font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                        Peak
                      </span>
                    )}
                  </div>

                  {/* Member Price */}
                  <div className="flex items-center justify-between py-1 border-t border-slate-200/60">
                    <span className="text-slate-500">Member:</span>
                    {memberRule ? (
                      <span className="font-bold font-mono text-teal-700">
                        £{(memberRule.hourlyRatePence / 100).toFixed(2)}/hr
                      </span>
                    ) : (
                      <span className="font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                        UNPRICED
                      </span>
                    )}
                  </div>

                  {/* Visitor Price */}
                  <div className="flex items-center justify-between py-1 border-t border-slate-200/60">
                    <span className="text-slate-500">Visitor:</span>
                    {visitorRule ? (
                      <span className="font-bold font-mono text-purple-700">
                        £{(visitorRule.hourlyRatePence / 100).toFixed(2)}/hr
                      </span>
                    ) : (
                      <span className="font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                        UNPRICED
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-lg">
                {editingRuleId ? 'Edit Pricing Rule' : 'Create Pricing Rule'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Rule Name
                </label>
                <input
                  type="text"
                  required
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                  placeholder="e.g. Member Peak Hours"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Audience
                  </label>
                  <select
                    value={ruleForm.audience}
                    onChange={(e) =>
                      setRuleForm({
                        ...ruleForm,
                        audience: e.target.value as 'member' | 'visitor',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="member">Club Member</option>
                    <option value="visitor">Visitor / General Public</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Priority (Higher Wins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={ruleForm.priority}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, priority: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={ruleForm.startLocal}
                    onChange={(e) => setRuleForm({ ...ruleForm, startLocal: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={ruleForm.endLocal}
                    onChange={(e) => setRuleForm({ ...ruleForm, endLocal: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Court Rate (£ per hour)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    required
                    value={ruleForm.hourlyRatePounds}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, hourlyRatePounds: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Guest Fee (£ per visitor)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    value={ruleForm.guestFeePounds}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, guestFeePounds: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
                  Applicable Days of Week
                </label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const isSelected = ruleForm.days.includes(d);
                    return (
                      <button
                        type="button"
                        key={d}
                        onClick={() => {
                          setRuleForm({
                            ...ruleForm,
                            days: isSelected
                              ? ruleForm.days.filter((x) => x !== d)
                              : [...ruleForm.days, d],
                          });
                        }}
                        className={`flex-1 py-1.5 rounded text-xs font-bold border transition-colors ${
                          isSelected
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {DAYS_NAMES[d]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleForm.isPeak}
                    onChange={(e) => setRuleForm({ ...ruleForm, isPeak: e.target.checked })}
                    className="w-4 h-4 text-teal-600 rounded border-slate-300"
                  />
                  <span className="text-sm font-medium text-slate-800">
                    Treat as Peak Hours (applies booking quota limits R-RULE-3)
                  </span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm"
                >
                  Save Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
