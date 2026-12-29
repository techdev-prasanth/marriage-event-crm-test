from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AuditLog, Lead

User = get_user_model()


class EventManagementCRMTests(APITestCase):
    def setUp(self):
        self.signup_url = reverse("auth-signup")
        self.login_url = reverse("auth-token")
        self.team_url = reverse("team")
        self.leads_url = reverse("lead-list")

        res = self.client.post(
            self.signup_url,
            {
                "business_name": "Oakwood Events",
                "full_name": "Maya Patel",
                "email": "maya@oakwood.example",
                "password": "StrongPassword123!",
                "confirm_password": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.manager_token = res.data["access"]
        self.manager = User.objects.get(email="maya@oakwood.example")

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.manager_token}")
        emp_res = self.client.post(
            self.team_url,
            {
                "full_name": "Sam Rivera",
                "email": "sam@oakwood.example",
                "password": "StrongPassword123!",
                "role": "employee",
            },
            format="json",
        )
        self.assertEqual(emp_res.status_code, status.HTTP_201_CREATED)
        self.employee_login = self.client.post(
            self.login_url,
            {"email": "sam@oakwood.example", "password": "StrongPassword123!"},
            format="json",
        )
        self.employee_token = self.employee_login.data["access"]

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def create_sample_lead(self, token):
        self.auth(token)
        return self.client.post(
            self.leads_url,
            {
                "customer_name": "Elena Brooks",
                "email": "elena@client.example",
                "phone_number": "+1 555 234 5678",
                "event_type": "wedding",
                "requirements": "Full floral arch, acoustic trio, stage lighting, and catering for 180 guests.",
                "event_date": "2027-06-15",
                "location": "Austin",
                "full_address": "402 Congress Ave, Austin, TX",
                "expected_budget": "45000.00",
                "quoted_amount": "38000.00",
                "lead_source": "instagram",
                "customer_responsiveness": "responsive",
                "buying_intent": "high",
                "sales_status": "qualified",
                "lead_score": 5,
                "approval_status": "approved",
            },
            format="json",
        )

    def test_unauthorized_access_blocked(self):
        self.client.credentials()
        res = self.client.get(self.leads_url)
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_signup_assigns_manager_and_login_works(self):
        res = self.client.post(
            self.login_url,
            {"email": "maya@oakwood.example", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["user"]["role"], "manager")

    def test_password_reset_validation_and_confirm(self):
        self.client.credentials()
        uid = urlsafe_base64_encode(force_bytes(self.manager.pk))
        token = default_token_generator.make_token(self.manager)

        bad = self.client.post(
            reverse("password-reset-confirm"),
            {"uid": uid, "token": "invalid", "new_password": "NewPassword123!", "confirm_password": "NewPassword123!"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        good = self.client.post(
            reverse("password-reset-confirm"),
            {"uid": uid, "token": token, "new_password": "NewPassword123!", "confirm_password": "NewPassword123!"},
            format="json",
        )
        self.assertEqual(good.status_code, status.HTTP_200_OK)

    def test_automatic_lead_scoring_ignores_frontend_values(self):
        res = self.create_sample_lead(self.employee_token)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["lead_score"], 100)
        self.assertEqual(res.data["priority_label"], "high")
        self.assertEqual(res.data["approval_status"], "draft")

    def test_approval_workflow_and_employee_restrictions(self):
        lead_id = self.create_sample_lead(self.employee_token).data["id"]

        # Employee submits lead
        sub = self.client.post(reverse("lead-submit", args=[lead_id]), {}, format="json")
        self.assertEqual(sub.status_code, status.HTTP_200_OK)
        self.assertEqual(sub.data["approval_status"], "pending_approval")

        # Employee cannot approve or reject
        self.assertEqual(
            self.client.post(reverse("lead-approve", args=[lead_id]), {}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(reverse("lead-reject", args=[lead_id]), {"reason": "No"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Manager requests changes (comment required)
        self.auth(self.manager_token)
        self.assertEqual(
            self.client.post(reverse("lead-request-changes", args=[lead_id]), {"comment": ""}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        chg = self.client.post(
            reverse("lead-request-changes", args=[lead_id]),
            {"comment": "Include AV pricing."},
            format="json",
        )
        self.assertEqual(chg.data["approval_status"], "changes_requested")

        # Employee resubmits
        self.auth(self.employee_token)
        resub = self.client.post(reverse("lead-submit", args=[lead_id]), {}, format="json")
        self.assertEqual(resub.data["approval_status"], "pending_approval")

        # Manager rejection requires reason
        self.auth(self.manager_token)
        self.assertEqual(
            self.client.post(reverse("lead-reject", args=[lead_id]), {"reason": "  "}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        appr = self.client.post(
            reverse("lead-approve", args=[lead_id]),
            {"comment": "Ready to send proposal."},
            format="json",
        )
        self.assertEqual(appr.data["approval_status"], "approved")
        self.assertIsNotNone(appr.data["approval_date"])

        # Audit history records full sequence
        hist = self.client.get(reverse("lead-history", args=[lead_id]))
        actions = [row["action"] for row in hist.data]
        self.assertEqual(
            actions,
            [
                "lead_created",
                "lead_submitted",
                "changes_requested",
                "lead_resubmitted",
                "lead_approved",
            ],
        )

    def test_cross_organization_isolation(self):
        lead_id = self.create_sample_lead(self.employee_token).data["id"]
        other = self.client.post(
            self.signup_url,
            {
                "business_name": "Cedar Gala Group",
                "full_name": "Noah Kim",
                "email": "noah@cedargala.example",
                "password": "StrongPassword123!",
                "confirm_password": "StrongPassword123!",
            },
            format="json",
        )
        self.auth(other.data["access"])
        self.assertEqual(self.client.get(self.leads_url).data["count"], 0)
        self.assertEqual(
            self.client.get(reverse("lead-detail", args=[lead_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_delete_preserves_audit_history(self):
        lead_id = self.create_sample_lead(self.employee_token).data["id"]
        self.auth(self.employee_token)
        self.assertEqual(
            self.client.delete(reverse("lead-detail", args=[lead_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.auth(self.manager_token)
        self.assertEqual(
            self.client.delete(reverse("lead-detail", args=[lead_id])).status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertFalse(Lead.objects.filter(pk=lead_id).exists())
        self.assertTrue(
            AuditLog.objects.filter(lead_id_snapshot=lead_id, action="lead_deleted").exists()
        )
