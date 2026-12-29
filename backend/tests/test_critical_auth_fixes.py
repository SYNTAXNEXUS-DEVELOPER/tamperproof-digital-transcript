"""Regression tests for the critical auth fixes.

Covers forced password change and MFA enrolment for provisioned accounts,
role simplification, generated password strength, refresh token revocation
and login account enumeration. Real JWTs are used on purpose: the setup
gate lives in the authentication class, so force_authenticate would skip it.
"""

import importlib
import string

from django.apps import apps as django_apps
from django.conf import settings
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
import pyotp
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User, UserRole
from accounts.services import generate_secure_password

STRONG = "RiverStone!4829x"
NEW_STRONG = "HarbourLight!7315q"


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
)
class CriticalAuthFixesTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_superuser(
            email="admin.fix@university.edu.ng",
            password=STRONG,
            full_name="Fix Admin",
        )
        self.admin.mfa_enrolled_at = timezone.now()
        self.admin.save(update_fields=["mfa_enrolled_at"])

    def _login(self, identifier, password, category):
        self.client.force_authenticate(user=None)
        self.client.credentials()
        return self.client.post(
            "/api/v1/auth/login/",
            {"identifier": identifier, "password": password, "login_category": category},
            format="json",
        )

    def _bearer(self, access):
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def _make_student(self, email="student.fix@student.university.edu.ng", **kwargs):
        kwargs.setdefault("role", UserRole.STUDENT)
        return User.objects.create_user(
            email=email, password=STRONG, full_name="Fix Student", **kwargs
        )

    def test_generated_password_is_long_and_mixed(self):
        samples = {generate_secure_password() for _ in range(50)}
        self.assertEqual(len(samples), 50)
        for sample in samples:
            self.assertGreaterEqual(len(sample), 16)
            self.assertTrue(any(c.isupper() for c in sample))
            self.assertTrue(any(c.islower() for c in sample))
            self.assertTrue(any(c.isdigit() for c in sample))
            self.assertTrue(any(c in string.punctuation for c in sample))
            self.assertFalse(sample.startswith("VT-"))
        # Shorter requested lengths are raised to the minimum.
        self.assertGreaterEqual(len(generate_secure_password(10)), 16)

    def test_roles_simplified_and_migration_converts_stored_values(self):
        self.assertNotIn("REGISTRAR", UserRole.values)
        self.assertNotIn("GRADUATE", UserRole.values)
        legacy_registrar = User.objects.create_user(
            email="legacy.registrar@university.edu.ng",
            password=STRONG,
            full_name="Legacy Registrar",
            role="REGISTRAR",
        )
        legacy_graduate = User.objects.create_user(
            email="legacy.graduate@student.university.edu.ng",
            password=STRONG,
            full_name="Legacy Graduate",
            role="GRADUATE",
        )
        migration = importlib.import_module(
            "accounts.migrations.0004_simplify_roles_mfa_enrolment"
        )
        self.assertEqual(
            migration.ROLE_MIGRATION_MAP,
            {"REGISTRAR": "REGISTRY_OFFICER", "GRADUATE": "STUDENT"},
        )
        migration.convert_roles_and_backfill_mfa(django_apps, None)
        legacy_registrar.refresh_from_db()
        legacy_graduate.refresh_from_db()
        self.assertEqual(legacy_registrar.role, UserRole.REGISTRY_OFFICER)
        self.assertEqual(legacy_graduate.role, UserRole.STUDENT)

    def test_provisioned_staff_must_change_password_and_enrol_mfa(self):
        self.client.force_authenticate(user=self.admin)
        created = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "New Exam Officer",
                "email": "new.exam.fix@university.edu.ng",
                "role": "EXAM_OFFICER",
                "staff_id": "STF-FIX-1",
                "department": "Computer Science",
                "generate_password": True,
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertTrue(created.data["must_change_password"])
        self.assertTrue(created.data["mfa_enrolment_required"])
        temp_password = created.data["generated_password"]
        self.assertGreaterEqual(len(temp_password), 16)

        login = self._login("new.exam.fix@university.edu.ng", temp_password, "staff")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertFalse(login.data["mfa_required"])
        self.assertTrue(login.data["must_change_password"])
        self.assertTrue(login.data["mfa_enrolment_required"])
        access = login.data["tokens"]["access"]

        # Restricted token: profile works, everything else is blocked.
        self._bearer(access)
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 200)
        blocked = self.client.get("/api/v1/notifications/")
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)

        changed = self.client.post(
            "/api/v1/auth/change-password/",
            {"current_password": temp_password, "new_password": NEW_STRONG},
            format="json",
        )
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.assertFalse(changed.data["must_change_password"])
        self.assertTrue(changed.data["mfa_enrolment_required"])
        access = changed.data["tokens"]["access"]

        self._bearer(access)
        self.assertEqual(
            self.client.get("/api/v1/notifications/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        setup = self.client.post("/api/v1/auth/mfa/setup/")
        self.assertEqual(setup.status_code, status.HTTP_200_OK)
        code = pyotp.TOTP(setup.data["mfa_secret"]).now()
        confirm = self.client.post(
            "/api/v1/auth/mfa/confirm/", {"code": code}, format="json"
        )
        self.assertEqual(confirm.status_code, status.HTTP_200_OK)

        # Setup complete: the same access token now works everywhere.
        self.assertEqual(self.client.get("/api/v1/notifications/").status_code, 200)

        # Next login challenges for MFA.
        login2 = self._login("new.exam.fix@university.edu.ng", NEW_STRONG, "staff")
        self.assertTrue(login2.data["mfa_required"])

    def test_admin_supplied_password_validated_and_still_forced_change(self):
        self.client.force_authenticate(user=self.admin)
        weak = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Weak Password Student",
                "email": "weak.fix@student.university.edu.ng",
                "role": "STUDENT",
                "matric_number": "CSC/2026/9001",
                "password": "password123",
            },
            format="json",
        )
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)

        strong = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Strong Password Student",
                "email": "strong.fix@student.university.edu.ng",
                "role": "STUDENT",
                "matric_number": "CSC/2026/9002",
                "password": STRONG,
                "must_change_password": False,
            },
            format="json",
        )
        self.assertEqual(strong.status_code, status.HTTP_201_CREATED)
        self.assertTrue(strong.data["must_change_password"])

    def test_mfa_enabled_but_not_enrolled_routes_to_enrolment(self):
        User.objects.create_user(
            email="hod.fix@university.edu.ng",
            password=STRONG,
            full_name="Fix Hod",
            role=UserRole.HOD,
            department="Computer Science",
            mfa_enabled=True,
        )
        login = self._login("hod.fix@university.edu.ng", STRONG, "staff")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertFalse(login.data["mfa_required"])
        self.assertTrue(login.data["mfa_enrolment_required"])
        self._bearer(login.data["tokens"]["access"])
        self.assertEqual(
            self.client.get("/api/v1/notifications/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.post("/api/v1/auth/mfa/setup/").status_code, 200)

    def test_locked_out_admin_recovers_via_migration_0005(self):
        """Pre-fix admin: MFA on, backfilled as enrolled, no authenticator.

        Migration 0004 marked such accounts enrolled, so login demanded a
        TOTP code and setup was refused, locking the super admin out after
        the shared bypass code was removed. Migration 0005 must clear the
        unconfirmed enrolment so the gated setup flow runs instead.
        """
        locked_admin = User.objects.create_superuser(
            email="locked.admin@university.edu.ng",
            password=STRONG,
            full_name="Locked Admin",
        )
        locked_admin.mfa_enrolled_at = timezone.now()
        locked_admin.mfa_recovery_codes = ["AAAA-BBBB"]
        locked_admin.save(update_fields=["mfa_enrolled_at", "mfa_recovery_codes"])
        self.assertTrue(locked_admin.mfa_enabled)
        self.assertTrue(locked_admin.mfa_enrolled)

        # Locked out: password login demands a code he cannot produce.
        login = self._login(locked_admin.email, STRONG, "admin")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertTrue(login.data["mfa_required"])
        self.assertNotIn("tokens", login.data)

        migration = importlib.import_module(
            "accounts.migrations.0005_reset_unconfirmed_mfa_enrolment"
        )
        migration.reset_unconfirmed_mfa_enrolment(django_apps, None)
        locked_admin.refresh_from_db()
        self.assertTrue(locked_admin.mfa_enabled)
        self.assertIsNone(locked_admin.mfa_enrolled_at)
        self.assertEqual(locked_admin.mfa_recovery_codes, [])
        self.assertFalse(locked_admin.mfa_enrolled)
        self.assertTrue(locked_admin.mfa_enrolment_required)

        # Next password login is not challenged; gated tokens are issued.
        login = self._login(locked_admin.email, STRONG, "admin")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertFalse(login.data["mfa_required"])
        self.assertTrue(login.data["mfa_enrolment_required"])
        self._bearer(login.data["tokens"]["access"])
        self.assertEqual(
            self.client.get("/api/v1/notifications/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Setup modal flow: setup is allowed, confirm enrols for real.
        setup = self.client.post("/api/v1/auth/mfa/setup/")
        self.assertEqual(setup.status_code, status.HTTP_200_OK)
        code = pyotp.TOTP(setup.data["mfa_secret"]).now()
        confirm = self.client.post(
            "/api/v1/auth/mfa/confirm/", {"code": code}, format="json"
        )
        self.assertEqual(confirm.status_code, status.HTTP_200_OK)
        self.assertTrue(confirm.data["recovery_codes"])
        locked_admin.refresh_from_db()
        self.assertTrue(locked_admin.mfa_enrolled)
        self.assertIsNotNone(locked_admin.mfa_enrolled_at)
        self.assertEqual(self.client.get("/api/v1/notifications/").status_code, 200)

        # Subsequent login requires TOTP, and the real code passes.
        login2 = self._login(locked_admin.email, STRONG, "admin")
        self.assertTrue(login2.data["mfa_required"])
        verify = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {
                "mfa_session_token": login2.data["mfa_session_token"],
                "code": pyotp.TOTP(locked_admin.get_mfa_secret()).now(),
            },
            format="json",
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        self.assertIn("tokens", verify.data)

    def test_no_mfa_bypass_code(self):
        self.assertFalse(hasattr(settings, "MFA_DEV_BYPASS_CODE"))
        officer = User.objects.create_user(
            email="registry.fix@university.edu.ng",
            password=STRONG,
            full_name="Fix Registry",
            role=UserRole.REGISTRY_OFFICER,
            mfa_enabled=True,
            mfa_enrolled_at=timezone.now(),
        )
        login = self._login(officer.email, STRONG, "staff")
        self.assertTrue(login.data["mfa_required"])
        valid = pyotp.TOTP(officer.get_mfa_secret()).now()
        wrong = "123456" if valid != "123456" else "654321"
        verify = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {"mfa_session_token": login.data["mfa_session_token"], "code": wrong},
            format="json",
        )
        self.assertEqual(verify.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn("tokens", verify.data)

    def test_logout_revokes_refresh_token(self):
        student = self._make_student()
        login = self._login(student.email, STRONG, "student")
        refresh = login.data["tokens"]["refresh"]
        self._bearer(login.data["tokens"]["access"])
        out = self.client.post(
            "/api/v1/auth/logout/", {"refresh": refresh}, format="json"
        )
        self.assertEqual(out.status_code, status.HTTP_200_OK)
        self.client.credentials()
        reuse = self.client.post(
            "/api/v1/auth/refresh/", {"refresh": refresh}, format="json"
        )
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_password_change_and_admin_reset_revoke_refresh_tokens(self):
        student = self._make_student()
        login = self._login(student.email, STRONG, "student")
        old_refresh = login.data["tokens"]["refresh"]
        self._bearer(login.data["tokens"]["access"])
        changed = self.client.post(
            "/api/v1/auth/change-password/",
            {"current_password": STRONG, "new_password": NEW_STRONG},
            format="json",
        )
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.client.credentials()
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/", {"refresh": old_refresh}, format="json"
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/",
                {"refresh": changed.data["tokens"]["refresh"]},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )

        # Admin reset: forced change on, outstanding refresh revoked.
        login2 = self._login(student.email, NEW_STRONG, "student")
        refresh2 = login2.data["tokens"]["refresh"]
        self.client.force_authenticate(user=self.admin)
        reset = self.client.post(f"/api/v1/users/{student.id}/reset-password/", {}, format="json")
        self.assertEqual(reset.status_code, status.HTTP_200_OK)
        self.assertTrue(reset.data["must_change_password"])
        self.assertGreaterEqual(len(reset.data["temporary_password"]), 16)
        self.client.force_authenticate(user=None)
        self.client.credentials()
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/", {"refresh": refresh2}, format="json"
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        weak_reset = None
        self.client.force_authenticate(user=self.admin)
        weak_reset = self.client.post(
            f"/api/v1/users/{student.id}/reset-password/",
            {"password": "12345678"},
            format="json",
        )
        self.assertEqual(weak_reset.status_code, status.HTTP_400_BAD_REQUEST)

    def test_suspension_and_role_change_revoke_refresh_tokens(self):
        student = self._make_student()
        login = self._login(student.email, STRONG, "student")
        refresh = login.data["tokens"]["refresh"]
        self.client.force_authenticate(user=self.admin)
        patched = self.client.patch(
            f"/api/v1/users/{student.id}/", {"role": "AUDITOR"}, format="json"
        )
        self.assertEqual(patched.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=None)
        self.client.credentials()
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/", {"refresh": refresh}, format="json"
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        other = self._make_student(email="student2.fix@student.university.edu.ng")
        login2 = self._login(other.email, STRONG, "student")
        refresh2 = login2.data["tokens"]["refresh"]
        self.client.force_authenticate(user=self.admin)
        suspended = self.client.post(
            f"/api/v1/users/{other.id}/suspend/",
            {"reason": "Test suspension"},
            format="json",
        )
        self.assertEqual(suspended.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=None)
        self.client.credentials()
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/", {"refresh": refresh2}, format="json"
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_login_does_not_leak_suspended_status_before_password(self):
        student = self._make_student(is_active=False)
        wrong = self._login(student.email, "WrongPassword!99", "student")
        self.assertEqual(wrong.status_code, status.HTTP_401_UNAUTHORIZED)
        unknown = self._login("nobody.fix@student.university.edu.ng", "WrongPassword!99", "student")
        self.assertEqual(unknown.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(wrong.data["detail"], unknown.data["detail"])

        correct = self._login(student.email, STRONG, "student")
        self.assertEqual(correct.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("suspended", correct.data["detail"].lower())

    def test_staff_cannot_disable_mfa(self):
        officer = User.objects.create_user(
            email="auditor.fix@university.edu.ng",
            password=STRONG,
            full_name="Fix Auditor",
            role=UserRole.AUDITOR,
            mfa_enabled=True,
            mfa_enrolled_at=timezone.now(),
        )
        self.client.force_authenticate(user=officer)
        code = pyotp.TOTP(officer.get_mfa_secret()).now()
        res = self.client.post(
            "/api/v1/auth/mfa/disable/",
            {"password": STRONG, "code": code},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        officer.refresh_from_db()
        self.assertTrue(officer.mfa_enabled)
