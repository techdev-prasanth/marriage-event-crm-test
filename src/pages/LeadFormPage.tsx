import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import type {
  BuyingIntentLevel,
  DirectoryMember,
  EventType,
  Lead,
  LeadSource,
  ResponsivenessLevel,
  SalesStatus,
} from '../types/crm';
import {
  BUYING_INTENT_LABELS,
  EVENT_TYPE_LABELS,
  extractApiError,
  LEAD_SOURCE_LABELS,
  RESPONSIVENESS_LABELS,
  SALES_STATUS_LABELS,
} from '../utils/format';

export function LeadFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { isManager, user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    customer_name: '',
    email: '',
    phone_number: '',
    event_type: 'wedding' as EventType,
    event_date: '',
    location: '',
    full_address: '',
    requirements: '',
    expected_budget: '0',
    quoted_amount: '0',
    lead_source: 'website' as LeadSource,
    customer_responsiveness: 'moderate' as ResponsivenessLevel,
    buying_intent: 'medium' as BuyingIntentLevel,
    sales_status: 'new' as SalesStatus,
    assigned_to_id: user ? String(user.id) : '',
  });

  useEffect(() => {
    api
      .get<DirectoryMember[]>('/team/directory/')
      .then((res) => setMembers(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEdit || !id) return;
    setLoading(true);
    api
      .get<Lead>(`/leads/${id}/`)
      .then((res) => {
        const lead = res.data;
        setForm({
          customer_name: lead.customer_name,
          email: lead.email || '',
          phone_number: lead.phone_number,
          event_type: lead.event_type,
          event_date: lead.event_date || '',
          location: lead.location || '',
          full_address: lead.full_address || '',
          requirements: lead.requirements || '',
          expected_budget: String(lead.expected_budget),
          quoted_amount: String(lead.quoted_amount),
          lead_source: lead.lead_source,
          customer_responsiveness: lead.customer_responsiveness,
          buying_intent: lead.buying_intent,
          sales_status: lead.sales_status,
          assigned_to_id: lead.assigned_to_id ? String(lead.assigned_to_id) : '',
        });
      })
      .catch((err) => {
        setError(extractApiError(err).message);
      })
      .finally(() => setLoading(false));
  }, [isEdit, id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (form.customer_name.trim().length < 2) {
      nextErrors.customer_name = 'Enter the customer name.';
    }
    if (!form.phone_number.trim()) {
      nextErrors.phone_number = 'Enter a phone number.';
    }
    if (Number(form.expected_budget) < 0) {
      nextErrors.expected_budget = 'Expected budget cannot be negative.';
    }
    if (Number(form.quoted_amount) < 0) {
      nextErrors.quoted_amount = 'Quoted amount cannot be negative.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    const payload: Record<string, unknown> = {
      customer_name: form.customer_name.trim(),
      email: form.email.trim(),
      phone_number: form.phone_number.trim(),
      event_type: form.event_type,
      event_date: form.event_date || null,
      location: form.location.trim(),
      full_address: form.full_address.trim(),
      requirements: form.requirements.trim(),
      expected_budget: Number(form.expected_budget || 0),
      quoted_amount: Number(form.quoted_amount || 0),
      lead_source: form.lead_source,
      customer_responsiveness: form.customer_responsiveness,
      buying_intent: form.buying_intent,
      sales_status: form.sales_status,
    };

    if (isManager) {
      payload.assigned_to_id = form.assigned_to_id
        ? Number(form.assigned_to_id)
        : null;
    }

    setSaving(true);
    try {
      const res = isEdit
        ? await api.patch<Lead>(`/leads/${id}/`, payload)
        : await api.post<Lead>('/leads/', payload);
      notify(
        isEdit
          ? `Lead ${res.data.lead_code} updated (score ${res.data.lead_score}/100).`
          : `Lead ${res.data.lead_code} created as Draft (score ${res.data.lead_score}/100).`
      );
      navigate(`/leads/${res.data.id}`);
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppLayout
      title={isEdit ? 'Edit Lead' : 'New Lead'}
      breadcrumb="Leads"
      action={
        <Link
          to={isEdit ? `/leads/${id}` : '/leads'}
          className="rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] transition-colors whitespace-nowrap"
        >
          Cancel
        </Link>
      }
    >
      {loading ? (
        <div className="h-96 rounded-lg border border-[#E2E5E2] bg-white animate-pulse" />
      ) : (
        <form onSubmit={handleSubmit} className="max-w-4xl space-y-6" noValidate>
          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#E6C2C1] bg-[#FDF5F5] px-4 py-3 text-sm text-[#7D1D19]"
            >
              {error}
            </div>
          )}

          {/* Customer Information */}
          <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
            <h2 className="font-display text-base font-semibold text-[#1C211E]">
              Customer Contact
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="lead-name" className="block text-xs font-medium text-[#1C211E]">
                  Customer name *
                </label>
                <input
                  id="lead-name"
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="Elena Brooks"
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
                />
                {fieldErrors.customer_name && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.customer_name}</p>
                )}
              </div>

              <div>
                <label htmlFor="lead-phone" className="block text-xs font-medium text-[#1C211E]">
                  Phone number *
                </label>
                <input
                  id="lead-phone"
                  type="tel"
                  required
                  value={form.phone_number}
                  onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                  placeholder="+1 555 234 5678"
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
                />
                {fieldErrors.phone_number && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.phone_number}</p>
                )}
              </div>

              <div>
                <label htmlFor="lead-email" className="block text-xs font-medium text-[#1C211E]">
                  Email address
                </label>
                <input
                  id="lead-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="elena@example.com"
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none focus:ring-1 focus:ring-[#1B4332]"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.email}</p>
                )}
              </div>
            </div>
          </section>

          {/* Event Details */}
          <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
            <h2 className="font-display text-base font-semibold text-[#1C211E]">
              Event Details
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="lead-event-type" className="block text-xs font-medium text-[#1C211E]">
                  Event type *
                </label>
                <select
                  id="lead-event-type"
                  value={form.event_type}
                  onChange={(e) =>
                    setForm({ ...form, event_type: e.target.value as EventType })
                  }
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                >
                  {Object.entries(EVENT_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-event-date" className="block text-xs font-medium text-[#1C211E]">
                  Event date
                </label>
                <input
                  id="lead-event-date"
                  type="date"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                />
                {fieldErrors.event_date && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.event_date}</p>
                )}
              </div>

              <div>
                <label htmlFor="lead-location" className="block text-xs font-medium text-[#1C211E]">
                  Location / city
                </label>
                <input
                  id="lead-location"
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Austin"
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="lead-address" className="block text-xs font-medium text-[#1C211E]">
                Full event address
              </label>
              <input
                id="lead-address"
                type="text"
                value={form.full_address}
                onChange={(e) => setForm({ ...form, full_address: e.target.value })}
                placeholder="Venue name, street address, city, ZIP"
                className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <div className="mt-4">
              <label htmlFor="lead-requirements" className="block text-xs font-medium text-[#1C211E]">
                Event requirements and description
              </label>
              <textarea
                id="lead-requirements"
                rows={4}
                value={form.requirements}
                onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                placeholder="Describe guest count, decor style, catering, staging, AV lighting, and special requests..."
                className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
              />
              <p className="mt-1 text-xs text-[#646E68]">
                Detailed requirements (30+ characters) contribute 20 points to the automatic lead score.
              </p>
            </div>
          </section>

          {/* Pricing, Scoring Signals & Assignment */}
          <section className="rounded-lg border border-[#E2E5E2] bg-white p-6">
            <h2 className="font-display text-base font-semibold text-[#1C211E]">
              Budget, Qualification & Assignment
            </h2>
            <p className="mt-1 text-xs text-[#646E68]">
              Lead score (0–100) and priority are calculated automatically on the server when you save.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="lead-budget" className="block text-xs font-medium text-[#1C211E]">
                  Expected budget (USD)
                </label>
                <input
                  id="lead-budget"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.expected_budget}
                  onChange={(e) => setForm({ ...form, expected_budget: e.target.value })}
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                />
                {fieldErrors.expected_budget && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.expected_budget}</p>
                )}
              </div>

              <div>
                <label htmlFor="lead-quoted" className="block text-xs font-medium text-[#1C211E]">
                  Quoted amount (USD)
                </label>
                <input
                  id="lead-quoted"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.quoted_amount}
                  onChange={(e) => setForm({ ...form, quoted_amount: e.target.value })}
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                />
                {fieldErrors.quoted_amount && (
                  <p className="mt-1 text-xs text-[#9F2521]">{fieldErrors.quoted_amount}</p>
                )}
              </div>

              <div>
                <label htmlFor="lead-source" className="block text-xs font-medium text-[#1C211E]">
                  Lead source *
                </label>
                <select
                  id="lead-source"
                  value={form.lead_source}
                  onChange={(e) =>
                    setForm({ ...form, lead_source: e.target.value as LeadSource })
                  }
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                >
                  {Object.entries(LEAD_SOURCE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-resp" className="block text-xs font-medium text-[#1C211E]">
                  Customer responsiveness
                </label>
                <select
                  id="lead-resp"
                  value={form.customer_responsiveness}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      customer_responsiveness: e.target.value as ResponsivenessLevel,
                    })
                  }
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                >
                  {Object.entries(RESPONSIVENESS_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-intent" className="block text-xs font-medium text-[#1C211E]">
                  Buying intent
                </label>
                <select
                  id="lead-intent"
                  value={form.buying_intent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      buying_intent: e.target.value as BuyingIntentLevel,
                    })
                  }
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                >
                  {Object.entries(BUYING_INTENT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-sales" className="block text-xs font-medium text-[#1C211E]">
                  Sales lead status
                </label>
                <select
                  id="lead-sales"
                  value={form.sales_status}
                  onChange={(e) =>
                    setForm({ ...form, sales_status: e.target.value as SalesStatus })
                  }
                  className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none"
                >
                  {Object.entries(SALES_STATUS_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {isManager && (
                <div className="sm:col-span-3">
                  <label htmlFor="lead-assignee" className="block text-xs font-medium text-[#1C211E]">
                    Assigned employee
                  </label>
                  <select
                    id="lead-assignee"
                    value={form.assigned_to_id}
                    onChange={(e) =>
                      setForm({ ...form, assigned_to_id: e.target.value })
                    }
                    className="mt-1.5 block w-full rounded-md border border-[#CDD2CD] bg-white px-3 py-2 text-sm text-[#1C211E] focus:border-[#1B4332] focus:outline-none sm:max-w-sm"
                  >
                    <option value="">Unassigned</option>
                    {members.map((member) => (
                      <option key={member.id} value={String(member.id)}>
                        {member.full_name} ({member.role === 'manager' ? 'Manager' : 'Employee'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </section>

          <div className="flex items-center justify-end gap-3">
            <Link
              to={isEdit ? `/leads/${id}` : '/leads'}
              className="rounded-md border border-[#CDD2CD] bg-white px-4 py-2 text-sm font-medium text-[#1C211E] hover:bg-[#F0F2F0] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#1B4332] px-5 py-2 text-sm font-medium text-white hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Create lead'}
            </button>
          </div>
        </form>
      )}
    </AppLayout>
  );
}
