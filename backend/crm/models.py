from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction

from .scoring import calculate_lead_score


class Organization(models.Model):
    name = models.CharField(max_length=160)
    lead_sequence = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def next_lead_code(self):
        with transaction.atomic():
            org = Organization.objects.select_for_update().get(pk=self.pk)
            org.lead_sequence += 1
            org.save(update_fields=["lead_sequence", "updated_at"])
            return f"LD-{org.lead_sequence:04d}"


class UserProfile(models.Model):
    ROLE_MANAGER = "manager"
    ROLE_EMPLOYEE = "employee"
    ROLE_CHOICES = [
        (ROLE_MANAGER, "Manager"),
        (ROLE_EMPLOYEE, "Employee"),
    ]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="members",
    )
    full_name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_EMPLOYEE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["organization", "role"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.role})"

    @property
    def is_manager(self):
        return self.role == self.ROLE_MANAGER


class Lead(models.Model):
    EVENT_TYPE_CHOICES = [
        ("wedding", "Wedding"),
        ("engagement", "Engagement"),
        ("birthday", "Birthday"),
        ("corporate_event", "Corporate Event"),
        ("shop_opening", "Shop Opening"),
        ("college_function", "College Function"),
        ("other", "Other"),
    ]

    LEAD_SOURCE_CHOICES = [
        ("website", "Website"),
        ("instagram", "Instagram"),
        ("facebook", "Facebook"),
        ("referral", "Referral"),
        ("phone_call", "Phone Call"),
        ("walk_in", "Walk-in"),
    ]

    RESPONSIVENESS_CHOICES = [
        ("responsive", "Responsive"),
        ("moderate", "Moderate"),
        ("unresponsive", "Unresponsive"),
    ]

    BUYING_INTENT_CHOICES = [
        ("high", "High"),
        ("medium", "Medium"),
        ("low", "Low"),
    ]

    SALES_STATUS_CHOICES = [
        ("new", "New"),
        ("contacted", "Contacted"),
        ("qualified", "Qualified"),
        ("proposal_sent", "Proposal Sent"),
        ("won", "Won"),
        ("lost", "Lost"),
    ]

    APPROVAL_STATUS_CHOICES = [
        ("draft", "Draft"),
        ("pending_approval", "Pending Approval"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("changes_requested", "Changes Requested"),
    ]

    PRIORITY_CHOICES = [
        ("high", "High"),
        ("medium", "Medium"),
        ("low", "Low"),
    ]

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="leads",
    )
    lead_code = models.CharField(max_length=32)
    customer_name = models.CharField(max_length=150)
    email = models.EmailField(blank=True, default="")
    phone_number = models.CharField(max_length=30)
    event_type = models.CharField(max_length=30, choices=EVENT_TYPE_CHOICES)
    requirements = models.TextField(blank=True, default="")
    event_date = models.DateField(null=True, blank=True)
    location = models.CharField(max_length=150, blank=True, default="")
    full_address = models.TextField(blank=True, default="")
    expected_budget = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    quoted_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    lead_source = models.CharField(max_length=30, choices=LEAD_SOURCE_CHOICES)
    customer_responsiveness = models.CharField(
        max_length=20,
        choices=RESPONSIVENESS_CHOICES,
        default="moderate",
    )
    buying_intent = models.CharField(
        max_length=20,
        choices=BUYING_INTENT_CHOICES,
        default="medium",
    )
    lead_score = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    priority_label = models.CharField(
        max_length=10,
        choices=PRIORITY_CHOICES,
        default="low",
    )
    sales_status = models.CharField(
        max_length=20,
        choices=SALES_STATUS_CHOICES,
        default="new",
    )
    approval_status = models.CharField(
        max_length=25,
        choices=APPROVAL_STATUS_CHOICES,
        default="draft",
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_leads",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_leads",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_leads",
    )
    approval_date = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default="")
    manager_comments = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "lead_code"],
                name="unique_lead_code_per_org",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "sales_status"]),
            models.Index(fields=["organization", "approval_status"]),
            models.Index(fields=["organization", "lead_score"]),
            models.Index(fields=["organization", "event_date"]),
        ]

    def __str__(self):
        return f"{self.lead_code} - {self.customer_name}"

    def save(self, *args, **kwargs):
        if not self.lead_code and self.organization_id:
            self.lead_code = self.organization.next_lead_code()
        score, priority, _ = calculate_lead_score(self)
        self.lead_score = score
        self.priority_label = priority
        super().save(*args, **kwargs)


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ("lead_created", "Lead Created"),
        ("lead_updated", "Lead Updated"),
        ("lead_deleted", "Lead Deleted"),
        ("lead_submitted", "Lead Submitted for Approval"),
        ("lead_approved", "Lead Approved"),
        ("lead_rejected", "Lead Rejected"),
        ("changes_requested", "Changes Requested"),
        ("lead_resubmitted", "Lead Resubmitted"),
    ]

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="audit_logs",
    )
    # Keep snapshots so deletion history remains intact after lead removal.
    lead = models.ForeignKey(
        Lead,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    lead_id_snapshot = models.IntegerField()
    lead_code_snapshot = models.CharField(max_length=32)
    customer_name_snapshot = models.CharField(max_length=150, blank=True, default="")
    action = models.CharField(max_length=30, choices=ACTION_CHOICES)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_actions",
    )
    actor_name_snapshot = models.CharField(max_length=150, blank=True, default="")
    actor_role_snapshot = models.CharField(max_length=20, blank=True, default="")
    details = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["organization", "created_at"]),
            models.Index(fields=["organization", "lead_id_snapshot"]),
        ]

    def __str__(self):
        return f"{self.lead_code_snapshot} · {self.action}"
