export type UserRole = 'manager' | 'employee';

export type EventType =
  | 'wedding'
  | 'engagement'
  | 'birthday'
  | 'corporate_event'
  | 'shop_opening'
  | 'college_function'
  | 'other';

export type LeadSource =
  | 'website'
  | 'instagram'
  | 'facebook'
  | 'referral'
  | 'phone_call'
  | 'walk_in';

export type SalesStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal_sent'
  | 'won'
  | 'lost';

export type ApprovalStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'changes_requested';

export type ResponsivenessLevel = 'responsive' | 'moderate' | 'unresponsive';
export type BuyingIntentLevel = 'high' | 'medium' | 'low';
export type PriorityLabel = 'high' | 'medium' | 'low';

export interface UserProfile {
  id: number;
  organization_id: number;
  organization_name: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  assigned_leads_count?: number;
}

export interface DirectoryMember {
  id: number;
  full_name: string;
  role: UserRole;
}

export interface ScoreRuleItem {
  label: string;
  earned: number;
  max: number;
  met: boolean;
}

export interface Lead {
  id: number;
  organization_id: number;
  lead_code: string;
  customer_name: string;
  email: string;
  phone_number: string;
  event_type: EventType;
  requirements: string;
  event_date: string | null;
  location: string;
  full_address: string;
  expected_budget: number;
  quoted_amount: number;
  lead_source: LeadSource;
  customer_responsiveness: ResponsivenessLevel;
  buying_intent: BuyingIntentLevel;
  lead_score: number;
  priority_label: PriorityLabel;
  score_breakdown: ScoreRuleItem[];
  sales_status: SalesStatus;
  approval_status: ApprovalStatus;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  created_by_id: number | null;
  created_by_name: string | null;
  approved_by_id: number | null;
  approved_by_name: string | null;
  approval_date: string | null;
  rejection_reason: string;
  manager_comments: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedLeads {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: Lead[];
}

export interface AuditLogEntry {
  id: number;
  organization_id: number;
  lead_id: number | null;
  lead_id_snapshot: number;
  lead_code_snapshot: string;
  customer_name_snapshot: string;
  action:
    | 'lead_created'
    | 'lead_updated'
    | 'lead_deleted'
    | 'lead_submitted'
    | 'lead_approved'
    | 'lead_rejected'
    | 'changes_requested'
    | 'lead_resubmitted';
  actor_id: number | null;
  actor_name_snapshot: string;
  actor_role_snapshot: string;
  details: string;
  created_at: string;
}

export interface DashboardData {
  scope: 'organization' | 'assigned';
  summary: {
    total_leads: number;
    new_leads: number;
    pending_approvals: number;
    approved_leads: number;
    won_leads: number;
    lost_leads: number;
    total_quoted_amount: number;
    priority_breakdown: {
      high: number;
      medium: number;
      low: number;
    };
  };
  status_breakdown: {
    status: SalesStatus;
    count: number;
  }[];
  recent_leads: Lead[];
  high_priority_leads: Lead[];
  pending_approval_list: Lead[];
}
