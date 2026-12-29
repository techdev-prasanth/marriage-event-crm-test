from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    DashboardView,
    LeadViewSet,
    LoginView,
    MeView,
    OrganizationAuditLogView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RefreshTokenView,
    SignupView,
    TeamDirectoryView,
    TeamView,
)

router = DefaultRouter()
router.register(r"leads", LeadViewSet, basename="lead")

urlpatterns = [
    path("auth/signup/", SignupView.as_view(), name="auth-signup"),
    path("auth/token/", LoginView.as_view(), name="auth-token"),
    path("auth/token/refresh/", RefreshTokenView.as_view(), name="auth-token-refresh"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("auth/password-reset/", PasswordResetRequestView.as_view(), name="password-reset"),
    path(
        "auth/password-reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="password-reset-confirm",
    ),
    path("team/", TeamView.as_view(), name="team"),
    path("team/directory/", TeamDirectoryView.as_view(), name="team-directory"),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("audit-logs/", OrganizationAuditLogView.as_view(), name="audit-logs"),
    path("", include(router.urls)),
]
