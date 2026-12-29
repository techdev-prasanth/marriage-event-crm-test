import type {
  ApprovalStatus,
  AuditLogEntry,
  BuyingIntentLevel,
  EventType,
  LeadSource,
  PriorityLabel,
  ResponsivenessLevel,
  SalesStatus,
} from '../types/crm';

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  wedding: 'Wedding',
  engagement: 'Engagement',
  birthday: 'Birthday',
  corporate_event: 'Corporate Event',
  shop_opening: 'Shop Opening',
  college_function: 'College Function',
  other: 'Other',
};

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  website: 'Website',
  instagram: 'Instagram',
  facebook: 'Facebook',
  referral: 'Referral',
  phone_call: 'Phone Call',
  walk_in: 'Walk-in',
};

export const SALES_STATUS_LABELS: Record<SalesStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal_sent: 'Proposal Sent',
  won: 'Won',
  lost: 'Lost',
};

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  changes_requested: 'Changes Requested',
};

export const RESPONSIVENESS_LABELS: Record<ResponsivenessLevel, string> = {
  responsive: 'Responsive',
  moderate: 'Moderate',
  unresponsive: 'Unresponsive',
};

export const BUYING_INTENT_LABELS: Record<BuyingIntentLevel, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const PRIORITY_LABELS: Record<PriorityLabel, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const AUDIT_ACTION_LABELS: Record<AuditLogEntry['action'], string> = {
  lead_created: 'Lead Created',
  lead_updated: 'Lead Updated',
  lead_deleted: 'Lead Deleted',
  lead_submitted: 'Submitted for Approval',
  lead_approved: 'Approved',
  lead_rejected: 'Rejected',
  changes_requested: 'Changes Requested',
  lead_resubmitted: 'Resubmitted for Approval',
};

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not set';
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function getSalesStatusTextClass(status: SalesStatus): string {
  switch (status) {
    case 'won':
      return 'text-[#1B5E3A]';
    case 'lost':
      return 'text-[#9F2521]';
    case 'qualified':
    case 'proposal_sent':
      return 'text-[#284B6E]';
    case 'contacted':
      return 'text-[#8F5C00]';
    default:
      return 'text-[#545F59]';
  }
}

export function getApprovalStatusTextClass(status: ApprovalStatus): string {
  switch (status) {
    case 'approved':
      return 'text-[#1B5E3A]';
    case 'pending_approval':
      return 'text-[#8F5C00]';
    case 'rejected':
      return 'text-[#9F2521]';
    case 'changes_requested':
      return 'text-[#284B6E]';
    default:
      return 'text-[#545F59]';
  }
}

export function getPriorityColorClass(priority: PriorityLabel): string {
  switch (priority) {
    case 'high':
      return 'text-[#1B5E3A]';
    case 'medium':
      return 'text-[#8F5C00]';
    default:
      return 'text-[#646E68]';
  }
}

export function extractApiError(err: unknown): {
  message: string;
  fields: Record<string, string>;
} {
  if (err && typeof err === 'object' && 'response' in err) {
    const response = (err as { response?: { data?: any } }).response;
    const data = response?.data;
    if (data && typeof data === 'object') {
      const fields: Record<string, string> = {};
      if (data.errors && typeof data.errors === 'object') {
        for (const [key, val] of Object.entries(data.errors)) {
          fields[key] = Array.isArray(val) ? String(val[0]) : String(val);
        }
      }
      return {
        message: typeof data.detail === 'string' ? data.detail : 'Request could not be completed.',
        fields,
      };
    }
  }
  return {
    message: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
    fields: {},
  };
}
