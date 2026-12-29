from rest_framework.permissions import BasePermission


class IsManager(BasePermission):
    message = "Only managers are allowed to perform this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and hasattr(user, "profile")
            and user.profile.is_manager
        )


class CanManageLead(BasePermission):
    message = "You do not have permission to modify this lead."

    def has_object_permission(self, request, view, obj):
        profile = getattr(request.user, "profile", None)
        if not profile or obj.organization_id != profile.organization_id:
            return False
        if profile.is_manager:
            return True
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        if request.method == "DELETE":
            return False
        return obj.created_by_id == request.user.id or obj.assigned_to_id == request.user.id
