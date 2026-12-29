import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { api } from '../api/client';
import { ScoreIndicator } from '../components/ScoreIndicator';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import type { DashboardData } from '../types/crm';
import {
  APPROVAL_STATUS_LABELS,
  EVENT_TYPE_LABELS,
  extractApiError,
  formatCurrency,
  formatDate,
  getApprovalStatusTextClass,
  getSalesStatusTextClass,
  SALES_STATUS_LABELS,
} from '../utils/format';

export function DashboardPage() {
  const { isManager, user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<DashboardData>('/dashboard/');
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const summary = data?.summary;
  const maxStatusCount = Math.max(
    1,
    ...(data?.status_breakdown.map((s) => s.count) || [1])
  );

  return (
    <AppLayout
      title="Dashboard"
      breadcrumb={
        isManager
          ? `${user?.organization_name} · Organization overview`
          : `${user?.organization_name} · Your assigned leads`
      }
    >
      {error ? (
        <div className="rounded-lg border border-[#E6C2C1] bg-[#FDF5F5] p-6 text-sm text-[#7D1D19]">
          <p>{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="mt-3 rounded-md border border-[#E6C2C1] bg-white px-3 py-1.5 text-xs font-medium text-[#7D1D19] hover:bg-[#FAF0F0] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-24 rounded-lg border border-[#E2E5E2] bg-white animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-lg border border-[#E2E5E2] bg-white animate-pulse" />
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {/* Quick Actions bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E5E2] pb-5">
            <p className="text-sm text-[#4A544E]">
              {isManager
                ? 'Live statistics across all leads in your business workspace.'
                : 'Live statistics for leads you created or have been assigned.'}
            </p>
            <div className="flex items-center gap-3">
              <Link
                to="/approvals"
                className="rounded-md border border-[#CDD2CD] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] transition-colors whitespace-nowrap"
              >
                Review Approvals
                <span className="ml-2 font-mono text-xs tabular-nums text-[#646E68]">
                  {summary.pending_approvals}
                </span>
              </Link>
              <Link
                to="/leads/new"
                className="inline-flex items-center gap-2 rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Lead</span>
              </Link>
            </div>
          </div>

          {/* Primary KPI Grid */}
          <section
            aria-label="Key metrics"
            className="grid grid-cols-2 gap-4 md:grid-cols-4"
          >
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Total Leads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#1C211E]">
                {summary.total_leads}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">New Leads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#1C211E]">
                {summary.new_leads}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Pending Approvals</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#8F5C00]">
                {summary.pending_approvals}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Approved Leads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#1B5E3A]">
                {summary.approved_leads}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Won Leads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#1B5E3A]">
                {summary.won_leads}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Lost Leads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#9F2521]">
                {summary.lost_leads}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Total Quoted Amount</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#1C211E]">
                {formatCurrency(summary.total_quoted_amount)}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <p className="text-xs font-medium text-[#646E68]">Leads by Priority</p>
              <div className="mt-2 flex items-baseline gap-3 font-mono text-sm tabular-nums">
                <span className="text-[#1B5E3A]">
                  H {summary.priority_breakdown.high}
                </span>
                <span aria-hidden="true" className="text-[#CDD2CD]">·</span>
                <span className="text-[#8F5C00]">
                  M {summary.priority_breakdown.medium}
                </span>
                <span aria-hidden="true" className="text-[#CDD2CD]">·</span>
                <span className="text-[#646E68]">
                  L {summary.priority_breakdown.low}
                </span>
              </div>
            </div>
          </section>

          {/* Status Breakdown + Pending Approvals */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            <section className="lg:col-span-5 rounded-lg border border-[#E2E5E2] bg-white p-6">
              <h2 className="font-display text-base font-semibold text-[#1C211E]">
                Lead Status Breakdown
              </h2>
              <p className="mt-1 text-xs text-[#646E68]">
                Distribution across the sales pipeline
              </p>

              <div className="mt-6 space-y-4">
                {data.status_breakdown.map((item) => {
                  const pct =
                    summary.total_leads > 0
                      ? Math.round((item.count / maxStatusCount) * 100)
                      : 0;
                  return (
                    <div key={item.status}>
                      <div className="flex items-baseline justify-between text-sm">
                        <span className={`font-medium ${getSalesStatusTextClass(item.status)}`}>
                          {SALES_STATUS_LABELS[item.status]}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#4A544E]">
                          {item.count}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F0F2F0]">
                        <div
                          className="h-full bg-[#1B4332] transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-7 rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#1C211E]">
                    {isManager ? 'Pending Approval Queue' : 'High-Priority Leads'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#646E68]">
                    {isManager
                      ? 'Submitted leads awaiting your decision'
                      : 'Top-scoring leads in your active pipeline'}
                  </p>
                </div>
                <Link
                  to={isManager ? '/approvals' : '/leads?priority=high'}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap"
                >
                  <span>View all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {(isManager ? data.pending_approval_list : data.high_priority_leads).length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-[#646E68]">
                  {isManager
                    ? 'No leads are currently awaiting approval.'
                    : 'No high-priority leads yet. Add event dates, detailed requirements, and budget details to raise lead scores.'}
                </div>
              ) : (
                <div className="divide-y divide-[#E2E5E2]">
                  {(isManager ? data.pending_approval_list : data.high_priority_leads).map(
                    (lead) => (
                      <Link
                        key={lead.id}
                        to={`/leads/${lead.id}`}
                        className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-[#FAFBF9] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1C211E]">
                            {lead.customer_name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#646E68]">
                            <span className="font-mono">{lead.lead_code}</span>
                            <span aria-hidden="true"> · </span>
                            {EVENT_TYPE_LABELS[lead.event_type]}
                            <span aria-hidden="true"> · </span>
                            {formatDate(lead.event_date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-6 shrink-0">
                          <span className="hidden sm:inline font-mono text-xs tabular-nums text-[#1C211E]">
                            {formatCurrency(lead.quoted_amount)}
                          </span>
                          <ScoreIndicator
                            score={lead.lead_score}
                            priority={lead.priority_label}
                            compact
                          />
                        </div>
                      </Link>
                    )
                  )}
                </div>
              )}
            </section>
          </div>

          {/* High Priority (for managers) & Recent Leads */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <section className={`${isManager ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-lg border border-[#E2E5E2] bg-white overflow-hidden`}>
              <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
                <h2 className="font-display text-base font-semibold text-[#1C211E]">
                  Recent Leads
                </h2>
                <Link
                  to="/leads"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap"
                >
                  <span>All leads</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {data.recent_leads.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm text-[#646E68]">
                    No leads have been added yet.
                  </p>
                  <Link
                    to="/leads/new"
                    className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create first lead</span>
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E2E5E2] bg-[#FAFBF9] text-xs font-medium text-[#646E68]">
                      <tr>
                        <th className="px-6 py-3">Lead</th>
                        <th className="px-4 py-3">Event</th>
                        <th className="px-4 py-3 text-right">Quoted</th>
                        <th className="px-4 py-3">Sales</th>
                        <th className="px-6 py-3">Approval</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E5E2]">
                      {data.recent_leads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-[#FAFBF9] transition-colors">
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <Link
                              to={`/leads/${lead.id}`}
                              className="font-medium text-[#1C211E] hover:text-[#1B4332] hover:underline"
                            >
                              {lead.customer_name}
                            </Link>
                            <p className="font-mono text-xs text-[#646E68]">{lead.lead_code}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#4A544E] whitespace-nowrap">
                            {EVENT_TYPE_LABELS[lead.event_type]}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#1C211E] whitespace-nowrap">
                            {formatCurrency(lead.quoted_amount)}
                          </td>
                          <td className={`px-4 py-3.5 text-xs font-medium whitespace-nowrap ${getSalesStatusTextClass(lead.sales_status)}`}>
                            {SALES_STATUS_LABELS[lead.sales_status]}
                          </td>
                          <td className={`px-6 py-3.5 text-xs font-medium whitespace-nowrap ${getApprovalStatusTextClass(lead.approval_status)}`}>
                            {APPROVAL_STATUS_LABELS[lead.approval_status]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {isManager && (
              <section className="lg:col-span-5 rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
                  <h2 className="font-display text-base font-semibold text-[#1C211E]">
                    High-Priority Leads
                  </h2>
                  <Link
                    to="/leads?priority=high"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap"
                  >
                    <span>Filter</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {data.high_priority_leads.length === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-[#646E68]">
                    No leads have reached high priority (70–100) yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E5E2]">
                    {data.high_priority_leads.map((lead) => (
                      <Link
                        key={lead.id}
                        to={`/leads/${lead.id}`}
                        className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-[#FAFBF9] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1C211E]">
                            {lead.customer_name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#646E68]">
                            {EVENT_TYPE_LABELS[lead.event_type]}
                            <span aria-hidden="true"> · </span>
                            {formatCurrency(lead.quoted_amount)}
                          </p>
                        </div>
                        <ScoreIndicator
                          score={lead.lead_score}
                          priority={lead.priority_label}
                          compact
                        />
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      ) : null}
    </AppLayout>
  );
}
