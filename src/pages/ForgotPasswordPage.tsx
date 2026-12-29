import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { AuthLayout } from '../layouts/AuthLayout';
import { extractApiError } from '../utils/format';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmittedMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/password-reset/', { email: email.trim() });
      setSubmittedMessage(
        res.data?.detail ||
          'If an account exists for that email address, password reset instructions have been written to the server console.'
      );
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your work email. In local development, the reset link is printed directly to the server console."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && (
          <div
            role="alert"
            className="rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-4 py-3 text-sm text-[#7D1D19]"
          >
            {error}
          </div>
        )}

        {submittedMessage && (
          <div
            role="status"
            className="rounded-md border border-[#BDD3C5] bg-[#EAF0EC] px-4 py-3 text-sm text-[#1B4332]"
          >
            <p>{submittedMessage}</p>
            <p className="mt-2 text-xs text-[#2D5A46]">
              Have a reset token?{' '}
              <Link to="/reset-password" className="font-medium underline">
                Enter it on the reset page
              </Link>
              .
            </p>
          </div>
        )}

        <div>
          <label
            htmlFor="forgot-email"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? 'Sending instructions...' : 'Send reset instructions'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#4A544E]">
        Remembered your password?{' '}
        <Link to="/login" className="font-medium text-[#1B4332] hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
