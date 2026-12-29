import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { ScoreIndicator } from '../components/ScoreIndicator';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import type { Lead, PaginatedLeads } from '../types/crm';
import {
  EVENT_TYPE_LABELS,
  extractApiError,
  formatCurrency,
  formatDate,
} from '../utils/format';

export function ApprovalsPage() {
  const { isManager } = useAuth();
  const { notify } = useToast();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [decisionType, setDecisionType] = useState<'approve' | 'request-changes' | 'reject' | null>(null);
  const [note, setNote] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadPending = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<PaginatedLeads>('/leads/', {
        params: {
          approval_status: 'pending_approval',
          ordering: '-lead_score',
          page_size: 50,
        },
      });
      setLeads(res.data.results);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  function openDecision(lead: Lead, type: 'approve' | 'request-changes' | 'reject') {
    setActiveLead(lead);
    setDecisionType(type);
    setNote('');
    setModalError('');
  }

  async function confirmDecision() {
    if (!activeLead || !decisionType) return;
    setModalError('');
    const trimmed = note.trim();
    if (decisionType === 'reject' && !trimmed) {
      setModalError('Please provide a rejection reason.');
      return;
    }
    if (decisionType === 'request-changes' && !trimmed) {
      setModalError('Please describe the requested changes.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = decisionType === 'reject' ? { reason: trimmed } : { comment: trimmed };
      await api.post(`/leads/${activeLead.id}/${decisionType}/`, payload);
      notify(
        decisionType === 'approve'
          ? `${activeLead.lead_code} approved.`
          : decisionType === 'reject'
            ? `${activeLead.lead_code} rejected.`
            : `Requested changes for ${activeLead.lead_code}.`
      );
      setActiveLead(null);
      setDecisionType(null);
      await loadPending();
    } catch (err) {
      setModalError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppLayout
      title="Pending Approvals"
      breadcrumb={`${leads.length} awaiting review`}
    >
      <section className="rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
        <div className="border-b border-[#E2E5E2] px-6 py-4">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Leads Submitted for Approval
          </h2>
          <p className="mt-0.5 text-xs text-[#646E68]">
            {isManager
              ? 'Approve, request changes, or reject pending leads with full audit logging.'
              : 'View leads currently awaiting manager review. Only managers can approve or reject.'}
          </p>
        </div>

        {error ? (
          <div className="p-6 text-sm text-[#9F2521]">{error}</div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-14 rounded bg-[#F0F2F0] animate-pulse" />
            ))}
          </div>
        ) : leads.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#1C211E]">
              No pending approvals
            </p>
            <p className="mt-1 text-sm text-[#646E68]">
              Submitted leads will appear here for manager review.
            </p>
            <Link
              to="/leads"
              className="mt-4 inline-block rounded-md border border-[#CDD2CD] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0]"
            >
              Browse leads
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5E2] bg-[#FAFBF9] text-xs font-medium text-[#646E68]">
                <tr>
                  <th className="px-6 py-3">Lead</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3 text-right">Budget</th>
                  <th className="px-4 py-3 text-right">Quoted</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Submitted By</th>
                  <th className="px-6 py-3 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E2]">
                {leads.map((lead) => (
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
                      <span aria-hidden="true"> · </span>
                      {formatDate(lead.event_date)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#4A544E] whitespace-nowrap">
                      {formatCurrency(lead.expected_budget)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#1C211E] whitespace-nowrap">
                      {formatCurrency(lead.quoted_amount)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <ScoreIndicator
                        score={lead.lead_score}
                        priority={lead.priority_label}
                        compact
                      />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A544E] whitespace-nowrap">
                      {lead.created_by_name || '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="text-[#4A544E] hover:text-[#1C211E] hover:underline"
                        >
                          Details
                        </Link>
                        {isManager && (
                          <>
                            <button
                              type="button"
                              onClick={() => openDecision(lead, 'approve')}
                              className="text-[#1B5E3A] hover:underline cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => openDecision(lead, 'request-changes')}
                              className="text-[#284B6E] hover:underline cursor-pointer"
                            >
                              Changes
                            </button>
                            <button
                              type="button"
                              onClick={() => openDecision(lead, 'reject')}
                              className="text-[#9F2521] hover:underline cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeLead && decisionType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C211E]/35 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E5E2] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#1C211E]">
              {decisionType === 'approve'
                ? 'Approve lead'
                : decisionType === 'reject'
                  ? 'Reject lead'
                  : 'Request changes'}
            </h3>
            <p className="mt-1 text-xs text-[#646E68]">
              {activeLead.lead_code} · {activeLead.customer_name}
            </p>

            {modalError && (
              <div
                role="alert"
                className="mt-3 rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-3 py-2 text-xs text-[#7D1D19]"
              >
                {modalError}
              </div>
            )}

            <label
              htmlFor="approval-modal-note"
              className="mt-4 block text-xs font-medium text-[#1C211E]"
            >
              {decisionType === 'approve'
                ? 'Optional comment'
                : decisionType === 'reject'
                  ? 'Rejection reason *'
                  : 'Requested changes *'}
            </label>
            <textarea
              id="approval-modal-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                decisionType === 'approve'
                  ? 'Add an optional note for the employee...'
                  : decisionType === 'reject'
                    ? 'Explain why this lead is rejected...'
                    : 'Specify what needs to be updated before resubmitting...'
              }
              className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
            />

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setActiveLead(null);
                  setDecisionType(null);
                }}
                className="rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmDecision}
                className={`rounded-md px-4 py-2 text-sm font-medium text-white cursor-pointer disabled:opacity-60 ${
                  decisionType === 'reject'
                    ? 'bg-[#9F2521] hover:bg-[#821E1B]'
                    : decisionType === 'request-changes'
                      ? 'bg-[#284B6E] hover:bg-[#1E3B58]'
                      : 'bg-[#1B4332] hover:bg-[#143326]'
                }`}
              >
                {submitting
                  ? 'Saving...'
                  : decisionType === 'approve'
                    ? 'Confirm approval'
                    : decisionType === 'reject'
                      ? 'Confirm rejection'
                      : 'Send request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
