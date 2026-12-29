"""
Configurable automatic lead scoring rules (Total = 100 points).
Update weights or thresholds here to adjust scoring behavior across the backend.
"""

BUDGET_COVERS_QUOTE_POINTS = 30
EVENT_DATE_PROVIDED_POINTS = 20
DETAILED_REQUIREMENTS_POINTS = 20
DETAILED_REQUIREMENTS_MIN_LENGTH = 30
CUSTOMER_RESPONSIVE_POINTS = 15
HIGH_BUYING_INTENT_POINTS = 15

HIGH_PRIORITY_THRESHOLD = 70
MEDIUM_PRIORITY_THRESHOLD = 40


def calculate_lead_score(lead):
    """Returns (score, priority_label, breakdown_list) for a Lead instance."""
    budget = lead.expected_budget or 0
    quoted = lead.quoted_amount or 0
    budget_met = budget > 0 and quoted > 0 and budget >= quoted
    date_met = bool(lead.event_date)
    req_met = len((lead.requirements or "").strip()) >= DETAILED_REQUIREMENTS_MIN_LENGTH
    responsive_met = lead.customer_responsiveness == "responsive"
    intent_met = lead.buying_intent == "high"

    breakdown = [
        {
            "label": "Budget covers quoted amount",
            "earned": BUDGET_COVERS_QUOTE_POINTS if budget_met else 0,
            "max": BUDGET_COVERS_QUOTE_POINTS,
            "met": budget_met,
        },
        {
            "label": "Event date provided",
            "earned": EVENT_DATE_PROVIDED_POINTS if date_met else 0,
            "max": EVENT_DATE_PROVIDED_POINTS,
            "met": date_met,
        },
        {
            "label": f"Detailed requirements ({DETAILED_REQUIREMENTS_MIN_LENGTH}+ characters)",
            "earned": DETAILED_REQUIREMENTS_POINTS if req_met else 0,
            "max": DETAILED_REQUIREMENTS_POINTS,
            "met": req_met,
        },
        {
            "label": "Customer is responsive",
            "earned": CUSTOMER_RESPONSIVE_POINTS if responsive_met else 0,
            "max": CUSTOMER_RESPONSIVE_POINTS,
            "met": responsive_met,
        },
        {
            "label": "High buying intent",
            "earned": HIGH_BUYING_INTENT_POINTS if intent_met else 0,
            "max": HIGH_BUYING_INTENT_POINTS,
            "met": intent_met,
        },
    ]

    score = min(100, sum(item["earned"] for item in breakdown))
    if score >= HIGH_PRIORITY_THRESHOLD:
        priority = "high"
    elif score >= MEDIUM_PRIORITY_THRESHOLD:
        priority = "medium"
    else:
        priority = "low"

    return score, priority, breakdown
