import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { extractApiError } from '../utils/format';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const uid = searchParams.get('uid') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('Enter the reset token from the server console email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/password-reset/confirm/', {
        uid: uid || undefined,
        token: token.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      notify('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Paste the reset token from your email link and choose a new password."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            htmlFor="reset-token"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Reset token
          </label>
          <input
            id="reset-token"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste token from reset link"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 font-mono text-xs text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
        </div>

        <div>
          <label
            htmlFor="reset-new-password"
            className="block text-sm font-medium text-[#1C211E]"
          >
            New password
          </label>
          <input
            id="reset-new-password"
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 8 characters"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Confirm new password
          </label>
          <input
            id="reset-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat new password"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? 'Updating password...' : 'Reset password'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#4A544E]">
        <Link to="/login" className="font-medium text-[#1B4332] hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
