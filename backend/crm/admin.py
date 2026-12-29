from django.contrib import admin

from .models import AuditLog, Lead, Organization, UserProfile


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "lead_sequence", "created_at")
    search_fields = ("name",)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("full_name", "user", "organization", "role", "created_at")
    list_filter = ("role", "organization")
    search_fields = ("full_name", "user__email")


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = (
        "lead_code",
        "customer_name",
        "event_type",
        "lead_score",
        "sales_status",
        "approval_status",
        "organization",
    )
    list_filter = ("sales_status", "approval_status", "event_type", "priority_label")
    search_fields = ("lead_code", "customer_name", "email", "phone_number", "location")
    readonly_fields = ("lead_code", "lead_score", "priority_label", "created_at", "updated_at")


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("lead_code_snapshot", "action", "actor_name_snapshot", "organization", "created_at")
    list_filter = ("action", "organization")
    search_fields = ("lead_code_snapshot", "customer_name_snapshot", "actor_name_snapshot")
    readonly_fields = [field.name for field in AuditLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
