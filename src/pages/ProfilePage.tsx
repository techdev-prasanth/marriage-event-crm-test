import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import { extractApiError, formatDateTime } from '../utils/format';

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await api.patch('/auth/me/', { full_name: fullName.trim() });
      await refreshProfile();
      notify('Profile updated.');
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppLayout title="Profile" breadcrumb="Account">
      <div className="max-w-2xl space-y-6">
        <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#1C211E]">
            Account Details
          </h2>
          <p className="mt-1 text-sm text-[#646E68]">
            Manage your display name. Roles and workspace assignment are controlled by your business manager.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-y border-[#E2E5E2] py-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-[#646E68]">Workspace</dt>
              <dd className="mt-1 text-sm font-medium text-[#1C211E]">
                {user?.organization_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#646E68]">Role</dt>
              <dd className="mt-1 text-sm font-medium text-[#1B4332]">
                {user?.role === 'manager' ? 'Manager' : 'Employee'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#646E68]">Email</dt>
              <dd className="mt-1 text-sm text-[#1C211E]">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#646E68]">Member since</dt>
              <dd className="mt-1 font-mono text-xs tabular-nums text-[#4A544E]">
                {formatDateTime(user?.created_at)}
              </dd>
            </div>
          </dl>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-4 py-3 text-sm text-[#7D1D19]"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-sm font-medium text-[#1C211E]"
              >
                Full name
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </AppLayout>
  );
}
