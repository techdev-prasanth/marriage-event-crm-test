import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { extractApiError } from '../utils/format';

export function SignupPage() {
  const { signup } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    business_name: '',
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (form.business_name.trim().length < 2) {
      nextErrors.business_name = 'Enter your business name (at least 2 characters).';
    }
    if (form.full_name.trim().length < 2) {
      nextErrors.full_name = 'Enter your full name.';
    }
    if (!form.email.includes('@')) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (form.password !== form.confirm_password) {
      nextErrors.confirm_password = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await signup(form);
      notify('Business workspace created. Welcome!');
      navigate('/', { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your business workspace"
      subtitle="The first registered account becomes the business manager. Employees are added later from Team settings."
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
            htmlFor="signup-business"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Business name
          </label>
          <input
            id="signup-business"
            type="text"
            required
            value={form.business_name}
            onChange={(e) => setForm({ ...form, business_name: e.target.value })}
            placeholder="Oakwood Events Co."
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
          {fieldErrors.business_name && (
            <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.business_name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-name"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            placeholder="Maya Patel"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
          {fieldErrors.full_name && (
            <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.full_name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-[#1C211E]"
          >
            Work email
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="maya@oakwoodevents.com"
            className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.email}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-password"
              className="block text-sm font-medium text-[#1C211E]"
            >
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Min. 8 characters"
              className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.password}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-confirm"
              className="block text-sm font-medium text-[#1C211E]"
            >
              Confirm password
            </label>
            <input
              id="signup-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={form.confirm_password}
              onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
              placeholder="Repeat password"
              className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3.5 py-2.5 text-sm text-[#1C211E] placeholder:text-[#8E9691] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
            />
            {fieldErrors.confirm_password && (
              <p className="mt-1 text-xs text-[#9F2521]">
                {fieldErrors.confirm_password}
              </p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 w-full rounded-md bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Creating workspace...' : 'Create workspace'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#4A544E]">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-[#1B4332] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
