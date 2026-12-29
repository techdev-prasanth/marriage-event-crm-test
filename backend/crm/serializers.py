import re
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import AuditLog, Lead, Organization, UserProfile
from .scoring import calculate_lead_score

User = get_user_model()


def serialize_user_profile(user):
    profile = user.profile
    return {
        "id": user.id,
        "organization_id": profile.organization_id,
        "organization_name": profile.organization.name,
        "full_name": profile.full_name,
        "email": user.email,
        "role": profile.role,
        "is_active": user.is_active,
        "created_at": profile.created_at,
    }


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    username_field = "email"

    def validate(self, attrs):
        email = (attrs.get("email") or "").strip().lower()
        password = attrs.get("password") or ""
        user = User.objects.filter(email__iexact=email).first()
        if not user or not user.is_active or not user.check_password(password):
            raise serializers.ValidationError({"detail": "Invalid email or password."})

        refresh = self.get_token(user)
        return {
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": serialize_user_profile(user),
        }


class SignupSerializer(serializers.Serializer):
    business_name = serializers.CharField(min_length=2, max_length=160)
    full_name = serializers.CharField(min_length=2, max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return cleaned

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )
        return attrs

    def create(self, validated_data):
        org = Organization.objects.create(name=validated_data["business_name"].strip())
        user = User.objects.create_user(
            username=validated_data["email"],
            email=validated_data["email"],
            password=validated_data["password"],
        )
        # First user registering a workspace always becomes its manager.
        UserProfile.objects.create(
            user=user,
            organization=org,
            full_name=validated_data["full_name"].strip(),
            role=UserProfile.ROLE_MANAGER,
        )
        return user


class TeamMemberSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="user.id", read_only=True)
    organization_id = serializers.IntegerField(read_only=True)
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    full_name = serializers.CharField(min_length=2, max_length=150)
    email = serializers.EmailField(source="user.email")
    role = serializers.ChoiceField(choices=UserProfile.ROLE_CHOICES, default="employee")
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    assigned_leads_count = serializers.IntegerField(read_only=True, default=0)
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return cleaned

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        request = self.context["request"]
        org = request.user.profile.organization
        email = validated_data["user"]["email"].strip().lower()
        user = User.objects.create_user(
            username=email,
            email=email,
            password=validated_data["password"],
        )
        profile = UserProfile.objects.create(
            user=user,
            organization=org,
            full_name=validated_data["full_name"].strip(),
            role=validated_data["role"],
        )
        profile.assigned_leads_count = 0
        return profile


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(required=False, allow_blank=True)
    token = serializers.CharField()
    new_password = serializers.CharField(min_length=8, write_only=True)
    confirm_password = serializers.CharField(required=False, write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        confirm = attrs.get("confirm_password")
        if confirm is not None and attrs["new_password"] != confirm:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs


class LeadSerializer(serializers.ModelSerializer):
    assigned_to_id = serializers.IntegerField(required=False, allow_null=True)
    assigned_to_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()
    score_breakdown = serializers.SerializerMethodField()

    class Meta:
        model = Lead
        fields = [
            "id",
            "organization_id",
            "lead_code",
            "customer_name",
            "email",
            "phone_number",
            "event_type",
            "requirements",
            "event_date",
            "location",
            "full_address",
            "expected_budget",
            "quoted_amount",
            "lead_source",
            "customer_responsiveness",
            "buying_intent",
            "lead_score",
            "priority_label",
            "score_breakdown",
            "sales_status",
            "approval_status",
            "assigned_to_id",
            "assigned_to_name",
            "created_by_id",
            "created_by_name",
            "approved_by_id",
            "approved_by_name",
            "approval_date",
            "rejection_reason",
            "manager_comments",
            "created_at",
            "updated_at",
        ]
        # Prevent clients from forging scoring, approval, ownership, or organization fields.
        read_only_fields = [
            "id",
            "organization_id",
            "lead_code",
            "lead_score",
            "priority_label",
            "score_breakdown",
            "approval_status",
            "created_by_id",
            "approved_by_id",
            "approval_date",
            "rejection_reason",
            "manager_comments",
            "created_at",
            "updated_at",
        ]

    def get_assigned_to_name(self, obj):
        if obj.assigned_to and hasattr(obj.assigned_to, "profile"):
            return obj.assigned_to.profile.full_name
        return None

    def get_created_by_name(self, obj):
        if obj.created_by and hasattr(obj.created_by, "profile"):
            return obj.created_by.profile.full_name
        return None

    def get_approved_by_name(self, obj):
        if obj.approved_by and hasattr(obj.approved_by, "profile"):
            return obj.approved_by.profile.full_name
        return None

    def get_score_breakdown(self, obj):
        _, _, breakdown = calculate_lead_score(obj)
        return breakdown

    def validate_phone_number(self, value):
        cleaned = value.strip()
        digits = re.sub(r"\D", "", cleaned)
        if not re.match(r"^[+\d][\d\s\-()]{6,22}$", cleaned) or not (7 <= len(digits) <= 15):
            raise serializers.ValidationError("Enter a valid phone number (7 to 15 digits).")
        return cleaned

    def validate_expected_budget(self, value):
        if value < 0:
            raise serializers.ValidationError("Expected budget cannot be negative.")
        return value

    def validate_quoted_amount(self, value):
        if value < 0:
            raise serializers.ValidationError("Quoted amount cannot be negative.")
        return value

    def validate_assigned_to_id(self, value):
        if value is None:
            return None
        org = self.context["request"].user.profile.organization
        exists = UserProfile.objects.filter(user_id=value, organization=org).exists()
        if not exists:
            raise serializers.ValidationError(
                "Assigned employee does not belong to your business."
            )
        return value


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = [
            "id",
            "organization_id",
            "lead_id",
            "lead_id_snapshot",
            "lead_code_snapshot",
            "customer_name_snapshot",
            "action",
            "actor_id",
            "actor_name_snapshot",
            "actor_role_snapshot",
            "details",
            "created_at",
        ]
        read_only_fields = fields
