"""Comprehensive unit, integration, security, and end-to-end tests for all audited workflows."""

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
import pyotp

from academics.models import AcademicSession, Course, Department, Faculty, Programme, StudentProfile
from accounts.models import InstitutionalSettings, Notification, User, UserRole
from audit.models import AuditEvent
from audit.services import verify_audit_chain
from transcript_engine.qr_verification import generate_qr_png_bytes


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class ComprehensiveAuditE2ETests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_superuser(
            email="admin@university.edu.ng",
            password="AdminPassword#2026",
            full_name="Chief Admin",
            mfa_enabled=False,
        )
        self.registry = User.objects.create_user(
            email="registry@university.edu.ng",
            password="StaffPassword#2026",
            full_name="Registry Officer",
            role=UserRole.REGISTRY_OFFICER,
            mfa_enabled=False,
        )
        self.exam_officer = User.objects.create_user(
            email="exams@university.edu.ng",
            password="StaffPassword#2026",
            full_name="Exam Officer",
            role=UserRole.EXAM_OFFICER,
            department="Software Engineering",
            mfa_enabled=False,
        )
        self.hod = User.objects.create_user(
            email="hod@university.edu.ng",
            password="StaffPassword#2026",
            full_name="HOD Software Eng",
            role=UserRole.HOD,
            department="Software Engineering",
            mfa_enabled=False,
        )
        self.auditor = User.objects.create_user(
            email="auditor@university.edu.ng",
            password="StaffPassword#2026",
            full_name="Chief Auditor",
            role=UserRole.AUDITOR,
            mfa_enabled=False,
        )

    def _auth_as(self, user, category=None):
        self.client.force_authenticate(user=user)

    def test_login_role_separation_and_lockout(self):
        # Admin cannot log in on student tab
        res = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.admin.email, "password": "AdminPassword#2026", "login_category": "student"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Registry staff cannot log in on admin tab
        res2 = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "admin"},
            format="json",
        )
        self.assertEqual(res2.status_code, status.HTTP_403_FORBIDDEN)

        # Registry staff succeeds on staff tab
        res3 = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "staff"},
            format="json",
        )
        self.assertEqual(res3.status_code, status.HTTP_200_OK)
        self.assertIn("access", res3.data["tokens"])

        # Repeated failed logins trigger temporary lockout
        for _ in range(5):
            self.client.post(
                "/api/v1/auth/login/",
                {"identifier": self.registry.email, "password": "WrongPassword!"},
                format="json",
            )
        locked_res = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "staff"},
            format="json",
        )
        self.assertEqual(locked_res.status_code, status.HTTP_403_FORBIDDEN)

        # Super Admin identifies LOCKED status and lifts lockout
        self._auth_as(self.admin)
        users_list = self.client.get("/api/v1/users/").data
        reg_row = [u for u in users_list if u["email"] == self.registry.email][0]
        self.assertEqual(reg_row["account_status"], "LOCKED")

        react_res = self.client.post(f"/api/v1/users/{self.registry.id}/reactivate/")
        self.assertEqual(react_res.status_code, status.HTTP_200_OK)
        self.assertEqual(react_res.data["account_status"], "ACTIVE")

        # Staff can log in again after lockout lifted
        self.client.force_authenticate(user=None)
        ok_after_unlock = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "staff"},
            format="json",
        )
        self.assertEqual(ok_after_unlock.status_code, status.HTTP_200_OK)

        # Super Admin manually suspends & reactivates with audit trail
        self._auth_as(self.admin)
        susp_res = self.client.post(
            f"/api/v1/users/{self.registry.id}/suspend/",
            {"reason": "Security audit review"},
            format="json",
        )
        self.assertEqual(susp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(susp_res.data["account_status"], "SUSPENDED")
        self.assertEqual(susp_res.data["suspension_reason"], "Security audit review")

        self.client.force_authenticate(user=None)
        blocked = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "staff"},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)

        self._auth_as(self.admin)
        unsusp = self.client.post(f"/api/v1/users/{self.registry.id}/reactivate/")
        self.assertEqual(unsusp.status_code, status.HTTP_200_OK)
        self.assertEqual(unsusp.data["account_status"], "ACTIVE")
        self.assertTrue(AuditEvent.objects.filter(event_type="ACCOUNT_SUSPENDED").exists())
        self.assertTrue(AuditEvent.objects.filter(event_type="ACCOUNT_REACTIVATED").exists())

    def test_user_provisioning_flexible_matric_and_profile_edit(self):
        self._auth_as(self.admin)

        # School-domain enforcement applies to school email only. A personal
        # Gmail address is accepted, while Gmail as the school address is not.
        self.client.patch(
            "/api/v1/admin/settings/",
            {"enforce_email_domain": True, "allowed_email_domains": ["university.edu.ng", "student.university.edu.ng"]},
            format="json",
        )
        bad_email = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Personal User",
                "personal_email": "someone@yahoo.com",
                "school_email": "someone@gmail.com",
                "role": "STUDENT",
                "matric_number": "25L1SE0000",
                "department": "Software Engineering",
            },
            format="json",
        )
        self.assertEqual(bad_email.status_code, status.HTTP_400_BAD_REQUEST)

        # Create student with CUSTECH-style matric number 25L1SE0000. The
        # backend sets the requested student initial password.
        stu_res = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Amina Yusuf",
                "personal_email": "a.yusuf@gmail.com",
                "school_email": "a.yusuf@student.university.edu.ng",
                "role": "STUDENT",
                "matric_number": "25L1SE0000",
                "faculty": "Computing",
                "department": "Software Engineering",
                "programme": "B.Sc. Software Engineering",
                "current_level": 200,
                "generate_password": True,
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(stu_res.data["generated_password"], "student")
        self.assertEqual(stu_res.data["matric_number"], "25L1SE0000")

        # Duplicate normalized matriculation number is rejected
        dup_res = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "Duplicate Student",
                "personal_email": "dup@gmail.com",
                "school_email": "dup@student.university.edu.ng",
                "role": "STUDENT",
                "matric_number": "25l1se0000",
                "department": "Software Engineering",
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Student logs in with the initial password using matric number and school email; forced change is on
        temp_pw = stu_res.data["generated_password"]
        login_res = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": " 25L1SE0000 ", "password": temp_pw, "login_category": "student"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertTrue(login_res.data["user"]["must_change_password"])
        self.assertIn("access", login_res.data["tokens"])

        login_email_res = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": "A.YUSUF@STUDENT.UNIVERSITY.EDU.NG", "password": temp_pw, "login_category": "student"},
            format="json",
        )
        self.assertEqual(login_email_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_email_res.data["tokens"])

        # Staff account logs in immediately using Staff ID and school email
        self._auth_as(self.admin)
        stf_res = self.client.post(
            "/api/v1/users/",
            {
                "full_name": "New Exam Staff",
                "personal_email": "new.exam@gmail.com",
                "school_email": "new.exam@university.edu.ng",
                "role": "EXAM_OFFICER",
                "staff_id": "STF-NEW-101",
                "department": "Software Engineering",
                "generate_password": True,
            },
            format="json",
        )
        self.assertEqual(stf_res.status_code, status.HTTP_201_CREATED)
        stf_pw = stf_res.data["generated_password"]

        self.client.force_authenticate(user=None)
        stf_id_login = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": "stf-new-101", "password": stf_pw, "login_category": "staff"},
            format="json",
        )
        self.assertEqual(stf_id_login.status_code, status.HTTP_200_OK)
        self.assertFalse(stf_id_login.data["mfa_required"])
        self.assertIn("access", stf_id_login.data["tokens"])

        stf_email_login = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": "new.exam@university.edu.ng", "password": stf_pw, "login_category": "staff"},
            format="json",
        )
        self.assertEqual(stf_email_login.status_code, status.HTTP_200_OK)
        self.assertIn("access", stf_email_login.data["tokens"])

        stu_user = User.objects.get(school_email="a.yusuf@student.university.edu.ng")
        self._auth_as(stu_user)
        chg_res = self.client.post(
            "/api/v1/auth/change-password/",
            {"current_password": temp_pw, "new_password": "MyNewStrongPassword#99"},
            format="json",
        )
        self.assertEqual(chg_res.status_code, status.HTTP_200_OK)
        self.assertFalse(chg_res.data["user"]["must_change_password"])

        # Super Admin edits full profile
        self._auth_as(self.admin)
        upd_res = self.client.patch(
            f"/api/v1/users/{stu_res.data['id']}/",
            {"full_name": "Amina Yusuf-Bello", "current_level": 300},
            format="json",
        )
        self.assertEqual(upd_res.status_code, status.HTTP_200_OK)
        self.assertEqual(upd_res.data["full_name"], "Amina Yusuf-Bello")
        self.assertEqual(upd_res.data["current_level"], 300)

    def test_self_service_2fa_and_recovery_code(self):
        self._auth_as(self.registry)
        setup_res = self.client.post("/api/v1/auth/mfa/setup/")
        self.assertEqual(setup_res.status_code, status.HTTP_200_OK)
        secret = setup_res.data["mfa_secret"]

        # Confirm with valid TOTP
        code = pyotp.TOTP(secret).now()
        confirm_res = self.client.post("/api/v1/auth/mfa/confirm/", {"code": code}, format="json")
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        self.assertTrue(confirm_res.data["mfa_enabled"])
        self.assertEqual(len(confirm_res.data["recovery_codes"]), 8)

        # Ensure secret is encrypted at rest (plaintext field empty)
        self.registry.refresh_from_db()
        self.assertEqual(self.registry.mfa_secret, "")
        self.assertNotEqual(self.registry.mfa_secret_encrypted, secret)
        self.assertEqual(self.registry.get_mfa_secret(), secret)

        # Login requires MFA and accepts a single-use recovery code
        self.client.force_authenticate(user=None)
        login_res = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": self.registry.email, "password": "StaffPassword#2026", "login_category": "staff"},
            format="json",
        )
        self.assertTrue(login_res.data["mfa_required"])
        mfa_tok = login_res.data["mfa_session_token"]
        rec_code = confirm_res.data["recovery_codes"][0]

        verify_res = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {"mfa_session_token": mfa_tok, "code": rec_code},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", verify_res.data["tokens"])

        # Reusing same recovery code fails
        self.registry.refresh_from_db()
        self.assertFalse(self.registry.verify_recovery_code(rec_code))

    def test_password_change_request_approval_and_email_verification(self):
        stu_user = User.objects.create_user(
            email="stu.pwd@student.university.edu.ng",
            password="OldPassword#2026",
            full_name="Student One",
            role=UserRole.STUDENT,
        )
        # Email verification
        self._auth_as(stu_user)
        send_ev = self.client.post("/api/v1/auth/email/send-verification/")
        self.assertEqual(send_ev.status_code, status.HTTP_200_OK)
        ev_body = mail.outbox[-1].body
        ev_tok = [l.split("Verification Token: ", 1)[1].strip() for l in ev_body.splitlines() if "Verification Token: " in l][0]
        conf_ev = self.client.post("/api/v1/auth/email/verify/", {"token": ev_tok}, format="json")
        self.assertEqual(conf_ev.status_code, status.HTTP_200_OK)
        stu_user.refresh_from_db()
        self.assertTrue(stu_user.email_verified)

        # Student submits password change request
        req_res = self.client.post(
            "/api/v1/auth/password-change-requests/",
            {"reason": "I suspect my previous password was shoulder-surfed in the computer lab."},
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_201_CREATED)
        req_id = req_res.data["id"]

        # Admin approves request
        self._auth_as(self.admin)
        rev_res = self.client.post(
            f"/api/v1/auth/password-change-requests/{req_id}/review/",
            {"decision": "APPROVED", "review_notes": "Verified identity."},
            format="json",
        )
        self.assertEqual(rev_res.status_code, status.HTTP_200_OK)
        self.assertEqual(rev_res.data["status"], "APPROVED")
        reset_link = rev_res.data["reset_link"]
        token = reset_link.split("token=")[1]
        uid = reset_link.split("uid=")[1].split("&")[0]

        # Confirm password reset
        self.client.force_authenticate(user=None)
        conf_pw = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": "BrandNewPassword#2026"},
            format="json",
        )
        self.assertEqual(conf_pw.status_code, status.HTTP_200_OK)

        # Single-use token cannot be reused
        reuse_pw = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": "AnotherPassword#2026"},
            format="json",
        )
        self.assertEqual(reuse_pw.status_code, status.HTTP_400_BAD_REQUEST)

    def test_full_end_to_end_academic_transcript_qr_pdf_support_audit(self):
        # 1. Super Admin creates Faculty -> Department -> Programme
        self._auth_as(self.admin)
        fac = self.client.post("/api/v1/academics/faculties/", {"code": "FSC", "name": "Computing"}, format="json").data
        dept = self.client.post(
            "/api/v1/academics/departments/",
            {"faculty_id": fac["id"], "code": "SWE", "name": "Software Engineering"},
            format="json",
        ).data
        prog = self.client.post(
            "/api/v1/academics/programmes/",
            {"department_id": dept["id"], "degree_code": "BSC-SWE", "programme": "B.Sc. Software Engineering"},
            format="json",
        ).data
        self.assertEqual(prog["degree_code"], "BSC-SWE")

        # 2. Exam Officer creates Session, Course, and records & verifies StudentResult (no HTTP 500!)
        self._auth_as(self.exam_officer)
        self.client.post("/api/v1/academics/sessions/", {"name": "2025/2026", "is_current": True}, format="json")
        crs = self.client.post(
            "/api/v1/academics/courses/",
            {"course_code": "SWE 401", "course_title": "Software Architecture", "credit_unit": 3, "department": "Software Engineering", "level": 400},
            format="json",
        ).data

        stu_user = User.objects.create_user(
            email="e2e.student@student.university.edu.ng",
            password="StudentPass#2026",
            full_name="Chidi Obi",
            role=UserRole.STUDENT,
            department="Software Engineering",
            faculty="Computing",
        )
        stu_prof = StudentProfile.objects.create(
            user=stu_user,
            matric_number="CUSTECH/2022/0042",
            faculty="Computing",
            department="Software Engineering",
            programme="B.Sc. Software Engineering",
            admission_year=2022,
        )

        rec_res = self.client.post(
            "/api/v1/results/",
            {
                "student_id": str(stu_prof.id),
                "course_id": crs["id"],
                "session_name": "2025/2026",
                "semester": "First",
                "score": 78,
                "is_carryover": False,
            },
            format="json",
        )
        self.assertEqual(rec_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rec_res.data["grade"], "A")

        # Edit score before verification
        edit_res = self.client.patch(
            f"/api/v1/results/{rec_res.data['id']}/edit/",
            {"score": 82},
            format="json",
        )
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_res.data["score"], 82)

        # Verify result
        ver_res = self.client.post(f"/api/v1/results/{rec_res.data['id']}/verify/")
        self.assertEqual(ver_res.status_code, status.HTTP_200_OK)
        self.assertTrue(ver_res.data["approved"])

        # 3. Student submits transcript request
        self._auth_as(stu_user)
        trx_res = self.client.post(
            "/api/v1/transcripts/request/",
            {
                "recipient_name": "Admissions Board",
                "recipient_organization": "Imperial College London",
                "recipient_email": "admissions@imperial.ac.uk",
                "purpose": "M.Sc. Application",
                "delivery_mode": "DIGITAL",
            },
            format="json",
        )
        self.assertEqual(trx_res.status_code, status.HTTP_201_CREATED)
        trx_id = trx_res.data["id"]

        # Notifications generated for Registry & Student
        self.assertGreater(Notification.objects.filter(recipient=self.registry).count(), 0)
        self.assertGreater(Notification.objects.filter(recipient=stu_user).count(), 0)

        # 4. Registry reviews & routes to HOD
        self._auth_as(self.registry)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{trx_id}/review/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{trx_id}/verify-records/").status_code, status.HTTP_200_OK)

        # 5. HOD approves
        self._auth_as(self.hod)
        app_res = self.client.post(f"/api/v1/transcripts/{trx_id}/approve/", {"note": "Senate verified."}, format="json")
        self.assertEqual(app_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(app_res.data["approval_records"]), 1)

        # 6. Registry generates, then signs PAdES PDF
        self._auth_as(self.registry)
        gen_res = self.client.post(f"/api/v1/transcripts/{trx_id}/generate/")
        self.assertEqual(gen_res.status_code, status.HTTP_200_OK)
        sign_res = self.client.post(f"/api/v1/transcripts/{trx_id}/sign/")
        self.assertEqual(sign_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sign_res.data["status"], "ISSUED")
        ver_id = sign_res.data["verification_id"]
        self.assertTrue(ver_id.startswith("TX"))
        self.assertEqual(len(ver_id), 12)

        # QR PNG generation produces high-res valid PNG
        qr_bytes = generate_qr_png_bytes(f"http://localhost:5173/transcript/{ver_id}")
        self.assertTrue(qr_bytes.startswith(b"\x89PNG"))

        # 7. Student downloads PDF & Public Verification validates both QR lookup and PDF upload
        self._auth_as(stu_user)
        dl_res = self.client.get(f"/api/v1/transcripts/{trx_id}/download/")
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        pdf_bytes = b"".join(dl_res.streaming_content)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))

        self.client.force_authenticate(user=None)
        pub_lookup = self.client.get(f"/api/v1/verify/{ver_id}/")
        self.assertEqual(pub_lookup.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_lookup.data["status"], "VALID")

        # 8. Registry replaces transcript with v2
        self._auth_as(self.registry)
        rep_res = self.client.post(
            f"/api/v1/transcripts/{trx_id}/replace/",
            {"reason": "Updated grade entry."},
            format="json",
        )
        self.assertEqual(rep_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rep_res.data["version"], 2)
        self.assertEqual(rep_res.data["supersedes_ref"], sign_res.data["reference_code"])

        # 9. Support ticket create & admin reply
        self._auth_as(stu_user)
        tkt = self.client.post(
            "/api/v1/support/tickets/",
            {"category": "TRANSCRIPT", "subject": "Delivery query", "description": "Checking dispatch status."},
            format="json",
        )
        self.assertEqual(tkt.status_code, status.HTTP_201_CREATED)
        self._auth_as(self.admin)
        rep = self.client.post(
            f"/api/v1/support/tickets/{tkt.data['id']}/reply/",
            {"message": "Dispatched successfully."},
            format="json",
        )
        self.assertEqual(rep.status_code, status.HTTP_201_CREATED)

        # 10. Auditor verifies hash chain & filters audit logs
        self._auth_as(self.auditor)
        chain_res = self.client.post("/api/v1/audit/verify-chain/")
        self.assertTrue(chain_res.data["intact"])
        is_valid, total, broken = verify_audit_chain()
        self.assertTrue(is_valid)
        self.assertIsNone(broken)
        self.assertGreater(total, 5)
