from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db.models import Count, Q, Sum
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import AuditLog, Lead, UserProfile
from .permissions import CanManageLead, IsManager
from .serializers import (
    AuditLogSerializer,
    EmailTokenObtainPairSerializer,
    LeadSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    SignupSerializer,
    TeamMemberSerializer,
    serialize_user_profile,
)

User = get_user_model()


def log_audit(organization, lead, action_name, user, details):
    profile = user.profile
    return AuditLog.objects.create(
        organization=organization,
        lead=lead,
        lead_id_snapshot=lead.id,
        lead_code_snapshot=lead.lead_code,
        customer_name_snapshot=lead.customer_name,
        action=action_name,
        actor=user,
        actor_name_snapshot=profile.full_name,
        actor_role_snapshot=profile.role,
        details=details,
    )


class SignupView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": serialize_user_profile(user),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]
    serializer_class = EmailTokenObtainPairSerializer


class RefreshTokenView(TokenRefreshView):
    permission_classes = [AllowAny]


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(serialize_user_profile(request.user))

    def patch(self, request):
        full_name = (request.data.get("full_name") or "").strip()
        if len(full_name) < 2 or len(full_name) > 150:
            return Response(
                {"detail": "Full name must be between 2 and 150 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.profile.full_name = full_name
        request.user.profile.save(update_fields=["full_name", "updated_at"])
        return Response(serialize_user_profile(request.user))


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()

        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_link = (
                f"{settings.FRONTEND_URL.rstrip('/')}/reset-password"
                f"?uid={uid}&token={token}"
            )
            send_mail(
                subject="Reset your Verdant Events CRM password",
                message=(
                    f"Hi {user.profile.full_name},\n\n"
                    f"Use the link below to reset your password:\n{reset_link}\n\n"
                    "If you did not request this, you can safely ignore this message."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )

        return Response(
            {
                "detail": (
                    "If an account exists for that email address, password reset "
                    "instructions have been sent to the console email backend."
                )
            }
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uid_b64 = serializer.validated_data.get("uid", "")
        token = serializer.validated_data["token"]

        try:
            uid = force_str(urlsafe_base64_decode(uid_b64))
            user = User.objects.get(pk=uid, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response(
                {"detail": "This password reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not default_token_generator.check_token(user, token):
            return Response(
                {"detail": "This password reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(serializer.validated_data["new_password"])
        user.save()
        return Response(
            {"detail": "Password has been reset. Please sign in with your new password."}
        )


class TeamView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsManager]
    serializer_class = TeamMemberSerializer
    pagination_class = None

    def get_queryset(self):
        org = self.request.user.profile.organization
        return (
            UserProfile.objects.filter(organization=org)
            .select_related("user", "organization")
            .annotate(
                assigned_leads_count=Count(
                    "user__assigned_leads",
                    filter=Q(user__assigned_leads__organization=org),
                )
            )
            .order_by("role", "full_name")
        )


class TeamDirectoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        org = request.user.profile.organization
        members = (
            UserProfile.objects.filter(organization=org, user__is_active=True)
            .select_related("user")
            .order_by("full_name")
        )
        return Response(
            [
                {"id": m.user_id, "full_name": m.full_name, "role": m.role}
                for m in members
            ]
        )


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = request.user.profile
        org = profile.organization
        qs = Lead.objects.filter(organization=org).select_related(
            "assigned_to__profile",
            "created_by__profile",
            "approved_by__profile",
        )
        if not profile.is_manager:
            qs = qs.filter(Q(created_by=request.user) | Q(assigned_to=request.user))

        agg = qs.aggregate(
            total_leads=Count("id"),
            new_leads=Count("id", filter=Q(sales_status="new")),
            pending_approvals=Count("id", filter=Q(approval_status="pending_approval")),
            approved_leads=Count("id", filter=Q(approval_status="approved")),
            won_leads=Count("id", filter=Q(sales_status="won")),
            lost_leads=Count("id", filter=Q(sales_status="lost")),
            total_quoted_amount=Sum("quoted_amount"),
            high=Count("id", filter=Q(priority_label="high")),
            medium=Count("id", filter=Q(priority_label="medium")),
            low=Count("id", filter=Q(priority_label="low")),
        )

        status_breakdown = [
            {
                "status": key,
                "count": qs.filter(sales_status=key).count(),
            }
            for key, _ in Lead.SALES_STATUS_CHOICES
        ]

        ctx = {"request": request}
        pending_list = (
            LeadSerializer(
                qs.filter(approval_status="pending_approval").order_by("updated_at")[:6],
                many=True,
                context=ctx,
            ).data
            if profile.is_manager
            else []
        )

        return Response(
            {
                "scope": "organization" if profile.is_manager else "assigned",
                "summary": {
                    "total_leads": agg["total_leads"] or 0,
                    "new_leads": agg["new_leads"] or 0,
                    "pending_approvals": agg["pending_approvals"] or 0,
                    "approved_leads": agg["approved_leads"] or 0,
                    "won_leads": agg["won_leads"] or 0,
                    "lost_leads": agg["lost_leads"] or 0,
                    "total_quoted_amount": float(agg["total_quoted_amount"] or 0),
                    "priority_breakdown": {
                        "high": agg["high"] or 0,
                        "medium": agg["medium"] or 0,
                        "low": agg["low"] or 0,
                    },
                },
                "status_breakdown": status_breakdown,
                "recent_leads": LeadSerializer(qs.order_by("-created_at")[:6], many=True, context=ctx).data,
                "high_priority_leads": LeadSerializer(
                    qs.filter(priority_label="high").order_by("-lead_score", "event_date")[:5],
                    many=True,
                    context=ctx,
                ).data,
                "pending_approval_list": pending_list,
            }
        )


class LeadViewSet(viewsets.ModelViewSet):
    serializer_class = LeadSerializer
    permission_classes = [IsAuthenticated, CanManageLead]

    def get_queryset(self):
        org = self.request.user.profile.organization
        qs = Lead.objects.filter(organization=org).select_related(
            "assigned_to__profile",
            "created_by__profile",
            "approved_by__profile",
        )

        params = self.request.query_params
        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(lead_code__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(phone_number__icontains=search)
                | Q(email__icontains=search)
                | Q(event_type__icontains=search)
                | Q(location__icontains=search)
            )

        for field in ("sales_status", "approval_status", "event_type", "lead_source"):
            value = params.get(field)
            if value:
                qs = qs.filter(**{field: value})

        assigned_to = params.get("assigned_to")
        if assigned_to == "unassigned":
            qs = qs.filter(assigned_to__isnull=True)
        elif assigned_to and assigned_to.isdigit():
            qs = qs.filter(assigned_to_id=int(assigned_to))

        priority = params.get("priority")
        if priority in ("high", "medium", "low"):
            qs = qs.filter(priority_label=priority)

        min_score = params.get("min_score")
        if min_score and min_score.isdigit():
            qs = qs.filter(lead_score__gte=int(min_score))

        max_score = params.get("max_score")
        if max_score and max_score.isdigit():
            qs = qs.filter(lead_score__lte=int(max_score))

        allowed_ordering = {
            "created_at",
            "-created_at",
            "event_date",
            "-event_date",
            "quoted_amount",
            "-quoted_amount",
            "expected_budget",
            "-expected_budget",
            "lead_score",
            "-lead_score",
        }
        ordering = params.get("ordering", "-created_at")
        return qs.order_by(ordering if ordering in allowed_ordering else "-created_at")

    def perform_create(self, serializer):
        profile = self.request.user.profile
        assigned_to_id = serializer.validated_data.pop("assigned_to_id", None)
        assigned_user = self.request.user
        if profile.is_manager and "assigned_to_id" in self.request.data:
            assigned_user = (
                User.objects.filter(pk=assigned_to_id).first()
                if assigned_to_id
                else None
            )

        lead = serializer.save(
            organization=profile.organization,
            created_by=self.request.user,
            assigned_to=assigned_user,
            approval_status="draft",
        )
        log_audit(
            profile.organization,
            lead,
            "lead_created",
            self.request.user,
            f"Created lead {lead.lead_code} as Draft (score {lead.lead_score}/100, {lead.priority_label} priority).",
        )

    def perform_update(self, serializer):
        lead = self.get_object()
        profile = self.request.user.profile
        assigned_to_id = serializer.validated_data.pop("assigned_to_id", None)
        extra = {}
        if "assigned_to_id" in self.request.data:
            if not profile.is_manager and assigned_to_id != lead.assigned_to_id:
                raise PermissionDenied("Only managers can reassign leads.")
            if profile.is_manager:
                extra["assigned_to"] = (
                    User.objects.filter(pk=assigned_to_id).first()
                    if assigned_to_id
                    else None
                )

        updated = serializer.save(**extra)
        log_audit(
            profile.organization,
            updated,
            "lead_updated",
            self.request.user,
            f"Updated lead {updated.lead_code} (score {updated.lead_score}/100).",
        )

    def perform_destroy(self, instance):
        if not self.request.user.profile.is_manager:
            raise PermissionDenied("Only managers can delete leads.")
        log_audit(
            instance.organization,
            instance,
            "lead_deleted",
            self.request.user,
            f"Deleted lead {instance.lead_code} for {instance.customer_name}.",
        )
        instance.delete()

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        lead = self.get_object()
        if lead.approval_status not in ("draft", "changes_requested"):
            return Response(
                {"detail": "Only Draft or Changes Requested leads can be submitted."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        is_resubmit = lead.approval_status == "changes_requested"
        lead.approval_status = "pending_approval"
        lead.save(update_fields=["approval_status", "updated_at"])
        note = (request.data.get("comment") or "").strip()
        log_audit(
            lead.organization,
            lead,
            "lead_resubmitted" if is_resubmit else "lead_submitted",
            request.user,
            f"{'Resubmitted' if is_resubmit else 'Submitted'} lead for manager approval."
            + (f" Note: {note}" if note else ""),
        )
        return Response(self.get_serializer(lead).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, IsManager])
    def approve(self, request, pk=None):
        lead = self.get_object()
        if lead.approval_status != "pending_approval":
            return Response(
                {"detail": "Only pending leads can be approved."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        comment = (request.data.get("comment") or "").strip()
        lead.approval_status = "approved"
        lead.approved_by = request.user
        lead.approval_date = timezone.now()
        lead.rejection_reason = ""
        lead.manager_comments = comment
        lead.save()
        log_audit(
            lead.organization,
            lead,
            "lead_approved",
            request.user,
            f"Approved by manager.{f' Comment: {comment}' if comment else ''}",
        )
        return Response(self.get_serializer(lead).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, IsManager])
    def reject(self, request, pk=None):
        lead = self.get_object()
        if lead.approval_status != "pending_approval":
            return Response(
                {"detail": "Only pending leads can be rejected."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = (request.data.get("reason") or "").strip()
        if not reason:
            return Response(
                {"detail": "A rejection reason is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        lead.approval_status = "rejected"
        lead.approved_by = request.user
        lead.approval_date = timezone.now()
        lead.rejection_reason = reason
        lead.manager_comments = reason
        lead.save()
        log_audit(
            lead.organization,
            lead,
            "lead_rejected",
            request.user,
            f"Rejected by manager. Reason: {reason}",
        )
        return Response(self.get_serializer(lead).data)

    @action(
        detail=True,
        methods=["post"],
        url_path="request-changes",
        permission_classes=[IsAuthenticated, IsManager],
    )
    def request_changes(self, request, pk=None):
        lead = self.get_object()
        if lead.approval_status != "pending_approval":
            return Response(
                {"detail": "Changes can only be requested for pending leads."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        comment = (request.data.get("comment") or request.data.get("reason") or "").strip()
        if not comment:
            return Response(
                {"detail": "A comment describing the requested changes is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        lead.approval_status = "changes_requested"
        lead.manager_comments = comment
        lead.save()
        log_audit(
            lead.organization,
            lead,
            "changes_requested",
            request.user,
            f"Changes requested by manager. Comment: {comment}",
        )
        return Response(self.get_serializer(lead).data)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        org = request.user.profile.organization
        try:
            lead_id = int(pk)
        except (TypeError, ValueError):
            return Response({"detail": "Lead not found."}, status=status.HTTP_404_NOT_FOUND)

        lead_exists = Lead.objects.filter(pk=lead_id, organization=org).exists()
        logs = AuditLog.objects.filter(
            organization=org, lead_id_snapshot=lead_id
        ).order_by("created_at", "id")

        if not lead_exists and (not logs.exists() or not request.user.profile.is_manager):
            return Response({"detail": "Lead not found."}, status=status.HTTP_404_NOT_FOUND)

        return Response(AuditLogSerializer(logs, many=True).data)


class OrganizationAuditLogView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsManager]
    serializer_class = AuditLogSerializer
    pagination_class = None

    def get_queryset(self):
        return AuditLog.objects.filter(
            organization=self.request.user.profile.organization
        ).order_by("-created_at", "-id")[:100]
