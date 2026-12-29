import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ScoreIndicator } from '../components/ScoreIndicator';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import type { DirectoryMember, Lead, PaginatedLeads } from '../types/crm';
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

export function LeadsPage() {
  const { isManager, user } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [leadsData, setLeadsData] = useState<PaginatedLeads | null>(null);
  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [salesStatus, setSalesStatus] = useState(searchParams.get('sales_status') || '');
  const [approvalStatus, setApprovalStatus] = useState(
    searchParams.get('approval_status') || ''
  );
  const [eventType, setEventType] = useState(searchParams.get('event_type') || '');
  const [assignedTo, setAssignedTo] = useState(searchParams.get('assigned_to') || '');
  const [priority, setPriority] = useState(searchParams.get('priority') || '');
  const [ordering, setOrdering] = useState(searchParams.get('ordering') || '-created_at');
  const [page, setPage] = useState(
    Number.parseInt(searchParams.get('page') || '1', 10) || 1
  );

  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get<DirectoryMember[]>('/team/directory/')
      .then((res) => setMembers(res.data))
      .catch(() => {});
  }, []);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = {
        page,
        page_size: 10,
        ordering,
      };
      if (searchInput.trim()) params.search = searchInput.trim();
      if (salesStatus) params.sales_status = salesStatus;
      if (approvalStatus) params.approval_status = approvalStatus;
      if (eventType) params.event_type = eventType;
      if (assignedTo) params.assigned_to = assignedTo;
      if (priority) params.priority = priority;

      const res = await api.get<PaginatedLeads>('/leads/', { params });
      setLeadsData(res.data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, ordering, searchInput, salesStatus, approvalStatus, eventType, assignedTo, priority]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (searchInput.trim()) next.set('search', searchInput.trim());
    if (salesStatus) next.set('sales_status', salesStatus);
    if (approvalStatus) next.set('approval_status', approvalStatus);
    if (eventType) next.set('event_type', eventType);
    if (assignedTo) next.set('assigned_to', assignedTo);
    if (priority) next.set('priority', priority);
    if (ordering && ordering !== '-created_at') next.set('ordering', ordering);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });

    const timer = window.setTimeout(fetchLeads, 150);
    return () => window.clearTimeout(timer);
  }, [
    fetchLeads,
    searchInput,
    salesStatus,
    approvalStatus,
    eventType,
    assignedTo,
    priority,
    ordering,
    page,
    setSearchParams,
  ]);

  function resetFilters() {
    setSearchInput('');
    setSalesStatus('');
    setApprovalStatus('');
    setEventType('');
    setAssignedTo('');
    setPriority('');
    setOrdering('-created_at');
    setPage(1);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/leads/${deleteTarget.id}/`);
      notify(`Lead ${deleteTarget.lead_code} deleted. Deletion recorded in audit log.`);
      setDeleteTarget(null);
      await fetchLeads();
    } catch (err) {
      notify(extractApiError(err).message, 'error');
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(
    searchInput || salesStatus || approvalStatus || eventType || assignedTo || priority
  );

  return (
    <AppLayout
      title="Leads"
      breadcrumb={`${leadsData?.count ?? 0} total records`}
    >
      <div className="space-y-4">
        {/* Search & Filter Controls */}
        <section className="rounded-lg border border-[#E2E5E2] bg-white p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#646E68]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, phone, email, event, city..."
                aria-label="Search leads"
                className="block w-full rounded-md border border-[#CDD2CD] bg-white pl-9 pr-3 py-2 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              />
            </div>

            <select
              aria-label="Filter by sales status"
              value={salesStatus}
              onChange={(e) => {
                setSalesStatus(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="">All sales statuses</option>
              {Object.entries(SALES_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by approval status"
              value={approvalStatus}
              onChange={(e) => {
                setApprovalStatus(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="">All approvals</option>
              {Object.entries(APPROVAL_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by event type"
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="">All event types</option>
              {Object.entries(EVENT_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by lead priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="">All scores</option>
              <option value="high">High (70–100)</option>
              <option value="medium">Medium (40–69)</option>
              <option value="low">Low (0–39)</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F2F0] pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by assigned employee"
                value={assignedTo}
                onChange={(e) => {
                  setAssignedTo(e.target.value);
                  setPage(1);
                }}
                className="rounded-md border border-[#CDD2CD] bg-white px-3 py-1.5 text-xs text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
              >
                <option value="">All assignees</option>
                <option value="unassigned">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.full_name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort leads"
                value={ordering}
                onChange={(e) => {
                  setOrdering(e.target.value);
                  setPage(1);
                }}
                className="rounded-md border border-[#CDD2CD] bg-white px-3 py-1.5 text-xs text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
              >
                <option value="-created_at">Newest first</option>
                <option value="created_at">Oldest first</option>
                <option value="event_date">Event date (soonest)</option>
                <option value="-event_date">Event date (latest)</option>
                <option value="-quoted_amount">Quoted amount (high to low)</option>
                <option value="quoted_amount">Quoted amount (low to high)</option>
                <option value="-lead_score">Lead score (high to low)</option>
                <option value="lead_score">Lead score (low to high)</option>
              </select>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        </section>

        {/* Leads Table */}
        <section className="rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
          {error ? (
            <div className="p-6 text-sm text-[#9F2521]">{error}</div>
          ) : loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-11 rounded bg-[#F0F2F0] animate-pulse" />
              ))}
            </div>
          ) : !leadsData || leadsData.results.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-[#1C211E]">
                {hasFilters ? 'No leads match your current filters' : 'No leads yet'}
              </p>
              <p className="mt-1 text-sm text-[#646E68]">
                {hasFilters
                  ? 'Try adjusting or clearing your search and filters.'
                  : 'Create your first event lead to start tracking quotes and approvals.'}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-md border border-[#CDD2CD] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
                <Link
                  to="/leads/new"
                  className="inline-flex items-center gap-2 rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326]"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Lead</span>
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E5E2] bg-[#FAFBF9] text-xs font-medium text-[#646E68]">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Lead ID</th>
                      <th className="px-4 py-3 whitespace-nowrap">Customer</th>
                      <th className="px-4 py-3 whitespace-nowrap">Phone</th>
                      <th className="px-4 py-3 whitespace-nowrap">Event Type</th>
                      <th className="px-4 py-3 whitespace-nowrap">Event Date</th>
                      <th className="px-4 py-3 whitespace-nowrap">Location</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Budget</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Quoted</th>
                      <th className="px-4 py-3 whitespace-nowrap">Score</th>
                      <th className="px-4 py-3 whitespace-nowrap">Sales Status</th>
                      <th className="px-4 py-3 whitespace-nowrap">Approval</th>
                      <th className="px-4 py-3 whitespace-nowrap">Assigned</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5E2]">
                    {leadsData.results.map((lead) => {
                      const canEdit =
                        isManager ||
                        lead.created_by_id === user?.id ||
                        lead.assigned_to_id === user?.id;
                      return (
                        <tr
                          key={lead.id}
                          className="hover:bg-[#FAFBF9] transition-colors"
                        >
                          <td className="px-4 py-3 font-mono text-xs text-[#4A544E] whitespace-nowrap">
                            <Link
                              to={`/leads/${lead.id}`}
                              className="hover:text-[#1B4332] hover:underline"
                            >
                              {lead.lead_code}
                            </Link>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C211E] whitespace-nowrap">
                            <Link
                              to={`/leads/${lead.id}`}
                              className="hover:text-[#1B4332] hover:underline"
                            >
                              {lead.customer_name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A544E] whitespace-nowrap">
                            {lead.phone_number}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A544E] whitespace-nowrap">
                            {EVENT_TYPE_LABELS[lead.event_type]}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#4A544E] whitespace-nowrap">
                            {formatDate(lead.event_date)}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A544E] whitespace-nowrap">
                            {lead.location || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#4A544E] whitespace-nowrap">
                            {formatCurrency(lead.expected_budget)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#1C211E] whitespace-nowrap">
                            {formatCurrency(lead.quoted_amount)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <ScoreIndicator
                              score={lead.lead_score}
                              priority={lead.priority_label}
                              compact
                            />
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${getSalesStatusTextClass(
                              lead.sales_status
                            )}`}
                          >
                            {SALES_STATUS_LABELS[lead.sales_status]}
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${getApprovalStatusTextClass(
                              lead.approval_status
                            )}`}
                          >
                            {APPROVAL_STATUS_LABELS[lead.approval_status]}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A544E] whitespace-nowrap">
                            {lead.assigned_to_name || 'Unassigned'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3 text-xs font-medium">
                              <Link
                                to={`/leads/${lead.id}`}
                                className="text-[#1B4332] hover:underline"
                              >
                                View
                              </Link>
                              {canEdit && (
                                <Link
                                  to={`/leads/${lead.id}/edit`}
                                  className="text-[#4A544E] hover:text-[#1C211E] hover:underline"
                                >
                                  Edit
                                </Link>
                              )}
                              {isManager && (
                                <button
                                  type="button"
                                  aria-label={`Delete ${lead.lead_code}`}
                                  onClick={() => setDeleteTarget(lead)}
                                  className="text-[#9F2521] hover:text-[#7D1D19] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-[#E2E5E2] px-6 py-3 text-xs text-[#646E68]">
                <span className="tabular-nums">
                  Page {leadsData.page} of {leadsData.total_pages} · {leadsData.count}{' '}
                  leads
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={leadsData.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C211E] hover:bg-[#F0F2F0] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={leadsData.page >= leadsData.total_pages}
                    onClick={() =>
                      setPage((p) => Math.min(leadsData.total_pages, p + 1))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C211E] hover:bg-[#F0F2F0] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete lead"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.lead_code} for ${deleteTarget.customer_name}? A deletion snapshot will remain in the audit history.`
            : ''
        }
        confirmLabel="Delete lead"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
