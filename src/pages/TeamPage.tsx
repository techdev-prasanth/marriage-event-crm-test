import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import type { UserProfile, UserRole } from '../types/crm';
import { extractApiError, formatDateTime } from '../utils/format';

export function TeamPage() {
  const { isManager, user } = useAuth();
  const { notify } = useToast();

  const [members, setMembers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'employee' as UserRole,
  });
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get<UserProfile[]>('/team/');
      setMembers(res.data);
    } catch (err) {
      setLoadError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isManager) {
      loadTeam();
    } else {
      setLoading(false);
    }
  }, [isManager, loadTeam]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    setCreating(true);
    try {
      await api.post('/team/', form);
      notify(`Added ${form.full_name} to your team.`);
      setForm({ full_name: '', email: '', password: '', role: 'employee' });
      await loadTeam();
    } catch (err) {
      const parsed = extractApiError(err);
      setFormError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setCreating(false);
    }
  }

  if (!isManager) {
    return (
      <AppLayout title="Team" breadcrumb="Workspace">
        <div className="rounded-lg border border-[#E2E5E2] bg-white p-8 text-center">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Manager access required
          </h2>
          <p className="mt-2 text-sm text-[#4A544E]">
            Only managers can view and create team accounts for {user?.organization_name}.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Team" breadcrumb="Workspace">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-8 rounded-lg border border-[#E2E5E2] bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1C211E]">
                Workspace Members
              </h2>
              <p className="mt-0.5 text-xs text-[#646E68]">
                {user?.organization_name}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{members.length}</span> accounts
              </p>
            </div>
          </div>

          {loadError ? (
            <div className="p-6 text-sm text-[#9F2521]">{loadError}</div>
          ) : loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-10 rounded bg-[#F0F2F0] animate-pulse" />
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#646E68]">
              No team members yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E5E2] bg-[#FAFBF9] text-xs font-medium text-[#646E68]">
                  <tr>
                    <th className="px-6 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Assigned</th>
                    <th className="px-6 py-3 text-right">Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5E2]">
                  {members.map((member) => (
                    <tr key={member.id} className="hover:bg-[#FAFBF9] transition-colors">
                      <td className="px-6 py-3.5 font-medium text-[#1C211E] whitespace-nowrap">
                        {member.full_name}
                      </td>
                      <td className="px-4 py-3.5 text-[#4A544E] whitespace-nowrap">
                        {member.email}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            member.role === 'manager'
                              ? 'text-[#1B4332]'
                              : 'text-[#4A544E]'
                          }`}
                        >
                          {member.role === 'manager' ? 'Manager' : 'Employee'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#4A544E]">
                        {member.assigned_leads_count ?? 0}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums text-[#646E68] whitespace-nowrap">
                        {formatDateTime(member.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 rounded-lg border border-[#E2E5E2] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Add Team Member
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#646E68]">
            Create an employee or manager account directly inside your workspace. Share the email and temporary password with them to sign in.
          </p>

          <form onSubmit={handleCreate} className="mt-5 space-y-4" noValidate>
            {formError && (
              <div
                role="alert"
                className="rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-3 py-2.5 text-xs text-[#7D1D19]"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="team-name"
                className="block text-xs font-medium text-[#1C211E]"
              >
                Full name
              </label>
              <input
                id="team-name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Sam Rivera"
                className="mt-1 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              />
              {fieldErrors.full_name && (
                <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.full_name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="team-email"
                className="block text-xs font-medium text-[#1C211E]"
              >
                Email address
              </label>
              <input
                id="team-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="sam@company.com"
                className="mt-1 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="team-password"
                className="block text-xs font-medium text-[#1C211E]"
              >
                Temporary password
              </label>
              <input
                id="team-password"
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min. 8 characters"
                className="mt-1 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.password}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="team-role"
                className="block text-xs font-medium text-[#1C211E]"
              >
                Role
              </label>
              <select
                id="team-role"
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
                className="mt-1 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              >
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
              </select>
              {fieldErrors.role && (
                <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.role}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
            >
              {creating ? 'Creating account...' : 'Create account'}
            </button>
          </form>
        </section>
      </div>
    </AppLayout>
  );
}
