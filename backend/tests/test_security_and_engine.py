"""Guide Section 13 Security & Transcript Engine PAdES/QR Integration Tests."""

import shutil
import tempfile
import uuid

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from academics.models import AcademicSession, Course, Semester, StudentProfile, StudentResult
from accounts.models import User, UserRole
from transcripts.models import TranscriptRequest, TranscriptStatus
import transcript_engine as te


TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix="veritranscript_sec_media_")


@override_settings(
    MEDIA_ROOT=TEMP_MEDIA_ROOT,
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class SecurityAndEngineTestCase(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        self.password = "StrongPass#2026"
        self.admin = User.objects.create_superuser(
            email="admin.sec@university.edu.ng",
            password=self.password,
            full_name="Admin Sec",
        )
        self.registry = User.objects.create_user(
            email="registry.sec@university.edu.ng",
            password=self.password,
            full_name="Registry Officer",
            role=UserRole.REGISTRY_OFFICER,
            department="Registry",
        )
        self.hod = User.objects.create_user(
            email="hod.sec@university.edu.ng",
            password=self.password,
            full_name="HOD Approver",
            role=UserRole.HOD,
            department="Computer Science",
        )
        self.student_user = User.objects.create_user(
            email="student.sec@university.edu.ng",
            password=self.password,
            full_name="Ada Lovelace",
            role=UserRole.STUDENT,
            department="Computer Science",
        )
        self.student = StudentProfile.objects.create(
            user=self.student_user,
            matric_number="CSC/2022/001",
            faculty="Computing",
            department="Computer Science",
            programme="B.Sc. Computer Science",
            admission_year=2022,
            gpa_scale=5.0,
        )
        session = AcademicSession.objects.create(name="2024/2025")
        semester = Semester.objects.create(session=session, name="First")
        course = Course.objects.create(
            course_code="CSC 301",
            course_title="Cryptography and Network Security",
            credit_unit=3,
            department="Computer Science",
        )
        StudentResult.objects.create(
            student=self.student,
            course=course,
            semester=semester,
            score=90,
            grade="A",
            grade_point=5.0,
            approved=True,
        )
        self.transcript = TranscriptRequest.objects.create(
            student=self.student,
            reference_code="TRX-SEC-0001",
            recipient_name="Admissions",
            recipient_organization="MIT",
            purpose="Postgraduate",
            status=TranscriptStatus.SUBMITTED,
        )

    def test_signing_without_hod_approval_is_rejected(self):
        self.client.force_authenticate(user=self.registry)
        resp = self.client.post(f"/api/v1/transcripts/{self.transcript.id}/sign/")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_student_denied_registry_and_signing_endpoints(self):
        self.client.force_authenticate(user=self.student_user)
        resp_sign = self.client.post(f"/api/v1/transcripts/{self.transcript.id}/sign/")
        self.assertEqual(resp_sign.status_code, status.HTTP_403_FORBIDDEN)
        resp_status = self.client.get("/api/v1/signing/status/")
        self.assertEqual(resp_status.status_code, status.HTTP_403_FORBIDDEN)

    def test_real_pades_sign_verify_tamper_and_revoke_flow(self):
        # 1. Registry reviews and routes, then HOD approves
        self.client.force_authenticate(user=self.registry)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{self.transcript.id}/review/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post(f"/api/v1/transcripts/{self.transcript.id}/verify-records/").status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=self.hod)
        approve_resp = self.client.post(
            f"/api/v1/transcripts/{self.transcript.id}/approve/",
            {"comment": "Verified"},
            format="json",
        )
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)

        # 2. Generate, then sign and issue as Registry
        self.client.force_authenticate(user=self.registry)
        gen_resp = self.client.post(f"/api/v1/transcripts/{self.transcript.id}/generate/")
        self.assertEqual(gen_resp.status_code, status.HTTP_200_OK)
        sign_resp = self.client.post(f"/api/v1/transcripts/{self.transcript.id}/sign/")
        self.assertEqual(sign_resp.status_code, status.HTTP_200_OK)
        self.transcript.refresh_from_db()
        self.assertEqual(self.transcript.status, TranscriptStatus.ISSUED)
        self.assertIsNotNone(self.transcript.verification_id)

        signed_pdf_bytes = self.transcript.pdf_file.read()
        self.assertTrue(signed_pdf_bytes.startswith(b"%PDF-"))

        # Verify PAdES signature directly with transcript_engine
        direct_check = te.verify_transcript_pdf(signed_pdf_bytes, self.transcript.sha256_hash)
        self.assertTrue(direct_check["signature_valid"])
        self.assertTrue(direct_check["document_hash_match"])

        # 3. Original signed PDF passes public upload verification
        self.client.force_authenticate(user=None)
        upload_ok = self.client.post(
            "/api/v1/verify/document/",
            {
                "file": SimpleUploadedFile("transcript.pdf", signed_pdf_bytes, content_type="application/pdf"),
                "verification_id": str(self.transcript.verification_id),
            },
            format="multipart",
        )
        self.assertEqual(upload_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(upload_ok.data["status"], "VALID")
        self.assertTrue(upload_ok.data["signature_valid"])

        # 4. Tampered PDF (or forged PDF with copied QR / valid verification_id) fails signature check
        tampered_pdf = signed_pdf_bytes.replace(
            b"University Academic Registry", b"Forged Academic Registry!!"
        )
        upload_tampered = self.client.post(
            "/api/v1/verify/document/",
            {
                "file": SimpleUploadedFile("forged.pdf", tampered_pdf, content_type="application/pdf"),
                "verification_id": str(self.transcript.verification_id),
            },
            format="multipart",
        )
        self.assertEqual(upload_tampered.status_code, status.HTTP_200_OK)
        self.assertEqual(upload_tampered.data["status"], "INVALID")
        self.assertFalse(upload_tampered.data["signature_valid"])

        # 5. Non-PDF disguised as .pdf is rejected
        fake_pdf = self.client.post(
            "/api/v1/verify/document/",
            {
                "file": SimpleUploadedFile("evil.pdf", b"NOT_A_PDF_HEADER", content_type="application/pdf"),
            },
            format="multipart",
        )
        self.assertEqual(fake_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(fake_pdf.data["status"], "INVALID")

        # 6. Unknown verification ID returns NOT_FOUND
        not_found = self.client.get(f"/api/v1/verify/{uuid.uuid4()}/")
        self.assertEqual(not_found.status_code, status.HTTP_200_OK)
        self.assertEqual(not_found.data["status"], "NOT_FOUND")

        # 7. Dual-control revocation: Registry initiates, Admin approves
        self.client.force_authenticate(user=self.registry)
        init_rev = self.client.post(
            f"/api/v1/transcripts/{self.transcript.id}/revoke/initiate/",
            {"reason": "Grade correction required"},
            format="json",
        )
        self.assertEqual(init_rev.status_code, status.HTTP_201_CREATED)
        rev_id = init_rev.data["id"]

        # Same officer cannot self-approve
        self_app = self.client.post(f"/api/v1/revocations/{rev_id}/approve/")
        self.assertEqual(self_app.status_code, status.HTTP_403_FORBIDDEN)

        # Second authorised officer (Admin) approves
        self.client.force_authenticate(user=self.admin)
        app_rev = self.client.post(f"/api/v1/revocations/{rev_id}/approve/")
        self.assertEqual(app_rev.status_code, status.HTTP_200_OK)

        # Public verification now returns REVOKED
        self.client.force_authenticate(user=None)
        rev_verify = self.client.get(f"/api/v1/verify/{self.transcript.verification_id}/")
        self.assertEqual(rev_verify.status_code, status.HTTP_200_OK)
        self.assertEqual(rev_verify.data["status"], "REVOKED")

    def test_signing_key_self_test_endpoint(self):
        self.client.force_authenticate(user=self.registry)
        resp = self.client.post("/api/v1/signing/key-test/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["ok"])

    def test_super_admin_reset_mfa_rotates_secret_and_denies_non_admin(self):
        import pyotp

        # Non-admin (Registry) cannot reset MFA
        self.client.force_authenticate(user=self.registry)
        denied = self.client.post(f"/api/v1/users/{self.hod.id}/reset-mfa/")
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        # Super Admin rotates HOD MFA secret
        self.client.force_authenticate(user=self.admin)
        resp = self.client.post(f"/api/v1/users/{self.hod.id}/reset-mfa/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("mfa_secret", resp.data)
        self.assertTrue(resp.data["otpauth_uri"].startswith("otpauth://totp/"))

        # Verify the newly rotated secret produces valid TOTP codes
        self.hod.refresh_from_db()
        self.assertEqual(self.hod.mfa_secret, "")
        self.assertEqual(self.hod.get_mfa_secret(), resp.data["mfa_secret"])
        code = pyotp.TOTP(resp.data["mfa_secret"]).now()
        self.assertTrue(self.hod.verify_totp(code))

    def test_prometheus_metrics_endpoint_exposed(self):
        resp = self.client.get("/metrics")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn(b"django_http_", resp.content)
