import {
  BUYING_INTENT_LEVELS,
  EVENT_TYPES,
  LEAD_SOURCES,
  RESPONSIVENESS_LEVELS,
  SALES_STATUSES,
  SCORING_RULES,
} from './config.ts';

export interface ScoreBreakdown {
  total: number;
  priority_label: 'high' | 'medium' | 'low';
  rules: {
    label: string;
    earned: number;
    max: number;
    met: boolean;
  }[];
}

export function calculateLeadScore(input: {
  expected_budget: number;
  quoted_amount: number;
  event_date: string | null | undefined;
  requirements: string;
  customer_responsiveness: string;
  buying_intent: string;
}): ScoreBreakdown {
  const budgetMet =
    Number(input.expected_budget) > 0 &&
    Number(input.quoted_amount) > 0 &&
    Number(input.expected_budget) >= Number(input.quoted_amount);

  const eventDateMet = Boolean(input.event_date && input.event_date.trim().length > 0);

  const requirementsMet =
    typeof input.requirements === 'string' &&
    input.requirements.trim().length >= SCORING_RULES.DETAILED_REQUIREMENTS_MIN_LENGTH;

  const responsiveMet = input.customer_responsiveness === 'responsive';
  const intentMet = input.buying_intent === 'high';

  const rules = [
    {
      label: 'Budget covers quoted amount',
      earned: budgetMet ? SCORING_RULES.BUDGET_COVERS_QUOTE_POINTS : 0,
      max: SCORING_RULES.BUDGET_COVERS_QUOTE_POINTS,
      met: budgetMet,
    },
    {
      label: 'Event date provided',
      earned: eventDateMet ? SCORING_RULES.EVENT_DATE_PROVIDED_POINTS : 0,
      max: SCORING_RULES.EVENT_DATE_PROVIDED_POINTS,
      met: eventDateMet,
    },
    {
      label: `Detailed requirements (${SCORING_RULES.DETAILED_REQUIREMENTS_MIN_LENGTH}+ characters)`,
      earned: requirementsMet ? SCORING_RULES.DETAILED_REQUIREMENTS_POINTS : 0,
      max: SCORING_RULES.DETAILED_REQUIREMENTS_POINTS,
      met: requirementsMet,
    },
    {
      label: 'Customer is responsive',
      earned: responsiveMet ? SCORING_RULES.CUSTOMER_RESPONSIVE_POINTS : 0,
      max: SCORING_RULES.CUSTOMER_RESPONSIVE_POINTS,
      met: responsiveMet,
    },
    {
      label: 'High buying intent',
      earned: intentMet ? SCORING_RULES.HIGH_BUYING_INTENT_POINTS : 0,
      max: SCORING_RULES.HIGH_BUYING_INTENT_POINTS,
      met: intentMet,
    },
  ];

  const total = Math.min(
    100,
    rules.reduce((sum, rule) => sum + rule.earned, 0)
  );

  let priority_label: 'high' | 'medium' | 'low' = 'low';
  if (total >= SCORING_RULES.HIGH_PRIORITY_THRESHOLD) {
    priority_label = 'high';
  } else if (total >= SCORING_RULES.MEDIUM_PRIORITY_THRESHOLD) {
    priority_label = 'medium';
  }

  return { total, priority_label, rules };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const cleaned = phone.trim();
  if (!/^[+\d][\d\s\-()]{6,22}$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export function parseNonNegativeMoney(value: unknown): number | null {
  if (value === '' || value === null || value === undefined) return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 1_000_000_000) return null;
  return Math.round(num * 100) / 100;
}

export function isOneOf<T extends readonly string[]>(
  allowed: T,
  value: unknown
): value is T[number] {
  return typeof value === 'string' && allowed.includes(value);
}

export interface LeadInputErrors {
  [field: string]: string;
}

export function validateLeadPayload(
  body: Record<string, unknown>,
  options: { partial?: boolean } = {}
): {
  errors: LeadInputErrors;
  data: {
    customer_name?: string;
    email?: string;
    phone_number?: string;
    event_type?: string;
    requirements?: string;
    event_date?: string | null;
    location?: string;
    full_address?: string;
    expected_budget?: number;
    quoted_amount?: number;
    lead_source?: string;
    customer_responsiveness?: string;
    buying_intent?: string;
    sales_status?: string;
    assigned_to_id?: number | null;
  };
} {
  const errors: LeadInputErrors = {};
  const data: {
    customer_name?: string;
    email?: string;
    phone_number?: string;
    event_type?: string;
    requirements?: string;
    event_date?: string | null;
    location?: string;
    full_address?: string;
    expected_budget?: number;
    quoted_amount?: number;
    lead_source?: string;
    customer_responsiveness?: string;
    buying_intent?: string;
    sales_status?: string;
    assigned_to_id?: number | null;
  } = {};

  const partial = Boolean(options.partial);

  if (!partial || 'customer_name' in body) {
    const val = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
    if (!val || val.length < 2) {
      errors.customer_name = 'Customer name must be at least 2 characters.';
    } else if (val.length > 150) {
      errors.customer_name = 'Customer name cannot exceed 150 characters.';
    } else {
      data.customer_name = val;
    }
  }

  if (!partial || 'email' in body) {
    const val = typeof body.email === 'string' ? body.email.trim() : '';
    if (val && !isValidEmail(val)) {
      errors.email = 'Enter a valid email address.';
    } else {
      data.email = val.toLowerCase();
    }
  }

  if (!partial || 'phone_number' in body) {
    const val = typeof body.phone_number === 'string' ? body.phone_number.trim() : '';
    if (!val || !isValidPhone(val)) {
      errors.phone_number = 'Enter a valid phone number (7 to 15 digits).';
    } else {
      data.phone_number = val;
    }
  }

  if (!partial || 'event_type' in body) {
    if (!isOneOf(EVENT_TYPES, body.event_type)) {
      errors.event_type = 'Select a valid event type.';
    } else {
      data.event_type = body.event_type;
    }
  }

  if (!partial || 'lead_source' in body) {
    if (!isOneOf(LEAD_SOURCES, body.lead_source)) {
      errors.lead_source = 'Select a valid lead source.';
    } else {
      data.lead_source = body.lead_source;
    }
  }

  if (!partial || 'requirements' in body) {
    const val = typeof body.requirements === 'string' ? body.requirements.trim() : '';
    if (val.length > 4000) {
      errors.requirements = 'Requirements cannot exceed 4000 characters.';
    } else {
      data.requirements = val;
    }
  }

  if (!partial || 'event_date' in body) {
    const raw = body.event_date;
    if (raw === null || raw === undefined || raw === '') {
      data.event_date = null;
    } else if (typeof raw === 'string' && isValidDateString(raw.trim())) {
      data.event_date = raw.trim();
    } else {
      errors.event_date = 'Enter a valid event date (YYYY-MM-DD).';
    }
  }

  if (!partial || 'location' in body) {
    const val = typeof body.location === 'string' ? body.location.trim() : '';
    if (val.length > 150) {
      errors.location = 'Location cannot exceed 150 characters.';
    } else {
      data.location = val;
    }
  }

  if (!partial || 'full_address' in body) {
    const val = typeof body.full_address === 'string' ? body.full_address.trim() : '';
    if (val.length > 500) {
      errors.full_address = 'Full address cannot exceed 500 characters.';
    } else {
      data.full_address = val;
    }
  }

  if (!partial || 'expected_budget' in body) {
    const parsed = parseNonNegativeMoney(body.expected_budget);
    if (parsed === null) {
      errors.expected_budget = 'Expected budget must be a non-negative amount.';
    } else {
      data.expected_budget = parsed;
    }
  }

  if (!partial || 'quoted_amount' in body) {
    const parsed = parseNonNegativeMoney(body.quoted_amount);
    if (parsed === null) {
      errors.quoted_amount = 'Quoted amount must be a non-negative amount.';
    } else {
      data.quoted_amount = parsed;
    }
  }

  if (!partial || 'customer_responsiveness' in body) {
    const raw = body.customer_responsiveness ?? 'moderate';
    if (!isOneOf(RESPONSIVENESS_LEVELS, raw)) {
      errors.customer_responsiveness = 'Select a valid customer responsiveness level.';
    } else {
      data.customer_responsiveness = raw;
    }
  }

  if (!partial || 'buying_intent' in body) {
    const raw = body.buying_intent ?? 'medium';
    if (!isOneOf(BUYING_INTENT_LEVELS, raw)) {
      errors.buying_intent = 'Select a valid buying intent level.';
    } else {
      data.buying_intent = raw;
    }
  }

  if (!partial || 'sales_status' in body) {
    const raw = body.sales_status ?? 'new';
    if (!isOneOf(SALES_STATUSES, raw)) {
      errors.sales_status = 'Select a valid sales status.';
    } else {
      data.sales_status = raw;
    }
  }

  if ('assigned_to_id' in body) {
    const raw = body.assigned_to_id;
    if (raw === null || raw === undefined || raw === '') {
      data.assigned_to_id = null;
    } else {
      const id = Number(raw);
      if (!Number.isInteger(id) || id <= 0) {
        errors.assigned_to_id = 'Assigned employee must be a valid user ID.';
      } else {
        data.assigned_to_id = id;
      }
    }
  }

  return { errors, data };
}
