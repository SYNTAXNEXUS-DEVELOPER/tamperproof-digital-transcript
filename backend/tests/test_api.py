"""Comprehensive API, RBAC, MFA, lifecycle, verification, and hash-chain audit tests."""

import shutil
import tempfile

from django.contrib.auth.tokens import default_token_generator
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
import pyotp
from rest_framework import status
from rest_framework.test import APITestCase

from academics.models import (
    AcademicSession,
    Course,
    Semester,
    StudentProfile,
    StudentResult,
)
from accounts.models import User, UserRole
from audit.models import AuditEvent
from audit.services import verify_audit_chain
from transcripts.models import (
    ApprovalRecord,
    RevocationRecord,
    TranscriptRequest,
    TranscriptStatus,
    VerificationLog,
)


TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix="veritranscript_test_media_")


@override_settings(
    MEDIA_ROOT=TEMP_MEDIA_ROOT,
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class VeriTranscriptBackendAPITestCase(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        self.password = "StrongPass#2026"

        self.admin = User.objects.create_superuser(
            email="admin@university.edu.ng",
            password=self.password,
            full_name="Dr. Adewale Ogunleye",
        )
        self.registry = User.objects.create_user(
            email="registry@university.edu.ng",
            password=self.password,
            full_name="Mrs. Folake Adeyemi",
            role=UserRole.REGISTRY_OFFICER,
            department="Academic Registry",
            mfa_enabled=True,
            mfa_enrolled_at=timezone.now(),
        )
        self.exam_officer = User.objects.create_user(
            email="exams@university.edu.ng",
            password=self.password,
            full_name="Mr. Chinedu Okafor",
            role=UserRole.EXAM_OFFICER,
            department="Computer Science",
            faculty="Computing & Engineering",
            mfa_enabled=True,
        )
        self.hod = User.objects.create_user(
            email="hod.csc@university.edu.ng",
            password=self.password,
            full_name="Prof. Amina Bello",
            role=UserRole.HOD,
            department="Computer Science",
            faculty="Computing & Engineering",
            mfa_enabled=True,
        )
        self.student_user = User.objects.create_user(
            email="t.balogun@student.university.edu.ng",
            password=self.password,
            full_name="Tunde Balogun",
            role=UserRole.STUDENT,
            department="Computer Science",
            faculty="Computing & Engineering",
            mfa_enabled=False,
        )
        self.other_student_user = User.objects.create_user(
            email="n.eze@student.university.edu.ng",
            password=self.password,
            full_name="Ngozi Eze",
            role=UserRole.STUDENT,
            department="Software Engineering",
            faculty="Computing & Engineering",
            mfa_enabled=False,
        )
        self.auditor = User.objects.create_user(
            email="auditor@university.edu.ng",
            password=self.password,
            full_name="Ms. Zainab Yusuf",
            role=UserRole.AUDITOR,
            department="Internal Audit",
            mfa_enabled=True,
        )

        # Academic fixtures
        self.session = AcademicSession.objects.create(name="2025/2026", is_current=True)
        self.sem1 = Semester.objects.create(session=self.session, name=Semester.SemesterName.FIRST)
        self.sem2 = Semester.objects.create(session=self.session, name=Semester.SemesterName.SECOND)

        self.course1 = Course.objects.create(
            course_code="SWE 401",
            course_title="Software Design & Architecture",
            credit_unit=3,
            department="Computer Science",
            level=400,
        )
        self.course2 = Course.objects.create(
            course_code="CSC 407",
            course_title="Research Methods in Computing",
            credit_unit=2,
            department="Computer Science",
            level=400,
        )

        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            matric_number="CSC/2022/0418",
            faculty="Computing & Engineering",
            department="Computer Science",
            programme="B.Sc. Computer Science",
            admission_year=2022,
            graduation_year=2026,
            gpa_scale=5.0,
        )
        self.other_student_profile = StudentProfile.objects.create(
            user=self.other_student_user,
            matric_number="SWE/2022/0192",
            faculty="Computing & Engineering",
            department="Software Engineering",
            programme="B.Sc. Software Engineering",
            admission_year=2022,
            graduation_year=2026,
            gpa_scale=5.0,
        )

        self.approved_result = StudentResult.objects.create(
            student=self.student_profile,
            semester=self.sem1,
            course=self.course1,
            score=78,  # Grade A, 5.0
            approved=True,
            verified_by=self.exam_officer,
        )
        self.pending_result = StudentResult.objects.create(
            student=self.student_profile,
            semester=self.sem2,
            course=self.course2,
            score=65,  # Grade B, 4.0
            approved=False,
        )

    def _authenticate(self, user: User):
        self.client.force_authenticate(user=user)

    # ------------------------------------------------------------------
    # Authentication, MFA, Refresh & Password Reset
    # ------------------------------------------------------------------
    def test_student_login_without_mfa_and_token_refresh(self):
        res = self.client.post(
            "/api/v1/auth/login/",
            {"email": self.student_user.email, "password": self.password},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data["mfa_required"])
        self.assertIn("access", res.data["tokens"])
        self.assertIn("refresh", res.data["tokens"])
        self.assertEqual(res.data["user"]["role"], UserRole.STUDENT)

        # Access /auth/me/ with Bearer token
        access = res.data["tokens"]["access"]
        me_res = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["email"], self.student_user.email)

        # Refresh token
        refresh_res = self.client.post(
            "/api/v1/auth/refresh/",
            {"refresh": res.data["tokens"]["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_res.data)

    def test_staff_login_with_totp_mfa(self):
        login_res = self.client.post(
            "/api/v1/auth/login/",
            {"email": self.registry.email, "password": self.password},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertTrue(login_res.data["mfa_required"])
        mfa_token = login_res.data["mfa_session_token"]
        self.assertNotIn("tokens", login_res.data)

        # Wrong 6-digit code fails
        bad_res = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {"mfa_session_token": mfa_token, "code": "000000"},
            format="json",
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid TOTP code succeeds
        valid_code = pyotp.TOTP(self.registry.get_mfa_secret()).now()
        ok_res = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {"mfa_session_token": mfa_token, "code": valid_code},
            format="json",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertFalse(ok_res.data["mfa_required"])
        self.assertIn("access", ok_res.data["tokens"])

        # Replaying a used MFA session fails
        replay_res = self.client.post(
            "/api/v1/auth/mfa/verify/",
            {"mfa_session_token": mfa_token, "code": valid_code},
            format="json",
        )
        self.assertEqual(replay_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_reset_flow(self):
        from django.core import mail
        from accounts.models import InstitutionalSettings

        cfg = InstitutionalSettings.get_solo()
        cfg.require_admin_password_approval = False
        cfg.save(update_fields=["require_admin_password_approval"])

        req_res = self.client.post(
            "/api/v1/auth/password-reset/",
            {"email": self.student_user.email},
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        self.assertIn("detail", req_res.data)

        body = mail.outbox[-1].body
        token = [line.split("Token: ", 1)[1].strip() for line in body.splitlines() if line.startswith("Token: ")][0]
        uid = urlsafe_base64_encode(force_bytes(self.student_user.pk))
        new_pw = "NewSecurePass#2026"
        confirm_res = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": new_pw},
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)

        login_res = self.client.post(
            "/api/v1/auth/login/",
            {"email": self.student_user.email, "password": new_pw},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

    # ------------------------------------------------------------------
    # Students, Academics, GPA/CGPA & Result Verification
    # ------------------------------------------------------------------
    def test_student_profile_gpa_and_exam_officer_result_verification(self):
        self._authenticate(self.student_user)

        # Student sees own profile with initial CGPA (only approved SWE 401 = 5.0)
        prof_res = self.client.get("/api/v1/students/me/profile/")
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prof_res.data["matric_number"], "CSC/2022/0418")
        self.assertEqual(prof_res.data["cgpa"], 5.0)
        self.assertEqual(prof_res.data["total_credits"], 3)

        # Student cannot read another student's profile or results
        forb_prof = self.client.get(f"/api/v1/students/{self.other_student_profile.id}/")
        self.assertEqual(forb_prof.status_code, status.HTTP_403_FORBIDDEN)
        forb_res = self.client.get(f"/api/v1/results/{self.other_student_profile.id}/")
        self.assertEqual(forb_res.status_code, status.HTTP_403_FORBIDDEN)

        # Student cannot verify own results
        forb_verify = self.client.post(f"/api/v1/results/{self.pending_result.id}/verify/")
        self.assertEqual(forb_verify.status_code, status.HTTP_403_FORBIDDEN)

        # Exam officer verifies pending CSC 407 (2 units, B=4.0)
        self._authenticate(self.exam_officer)
        verify_res = self.client.post(f"/api/v1/results/{self.pending_result.id}/verify/")
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data["approved"])
        self.assertEqual(verify_res.data["verified_by"], self.exam_officer.full_name)

        # Weighted CGPA updates: (3*5.0 + 2*4.0) / 5 = 23/5 = 4.60
        updated_prof = self.client.get(f"/api/v1/students/{self.student_profile.id}/")
        self.assertEqual(updated_prof.status_code, status.HTTP_200_OK)
        self.assertEqual(updated_prof.data["cgpa"], 4.6)
        self.assertEqual(updated_prof.data["total_credits"], 5)
        self.assertEqual(updated_prof.data["standing"], "First Class Honours")

        # Sessions & courses return direct arrays
        ses_res = self.client.get("/api/v1/academics/sessions/")
        self.assertEqual(ses_res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(ses_res.data, list)
        self.assertEqual(len(ses_res.data[0]["semesters"]), 2)

        crs_res = self.client.get("/api/v1/academics/courses/")
        self.assertEqual(crs_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(crs_res.data), 2)

        # Staff search students
        search_res = self.client.get("/api/v1/students/?search=CSC/2022")
        self.assertEqual(search_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(search_res.data), 1)

    # ------------------------------------------------------------------
    # Full Transcript Lifecycle, Download, Public Verification & Tamper Detection
    # ------------------------------------------------------------------
    def test_end_to_end_transcript_lifecycle_verification_revocation_and_replacement(self):
        # 1. Student submits request
        self._authenticate(self.student_user)
        create_res = self.client.post(
            "/api/v1/transcripts/request/",
            {
                "recipient_name": "Graduate Admissions",
                "recipient_organization": "University of Oxford",
                "recipient_email": "admissions@ox.ac.uk",
                "purpose": "Postgraduate Admission",
                "delivery_mode": "DIGITAL",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        trx_id = create_res.data["id"]
        self.assertEqual(create_res.data["status"], TranscriptStatus.SUBMITTED)
        self.assertEqual(create_res.data["version"], 1)

        # Registry cannot sign before HOD approves
        self._authenticate(self.registry)
        premature_sign = self.client.post(f"/api/v1/transcripts/{trx_id}/sign/")
        self.assertEqual(premature_sign.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Registry reviews and routes, then HOD approves
        self._authenticate(self.registry)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{trx_id}/review/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{trx_id}/verify-records/").status_code, status.HTTP_200_OK)
        self._authenticate(self.hod)
        approve_res = self.client.post(f"/api/v1/transcripts/{trx_id}/approve/")
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data["status"], TranscriptStatus.APPROVED)
        self.assertTrue(
            ApprovalRecord.objects.filter(
                transcript_id=trx_id,
                decision=ApprovalRecord.Decision.APPROVED,
            ).exists()
        )

        # 3. Registry generates draft PDF
        self._authenticate(self.registry)
        gen_res = self.client.post(f"/api/v1/transcripts/{trx_id}/generate/")
        self.assertEqual(gen_res.status_code, status.HTTP_200_OK)
        self.assertEqual(gen_res.data["status"], TranscriptStatus.GENERATED)

        # Public lookup while GENERATED (not yet issued) must not leak existence
        self.assertIsNone(gen_res.data["verification_id"])
        unissued_id = TranscriptRequest.objects.get(pk=trx_id).verification_id
        self.client.force_authenticate(user=None)
        pending_verify = self.client.get(f"/api/v1/verify/{unissued_id}/")
        self.assertEqual(pending_verify.status_code, status.HTTP_200_OK)
        self.assertEqual(pending_verify.data["status"], "NOT_FOUND")
        self.assertNotIn("verification_id", pending_verify.data)

        # 4. Registry signs & issues transcript
        self._authenticate(self.registry)
        sign_res = self.client.post(f"/api/v1/transcripts/{trx_id}/sign/")
        self.assertEqual(sign_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sign_res.data["status"], TranscriptStatus.ISSUED)
        self.assertIsNotNone(sign_res.data["verification_id"])
        self.assertIsNotNone(sign_res.data["sha256_hash"])
        verification_id = sign_res.data["verification_id"]
        signed_obj = TranscriptRequest.objects.get(pk=trx_id)
        self.assertIn("courses", signed_obj.academic_snapshot)
        self.assertEqual(len(signed_obj.academic_snapshot["courses"]), 1)

        # 5. Student downloads issued PDF
        self._authenticate(self.student_user)
        dl_res = self.client.get(f"/api/v1/transcripts/{trx_id}/download/")
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dl_res["Content-Type"], "application/pdf")
        pdf_bytes = b"".join(dl_res.streaming_content)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))

        # Other student cannot download this PDF
        self._authenticate(self.other_student_user)
        other_dl = self.client.get(f"/api/v1/transcripts/{trx_id}/download/")
        self.assertEqual(other_dl.status_code, status.HTTP_403_FORBIDDEN)

        # 6. Public verification by ID -> VALID
        self.client.force_authenticate(user=None)
        lookup_res = self.client.get(f"/api/v1/verify/{verification_id}/")
        self.assertEqual(lookup_res.status_code, status.HTTP_200_OK)
        self.assertEqual(lookup_res.data["status"], "VALID")
        self.assertEqual(lookup_res.data["matric_number"], "CSC/2022/0418")

        # Unknown verification ID -> NOT_FOUND
        not_found_res = self.client.get("/api/v1/verify/non-existent-id/")
        self.assertEqual(not_found_res.status_code, status.HTTP_200_OK)
        self.assertEqual(not_found_res.data["status"], "NOT_FOUND")

        # 7. Public PDF upload with authentic PDF -> VALID
        authentic_upload = SimpleUploadedFile("official.pdf", pdf_bytes, content_type="application/pdf")
        doc_ok = self.client.post(
            "/api/v1/verify/document/",
            {"file": authentic_upload, "verification_id": verification_id},
            format="multipart",
        )
        self.assertEqual(doc_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(doc_ok.data["status"], "VALID")
        self.assertTrue(doc_ok.data["signature_valid"])
        self.assertTrue(doc_ok.data["document_hash_match"])

        # 8. Public PDF upload with 1-byte tampered PDF -> INVALID
        tampered_bytes = pdf_bytes + b"\n%tampered"
        tampered_upload = SimpleUploadedFile("tampered.pdf", tampered_bytes, content_type="application/pdf")
        doc_bad = self.client.post(
            "/api/v1/verify/document/",
            {"file": tampered_upload, "verification_id": verification_id},
            format="multipart",
        )
        self.assertEqual(doc_bad.status_code, status.HTTP_200_OK)
        self.assertEqual(doc_bad.data["status"], "INVALID")
        self.assertFalse(doc_bad.data["document_hash_match"])

        # 8b. Non-PDF disguised with .pdf extension is rejected via magic-byte check
        fake_pdf = SimpleUploadedFile("fake.pdf", b"NOT A REAL PDF", content_type="application/pdf")
        fake_res = self.client.post(
            "/api/v1/verify/document/",
            {"file": fake_pdf, "verification_id": verification_id},
            format="multipart",
        )
        self.assertEqual(fake_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fake_res.data["status"], "INVALID")
        self.assertGreaterEqual(VerificationLog.objects.count(), 4)

        # 9. Registry revokes issued transcript
        self._authenticate(self.registry)
        revoke_res = self.client.post(
            f"/api/v1/transcripts/{trx_id}/revoke/",
            {"reason": "Grade correction approved by Senate."},
            format="json",
        )
        self.assertEqual(revoke_res.status_code, status.HTTP_200_OK)
        self.assertEqual(revoke_res.data["status"], TranscriptStatus.REVOKED)
        self.assertTrue(RevocationRecord.objects.filter(transcript_id=trx_id).exists())

        # Public verification now reports REVOKED
        self.client.force_authenticate(user=None)
        rev_lookup = self.client.get(f"/api/v1/verify/{verification_id}/")
        self.assertEqual(rev_lookup.status_code, status.HTTP_200_OK)
        self.assertEqual(rev_lookup.data["status"], "REVOKED")
        self.assertNotIn("revocation_reason", rev_lookup.data)

        # 10. Registry creates replacement version v2
        self._authenticate(self.registry)
        rep_res = self.client.post(f"/api/v1/transcripts/{trx_id}/replace/")
        self.assertEqual(rep_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rep_res.data["version"], 2)
        self.assertEqual(rep_res.data["status"], TranscriptStatus.UNDER_REVIEW)
        self.assertTrue(rep_res.data["reference_code"].endswith("-R"))

    def test_hod_rejection_flow(self):
        self._authenticate(self.student_user)
        created = self.client.post(
            "/api/v1/transcripts/request/",
            {
                "recipient_name": "HR Office",
                "recipient_organization": "Paystack",
                "recipient_email": "hr@paystack.com",
                "purpose": "Employment Verification",
                "delivery_mode": "OFFICIAL_PORTAL",
            },
            format="json",
        )
        trx_id = created.data["id"]

        self._authenticate(self.hod)
        rej = self.client.post(
            f"/api/v1/transcripts/{trx_id}/reject/",
            {"reason": "Pending verification of CSC 407."},
            format="json",
        )
        self.assertEqual(rej.status_code, status.HTTP_200_OK)
        self.assertEqual(rej.data["status"], TranscriptStatus.REJECTED)
        self.assertEqual(rej.data["rejection_reason"], "Pending verification of CSC 407.")

    # ------------------------------------------------------------------
    # Admin User Governance, System Overview & Tamper-Evident Audit Chain
    # ------------------------------------------------------------------
    def test_admin_governance_overview_and_immutable_hash_chain(self):
        # Non-admin blocked from /users/
        self._authenticate(self.student_user)
        self.assertEqual(self.client.get("/api/v1/users/").status_code, status.HTTP_403_FORBIDDEN)

        # Admin lists & updates user role/status
        self._authenticate(self.admin)
        users_res = self.client.get("/api/v1/users/")
        self.assertEqual(users_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(users_res.data), 6)

        patch_res = self.client.patch(
            f"/api/v1/users/{self.exam_officer.id}/",
            {"role": UserRole.HOD, "is_active": True},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["role"], UserRole.HOD)

        # Admin overview metrics
        ov_res = self.client.get("/api/v1/admin/overview/")
        self.assertEqual(ov_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ov_res.data["total_students"], 2)
        self.assertEqual(ov_res.data["signing_key_status"], "ACTIVE")

        # Auditor reads audit log and verifies hash chain
        self._authenticate(self.auditor)
        aud_res = self.client.get("/api/v1/audit/?event_type=USER_ROLE_UPDATED")
        self.assertEqual(aud_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(aud_res.data), 1)

        chain_res = self.client.get("/api/v1/audit/verify-chain/")
        self.assertEqual(chain_res.status_code, status.HTTP_200_OK)
        self.assertTrue(chain_res.data["valid"])
        self.assertGreaterEqual(chain_res.data["total_events"], 1)

        # Direct model mutation/deletion is prevented
        event = AuditEvent.objects.first()
        with self.assertRaises(ValueError):
            event.details = "tampered"
            event.save()
        with self.assertRaises(ValueError):
            event.delete()

        # Verify chain helper directly
        is_valid, count, broken = verify_audit_chain()
        self.assertTrue(is_valid)
        self.assertIsNone(broken)
        self.assertGreaterEqual(count, 1)
