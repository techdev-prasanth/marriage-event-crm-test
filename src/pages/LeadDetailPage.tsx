import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Pencil, Send, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ScoreIndicator } from '../components/ScoreIndicator';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import type { AuditLogEntry, Lead } from '../types/crm';
import {
  APPROVAL_STATUS_LABELS,
  AUDIT_ACTION_LABELS,
  BUYING_INTENT_LABELS,
  EVENT_TYPE_LABELS,
  extractApiError,
  formatCurrency,
  formatDate,
  formatDateTime,
  getApprovalStatusTextClass,
  getSalesStatusTextClass,
  LEAD_SOURCE_LABELS,
  RESPONSIVENESS_LABELS,
  SALES_STATUS_LABELS,
} from '../utils/format';

export function LeadDetailPage() {
  const { id } = useParams();
  const { isManager, user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [lead, setLead] = useState<Lead | null>(null);
  const [history, setHistory] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [decisionNote, setDecisionNote] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [acting, setActing] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [leadRes, histRes] = await Promise.all([
        api.get<Lead>(`/leads/${id}/`),
        api.get<AuditLogEntry[]>(`/leads/${id}/history/`),
      ]);
      setLead(leadRes.data);
      setHistory(histRes.data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmitForApproval() {
    if (!lead) return;
    setActing(true);
    try {
      await api.post(`/leads/${lead.id}/submit/`, {});
      notify(
        lead.approval_status === 'changes_requested'
          ? 'Lead resubmitted for manager approval.'
          : 'Lead submitted for manager approval.'
      );
      await loadData();
    } catch (err) {
      notify(extractApiError(err).message, 'error');
    } finally {
      setActing(false);
    }
  }

  async function handleDecision(type: 'approve' | 'reject' | 'request-changes') {
    if (!lead) return;
    setDecisionError('');
    const note = decisionNote.trim();
    if (type === 'reject' && !note) {
      setDecisionError('A rejection reason is required.');
      return;
    }
    if (type === 'request-changes' && !note) {
      setDecisionError('Please enter a comment describing the requested changes.');
      return;
    }

    setActing(true);
    try {
      const body =
        type === 'reject' ? { reason: note } : { comment: note };
      await api.post(`/leads/${lead.id}/${type}/`, body);
      setDecisionNote('');
      notify(
        type === 'approve'
          ? 'Lead approved.'
          : type === 'reject'
            ? 'Lead rejected with reason recorded.'
            : 'Changes requested from the employee.'
      );
      await loadData();
    } catch (err) {
      setDecisionError(extractApiError(err).message);
    } finally {
      setActing(false);
    }
  }

  async function handleDelete() {
    if (!lead) return;
    setDeleting(true);
    try {
      await api.delete(`/leads/${lead.id}/`);
      notify(`Lead ${lead.lead_code} deleted. History retained in Audit History.`);
      navigate('/leads');
    } catch (err) {
      notify(extractApiError(err).message, 'error');
      setDeleting(false);
    }
  }

  const canEdit =
    Boolean(lead) &&
    (isManager ||
      lead?.created_by_id === user?.id ||
      lead?.assigned_to_id === user?.id);
  const canSubmit =
    canEdit &&
    (lead?.approval_status === 'draft' ||
      lead?.approval_status === 'changes_requested');

  return (
    <AppLayout
      title={lead ? lead.customer_name : 'Lead Details'}
      breadcrumb={lead ? `Leads / ${lead.lead_code}` : 'Leads'}
      action={
        lead ? (
          <div className="flex items-center gap-2">
            <Link
              to="/leads"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Link>
            {canEdit && (
              <Link
                to={`/leads/${lead.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {canSubmit && (
              <button
                type="button"
                disabled={acting}
                onClick={handleSubmitForApproval}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {lead.approval_status === 'changes_requested'
                    ? 'Resubmit'
                    : 'Submit for Approval'}
                </span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {error ? (
        <div className="rounded-lg border border-[#E6C2C1] bg-[#FDF5F5] p-6 text-sm text-[#7D1D19]">
          <p>{error}</p>
          <Link to="/leads" className="mt-3 inline-block font-medium underline">
            Return to leads
          </Link>
        </div>
      ) : loading || !lead ? (
        <div className="h-96 rounded-lg border border-[#E2E5E2] bg-white animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Primary Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Status summary */}
            <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E2E5E2] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#646E68]">{lead.lead_code}</p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#1C211E]">
                    {lead.customer_name}
                  </h2>
                  <p className="mt-1 text-sm text-[#4A544E]">
                    {EVENT_TYPE_LABELS[lead.event_type]}
                    <span aria-hidden="true"> · </span>
                    {formatDate(lead.event_date)}
                    {lead.location ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        {lead.location}
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-[#646E68]">
                    Sales:{' '}
                    <span className={`font-medium ${getSalesStatusTextClass(lead.sales_status)}`}>
                      {SALES_STATUS_LABELS[lead.sales_status]}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#646E68]">
                    Approval:{' '}
                    <span className={`font-medium ${getApprovalStatusTextClass(lead.approval_status)}`}>
                      {APPROVAL_STATUS_LABELS[lead.approval_status]}
                    </span>
                  </p>
                </div>
              </div>

              {(lead.rejection_reason || lead.manager_comments) && (
                <div
                  className={`mt-4 rounded-md border px-4 py-3 text-sm ${
                    lead.approval_status === 'rejected'
                      ? 'border-[#E6C2C1] bg-[#FDF5F5] text-[#7D1D19]'
                      : lead.approval_status === 'changes_requested'
                        ? 'border-[#C9D6E4] bg-[#F4F7FA] text-[#23415F]'
                        : 'border-[#BDD3C5] bg-[#EAF0EC] text-[#1B4332]'
                  }`}
                >
                  <p className="text-xs font-medium">
                    {lead.approval_status === 'rejected'
                      ? 'Rejection reason'
                      : lead.approval_status === 'changes_requested'
                        ? 'Requested changes'
                        : 'Manager comment'}
                    {lead.approved_by_name ? ` · ${lead.approved_by_name}` : ''}
                  </p>
                  <p className="mt-1">
                    {lead.approval_status === 'rejected'
                      ? lead.rejection_reason
                      : lead.manager_comments}
                  </p>
                </div>
              )}

              <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                <div>
                  <dt className="text-xs text-[#646E68]">Phone</dt>
                  <dd className="mt-1 font-mono text-sm text-[#1C211E]">{lead.phone_number}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Email</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">{lead.email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Lead source</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">
                    {LEAD_SOURCE_LABELS[lead.lead_source]}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Expected budget</dt>
                  <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-[#1C211E]">
                    {formatCurrency(lead.expected_budget)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Quoted amount</dt>
                  <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-[#1C211E]">
                    {formatCurrency(lead.quoted_amount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Assigned employee</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">
                    {lead.assigned_to_name || 'Unassigned'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Responsiveness</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">
                    {RESPONSIVENESS_LABELS[lead.customer_responsiveness]}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Buying intent</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">
                    {BUYING_INTENT_LABELS[lead.buying_intent]}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#646E68]">Created by</dt>
                  <dd className="mt-1 text-sm text-[#1C211E]">{lead.created_by_name || '—'}</dd>
                </div>
              </dl>

              <div className="mt-5 border-t border-[#E2E5E2] pt-5 space-y-4">
                <div>
                  <h3 className="text-xs font-medium text-[#646E68]">Full event address</h3>
                  <p className="mt-1 text-sm text-[#1C211E]">
                    {lead.full_address || 'No venue address recorded yet.'}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-[#646E68]">
                    Event requirements & description
                  </h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#1C211E]">
                    {lead.requirements || 'No detailed requirements recorded yet.'}
                  </p>
                </div>
              </div>
            </section>

            {/* Approval History */}
            <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
              <h2 className="font-display text-base font-semibold text-[#1C211E]">
                Approval & Audit History
              </h2>
              <p className="mt-0.5 text-xs text-[#646E68]">
                Chronological record maintained automatically by the backend
              </p>

              {history.length === 0 ? (
                <p className="mt-5 text-sm text-[#646E68]">No history entries yet.</p>
              ) : (
                <ol className="mt-5 divide-y divide-[#E2E5E2]">
                  {history.map((entry) => (
                    <li key={entry.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-[#1C211E]">
                          {AUDIT_ACTION_LABELS[entry.action]}
                          <span className="font-normal text-[#646E68]">
                            {' '}
                            · {entry.actor_name_snapshot || 'System'} (
                            {entry.actor_role_snapshot === 'manager' ? 'Manager' : 'Employee'})
                          </span>
                        </p>
                        <time className="font-mono text-xs tabular-nums text-[#646E68]">
                          {formatDateTime(entry.created_at)}
                        </time>
                      </div>
                      {entry.details && (
                        <p className="mt-1 text-xs leading-relaxed text-[#4A544E]">
                          {entry.details}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          {/* Right Sidebar Column */}
          <div className="lg:col-span-4 space-y-6">
            {/* Automatic Lead Score Breakdown */}
            <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
              <h2 className="font-display text-base font-semibold text-[#1C211E]">
                Lead Score
              </h2>
              <div className="mt-4">
                <ScoreIndicator score={lead.lead_score} priority={lead.priority_label} />
              </div>

              <ul className="mt-5 divide-y divide-[#F0F2F0] text-xs">
                {lead.score_breakdown.map((rule) => (
                  <li
                    key={rule.label}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <span className="flex items-center gap-2 text-[#4A544E]">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          rule.met ? 'text-[#1B5E3A]' : 'text-[#CDD2CD]'
                        }`}
                      />
                      <span>{rule.label}</span>
                    </span>
                    <span
                      className={`font-mono tabular-nums shrink-0 ${
                        rule.met ? 'font-medium text-[#1B5E3A]' : 'text-[#8E9691]'
                      }`}
                    >
                      +{rule.earned}/{rule.max}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Manager Review Panel */}
            {isManager && lead.approval_status === 'pending_approval' && (
              <section className="rounded-lg border border-[#CDD2CD] bg-white p-6">
                <h2 className="font-display text-base font-semibold text-[#1C211E]">
                  Manager Approval Review
                </h2>
                <p className="mt-1 text-xs text-[#646E68]">
                  A reason is required to reject. Comments are required when requesting changes.
                </p>

                {decisionError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-3 py-2 text-xs text-[#7D1D19]"
                  >
                    {decisionError}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="Enter approval comment, requested changes, or rejection reason..."
                  aria-label="Manager review note"
                  className="mt-4 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                />

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleDecision('approve')}
                    className="w-full rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Approve Lead
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleDecision('request-changes')}
                    className="w-full rounded-md border border-[#284B6E] bg-white px-4 py-2 text-sm font-medium text-[#284B6E] hover:bg-[#F4F7FA] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleDecision('reject')}
                    className="w-full rounded-md border border-[#9F2521] bg-white px-4 py-2 text-sm font-medium text-[#9F2521] hover:bg-[#FDF5F5] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Reject Lead
                  </button>
                </div>
              </section>
            )}

            {/* Approval Metadata */}
            <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
              <h2 className="font-display text-sm font-semibold text-[#1C211E]">
                Record Metadata
              </h2>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#646E68]">Created</dt>
                  <dd className="font-mono tabular-nums text-[#1C211E]">
                    {formatDateTime(lead.created_at)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#646E68]">Last updated</dt>
                  <dd className="font-mono tabular-nums text-[#1C211E]">
                    {formatDateTime(lead.updated_at)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#646E68]">Reviewed by</dt>
                  <dd className="text-[#1C211E]">{lead.approved_by_name || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#646E68]">Approval date</dt>
                  <dd className="font-mono tabular-nums text-[#1C211E]">
                    {lead.approval_date ? formatDateTime(lead.approval_date) : '—'}
                  </dd>
                </div>
              </dl>

              {isManager && (
                <div className="mt-5 border-t border-[#E2E5E2] pt-4">
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#E6C2C1] bg-white px-4 py-2 text-xs font-medium text-[#9F2521] hover:bg-[#FDF5F5] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete lead</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete lead"
        description={
          lead
            ? `Permanently delete ${lead.lead_code} for ${lead.customer_name}? Deletion history remains preserved in the Audit History log.`
            : ''
        }
        confirmLabel="Delete lead"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </AppLayout>
  );
}
