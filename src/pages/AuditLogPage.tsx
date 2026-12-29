import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import type { AuditLogEntry } from '../types/crm';
import { AUDIT_ACTION_LABELS, extractApiError, formatDateTime } from '../utils/format';

export function AuditLogPage() {
  const { isManager } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isManager) {
      setLoading(false);
      return;
    }
    api
      .get<AuditLogEntry[]>('/audit-logs/')
      .then((res) => setLogs(res.data))
      .catch((err) => setError(extractApiError(err).message))
      .finally(() => setLoading(false));
  }, [isManager]);

  if (!isManager) {
    return (
      <AppLayout title="Audit History" breadcrumb="Workspace">
        <div className="rounded-lg border border-[#E2E5E2] bg-white p-8 text-center">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Manager access required
          </h2>
          <p className="mt-2 text-sm text-[#4A544E]">
            Only managers can view the organization-wide audit log.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Audit History" breadcrumb="Organization log">
      <section className="rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
        <div className="border-b border-[#E2E5E2] px-6 py-4">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Immutable Activity Log
          </h2>
          <p className="mt-0.5 text-xs text-[#646E68]">
            Records lead creations, updates, submissions, approvals, rejections, and preserved deletion snapshots.
          </p>
        </div>

        {error ? (
          <div className="p-6 text-sm text-[#9F2521]">{error}</div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 rounded bg-[#F0F2F0] animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#646E68]">
            No activity recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5E2] bg-[#FAFBF9] text-xs font-medium text-[#646E68]">
                <tr>
                  <th className="px-6 py-3 whitespace-nowrap">Timestamp</th>
                  <th className="px-4 py-3 whitespace-nowrap">Lead</th>
                  <th className="px-4 py-3 whitespace-nowrap">Action</th>
                  <th className="px-4 py-3 whitespace-nowrap">Performed By</th>
                  <th className="px-6 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E2]">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAFBF9] transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs tabular-nums text-[#646E68] whitespace-nowrap">
                      {formatDateTime(entry.created_at)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {entry.lead_id ? (
                        <Link
                          to={`/leads/${entry.lead_id}`}
                          className="font-mono text-xs font-medium text-[#1B4332] hover:underline"
                        >
                          {entry.lead_code_snapshot}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-[#646E68]">
                          {entry.lead_code_snapshot} (deleted)
                        </span>
                      )}
                      {entry.customer_name_snapshot && (
                        <p className="text-xs text-[#4A544E]">
                          {entry.customer_name_snapshot}
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-xs font-medium whitespace-nowrap ${
                        entry.action === 'lead_deleted' || entry.action === 'lead_rejected'
                          ? 'text-[#9F2521]'
                          : entry.action === 'lead_approved'
                            ? 'text-[#1B5E3A]'
                            : entry.action === 'changes_requested'
                              ? 'text-[#284B6E]'
                              : 'text-[#1C211E]'
                      }`}
                    >
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A544E] whitespace-nowrap">
                      {entry.actor_name_snapshot || 'System'}
                      <span aria-hidden="true"> · </span>
                      {entry.actor_role_snapshot === 'manager' ? 'Manager' : 'Employee'}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-[#4A544E] max-w-md">
                      {entry.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppLayout>
  );
}
