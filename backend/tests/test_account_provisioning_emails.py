"""Tests for personal/school email provisioning and first-login passwords."""

import importlib
import re
from unittest.mock import patch

from django.apps import apps as django_apps
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import InstitutionalSettings, User, UserRole


STRONG = "RiverStone!4829x"


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_BASE_URL="https://portal.example.edu",
)
class AccountProvisioningEmailTests(APITestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.admin = User.objects.create_superuser(
            email="admin.provision@university.edu.ng",
            password=STRONG,
            full_name="Provision Admin",
        )
        self.admin.mfa_enrolled_at = timezone.now()
        self.admin.save(update_fields=["mfa_enrolled_at"])
        self.client.force_authenticate(user=self.admin)

    def _create_student(self, **overrides):
        payload = {
            "full_name": "Amina Yusuf",
            "personal_email": "Amina.Yusuf@Gmail.com",
            "school_email": "a.yusuf@student.university.edu.ng",
            "role": "STUDENT",
            "matric_number": "CSC/2026/1001",
            "department": "Software Engineering",
            "faculty": "Computing",
        }
        payload.update(overrides)
        return self.client.post("/api/v1/users/", payload, format="json")

    def _login(self, identifier, password, category):
        self.client.force_authenticate(user=None)
        self.client.credentials()
        return self.client.post(
            "/api/v1/auth/login/",
            {
                "identifier": identifier,
                "password": password,
                "login_category": category,
            },
            format="json",
        )

    def test_student_exact_password_dual_email_login_and_welcome_email(self):
        policy = InstitutionalSettings.get_solo()
        policy.enforce_email_domain = True
        policy.allowed_email_domains = ["university.edu.ng", "student.university.edu.ng"]
        policy.save(update_fields=["enforce_email_domain", "allowed_email_domains"])

        created = self._create_student(
            generate_password=True,
            password="AdminSupplied!4829",
            must_change_password=False,
        )

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created.data["initial_password"], "student")
        self.assertEqual(created.data["generated_password"], "student")
        self.assertTrue(created.data["must_change_password"])
        self.assertEqual(created.data["email"], "amina.yusuf@gmail.com")
        self.assertEqual(created.data["personal_email"], "amina.yusuf@gmail.com")
        self.assertEqual(
            created.data["school_email"], "a.yusuf@student.university.edu.ng"
        )
        self.assertTrue(created.data["email_sent"])
        self.assertEqual(
            created.data["email_recipients"],
            ["amina.yusuf@gmail.com", "a.yusuf@student.university.edu.ng"],
        )

        self.assertEqual(len(mail.outbox), 1)
        welcome = mail.outbox[0]
        self.assertEqual(
            welcome.to,
            ["amina.yusuf@gmail.com", "a.yusuf@student.university.edu.ng"],
        )
        self.assertIn("Amina Yusuf", welcome.body)
        self.assertIn("Student account", welcome.body)
        self.assertIn("https://portal.example.edu/login?category=student", welcome.body)
        self.assertIn("Personal email: amina.yusuf@gmail.com", welcome.body)
        self.assertIn(
            "School email: a.yusuf@student.university.edu.ng", welcome.body
        )
        self.assertIn("Matriculation number: CSC/2026/1001", welcome.body)
        self.assertIn("Temporary password: student", welcome.body)
        self.assertIn("must change this temporary password", welcome.body)
        self.assertIn("Do not share it", welcome.body)

        for identifier in (
            "AMINA.YUSUF@GMAIL.COM",
            "a.yusuf@student.university.edu.ng",
            "CSC/2026/1001",
        ):
            login = self._login(identifier, "student", "student")
            self.assertEqual(login.status_code, status.HTTP_200_OK, identifier)
            self.assertTrue(login.data["must_change_password"])

        self.client.force_authenticate(user=self.admin)
        search = self.client.get("/api/v1/users/?search=a.yusuf@student")
        self.assertEqual(search.status_code, status.HTTP_200_OK)
        self.assertEqual([row["id"] for row in search.data], [created.data["id"]])

    def test_school_email_optional_same_address_and_personal_required(self):
        created = self._create_student(
            personal_email="only.personal@yahoo.com",
            school_email="",
            matric_number="CSC/2026/1002",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(created.data["school_email"])
        self.assertEqual(created.data["email_recipients"], ["only.personal@yahoo.com"])
        self.assertEqual(mail.outbox[-1].to, ["only.personal@yahoo.com"])

        same = self._create_student(
            full_name="Same Address Student",
            personal_email="same.address@gmail.com",
            school_email="SAME.ADDRESS@GMAIL.COM",
            matric_number="CSC/2026/1003",
        )
        self.assertEqual(same.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(same.data["school_email"])
        self.assertEqual(same.data["email_recipients"], ["same.address@gmail.com"])
        self.assertEqual(mail.outbox[-1].to, ["same.address@gmail.com"])

        missing = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Missing Personal",
                "school_email": "missing@student.university.edu.ng",
                "role": "STUDENT",
                "matric_number": "CSC/2026/1004",
            },
            format="json",
        )
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("personal_email", missing.data)

    def test_school_domain_policy_does_not_block_personal_gmail(self):
        policy = InstitutionalSettings.get_solo()
        policy.enforce_email_domain = True
        policy.allowed_email_domains = ["university.edu.ng"]
        policy.save(update_fields=["enforce_email_domain", "allowed_email_domains"])

        rejected = self._create_student(
            personal_email="policy.student@gmail.com",
            school_email="policy.student@gmail.com",
            matric_number="CSC/2026/1005",
        )
        # The same address in both fields is treated as personal only, so use
        # a different Gmail address to prove the school-domain rule.
        self.assertEqual(rejected.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(rejected.data["school_email"])

        rejected_school = self._create_student(
            full_name="Bad School Domain",
            personal_email="bad.school.personal@yahoo.com",
            school_email="bad.school@gmail.com",
            matric_number="CSC/2026/1006",
        )
        self.assertEqual(rejected_school.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("school email", rejected_school.data["detail"].lower())

    def test_cross_field_email_collisions_rejected_on_create_and_edit(self):
        created = self._create_student()
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)

        attempts = [
            {
                "personal_email": "a.yusuf@student.university.edu.ng",
                "school_email": "",
                "matric_number": "CSC/2026/1101",
            },
            {
                "personal_email": "new.personal@gmail.com",
                "school_email": "AMINA.YUSUF@GMAIL.COM",
                "matric_number": "CSC/2026/1102",
            },
            {
                "personal_email": "AMINA.YUSUF@GMAIL.COM",
                "school_email": "",
                "matric_number": "CSC/2026/1103",
            },
        ]
        for attempt in attempts:
            response = self._create_student(full_name="Collision Student", **attempt)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, attempt)

        other = self._create_student(
            full_name="Other Student",
            personal_email="other.student@gmail.com",
            school_email="other@student.university.edu.ng",
            matric_number="CSC/2026/1104",
        )
        self.assertEqual(other.status_code, status.HTTP_201_CREATED)
        for payload in (
            {"school_email": "amina.yusuf@gmail.com"},
            {"personal_email": "a.yusuf@student.university.edu.ng"},
        ):
            edited = self.client.patch(
                f"/api/v1/users/{other.data['id']}/", payload, format="json"
            )
            self.assertEqual(edited.status_code, status.HTTP_400_BAD_REQUEST, payload)

        with self.assertRaises(ValidationError):
            User.objects.create_user(
                email="direct.collision@gmail.com",
                personal_email="direct.collision@gmail.com",
                school_email="amina.yusuf@gmail.com",
                password=STRONG,
                full_name="Direct Collision",
                role=UserRole.STUDENT,
            )

    def test_staff_password_pattern_forced_change_mfa_and_welcome(self):
        created = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "New Registry Officer",
                "personal_email": "registry.personal@outlook.com",
                "school_email": "new.registry@university.edu.ng",
                "role": "REGISTRY_OFFICER",
                "staff_id": "REG-2026-01",
                "department": "Registry",
                "generate_password": False,
                "password": "AdminSupplied!4829",
                "must_change_password": False,
                "mfa_enabled": True,
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        temporary_password = created.data["initial_password"]
        self.assertRegex(temporary_password, r"^staff\d{3}$")
        self.assertEqual(len(temporary_password), 8)
        self.assertTrue(created.data["must_change_password"])
        self.assertTrue(created.data["mfa_enrolment_required"])
        self.assertTrue(created.data["email_sent"])
        self.assertIn("Registry Officer account", mail.outbox[-1].body)
        self.assertIn("https://portal.example.edu/login?category=staff", mail.outbox[-1].body)
        self.assertIn("Staff ID: REG-2026-01", mail.outbox[-1].body)
        self.assertIn(f"Temporary password: {temporary_password}", mail.outbox[-1].body)

        for identifier in (
            "registry.personal@outlook.com",
            "new.registry@university.edu.ng",
            "REG-2026-01",
        ):
            login = self._login(identifier, temporary_password, "staff")
            self.assertEqual(login.status_code, status.HTTP_200_OK, identifier)
            self.assertTrue(login.data["must_change_password"])
            self.assertTrue(login.data["mfa_enrolment_required"])

    def test_super_admin_password_is_not_predictable(self):
        weak = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Weak Admin",
                "personal_email": "weak.admin@gmail.com",
                "role": "SUPER_ADMIN",
                "password": "student",
            },
            format="json",
        )
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)

        generated = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Generated Admin",
                "personal_email": "generated.admin@gmail.com",
                "school_email": "generated.admin@university.edu.ng",
                "role": "SUPER_ADMIN",
                "generate_password": True,
                "mfa_enabled": True,
            },
            format="json",
        )
        self.assertEqual(generated.status_code, status.HTTP_201_CREATED)
        self.assertGreaterEqual(len(generated.data["initial_password"]), 16)
        self.assertNotEqual(generated.data["initial_password"], "student")
        self.assertIsNone(re.fullmatch(r"staff\d{3}", generated.data["initial_password"]))
        self.assertTrue(generated.data["must_change_password"])
        self.assertIn("category=admin", mail.outbox[-1].body)

    def test_email_failure_is_reported_and_account_is_kept(self):
        with patch(
            "accounts.views.send_institutional_email",
            return_value=(False, "SMTP unavailable"),
        ):
            created = self._create_student(
                personal_email="mail.fail@gmail.com",
                school_email="mail.fail@student.university.edu.ng",
                matric_number="CSC/2026/1201",
            )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertFalse(created.data["email_sent"])
        self.assertIn("welcome email could not be sent", created.data["email_warning"])
        self.assertTrue(
            User.objects.filter(personal_email="mail.fail@gmail.com").exists()
        )
        login = self._login("mail.fail@gmail.com", "student", "student")
        self.assertEqual(login.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.admin)
        outbox_before = len(mail.outbox)
        with override_settings(
            EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend"
        ):
            console_created = self._create_student(
                full_name="Console Mail Student",
                personal_email="console.mail@gmail.com",
                school_email="",
                matric_number="CSC/2026/1202",
            )
        self.assertEqual(console_created.status_code, status.HTTP_201_CREATED)
        self.assertFalse(console_created.data["email_sent"])
        self.assertIn("not configured", console_created.data["email_warning"])
        self.assertEqual(len(mail.outbox), outbox_before)

    def test_password_reset_and_profile_edit_use_both_emails(self):
        created = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Reset Officer",
                "personal_email": "reset.personal@gmail.com",
                "school_email": "reset.officer@university.edu.ng",
                "role": "EXAM_OFFICER",
                "staff_id": "EXM-2026-01",
                "department": "Examinations",
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        mail.outbox.clear()
        self.client.force_authenticate(user=None)
        self.client.credentials()

        for address in (
            "reset.officer@university.edu.ng",
            "reset.personal@gmail.com",
        ):
            response = self.client.post(
                "/api/v1/auth/password-reset/", {"email": address}, format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(mail.outbox[-1].to, [address])
            self.assertIn("/reset-password?", mail.outbox[-1].body)

        self.client.force_authenticate(user=self.admin)
        edited = self.client.patch(
            f"/api/v1/users/{created.data['id']}/",
            {
                "personal_email": "reset.new.personal@yahoo.com",
                "school_email": "reset.new@university.edu.ng",
            },
            format="json",
        )
        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(edited.data["email"], "reset.new.personal@yahoo.com")
        self.assertEqual(edited.data["personal_email"], "reset.new.personal@yahoo.com")
        self.assertEqual(edited.data["school_email"], "reset.new@university.edu.ng")

        temporary_password = created.data["initial_password"]
        for identifier in (
            "reset.new.personal@yahoo.com",
            "reset.new@university.edu.ng",
        ):
            login = self._login(identifier, temporary_password, "staff")
            self.assertEqual(login.status_code, status.HTTP_200_OK, identifier)
        old_login = self._login(
            "reset.personal@gmail.com", temporary_password, "staff"
        )
        self.assertEqual(old_login.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_existing_email_backfill_and_direct_create_defaults(self):
        legacy = User.objects.create_user(
            email="legacy.only@university.edu.ng",
            password=STRONG,
            full_name="Legacy Only",
            role=UserRole.AUDITOR,
        )
        self.assertEqual(legacy.personal_email, "legacy.only@university.edu.ng")
        self.assertIsNone(legacy.school_email)

        User.objects.filter(pk=legacy.pk).update(personal_email="")
        migration = importlib.import_module(
            "accounts.migrations.0006_user_personal_school_emails"
        )
        migration.backfill_personal_email(django_apps, None)
        legacy.refresh_from_db()
        self.assertEqual(legacy.personal_email, "legacy.only@university.edu.ng")
        login = self._login("legacy.only@university.edu.ng", STRONG, "staff")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
