"""Critical transcript workflow, scoping, signing, and verification fixes.

Covers: empty transcript approval and generation blocks, approval only
after Registry routing, signing only from GENERATED, blank department
and other department approver blocks, public verification by reference
code rejection and unissued leak prevention, and auditor draft download
block. Also checks Registry cannot approve, signing fails closed when
the engine is unavailable, draft PDFs are marked DRAFT, and dashboard
count definitions.
"""

import shutil
import tempfile
from unittest import mock

from django.core.files.base import ContentFile
from django.test import override_settings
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
from transcripts.models import TranscriptRequest, TranscriptStatus


TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix="veritranscript_critical_media_")


@override_settings(
    MEDIA_ROOT=TEMP_MEDIA_ROOT,
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class CriticalTranscriptFixesTestCase(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        self.password = "StrongPass#2026"
        self._ref_counter = 0

        self.admin = User.objects.create_superuser(
            email="admin.critical@university.edu.ng",
            password=self.password,
            full_name="Admin Critical",
        )
        # Registry Officer with a blank department keeps central access.
        self.registry = User.objects.create_user(
            email="registry.critical@university.edu.ng",
            password=self.password,
            full_name="Registry Officer",
            role=UserRole.REGISTRY_OFFICER,
            department="",
        )
        self.hod = User.objects.create_user(
            email="hod.critical@university.edu.ng",
            password=self.password,
            full_name="HOD Computer Science",
            role=UserRole.HOD,
            department="Computer Science",
        )
        self.blank_hod = User.objects.create_user(
            email="hod.blank@university.edu.ng",
            password=self.password,
            full_name="HOD No Department",
            role=UserRole.HOD,
            department="",
        )
        self.other_approver = User.objects.create_user(
            email="approver.other@university.edu.ng",
            password=self.password,
            full_name="Approver Software Engineering",
            role=UserRole.APPROVER,
            department="Software Engineering",
        )
        self.auditor = User.objects.create_user(
            email="auditor.critical@university.edu.ng",
            password=self.password,
            full_name="Auditor Critical",
            role=UserRole.AUDITOR,
            department="Internal Audit",
        )
        self.exam_officer = User.objects.create_user(
            email="exam.critical@university.edu.ng",
            password=self.password,
            full_name="Exam Officer",
            role=UserRole.EXAM_OFFICER,
            department="Computer Science",
        )

        self.student_user = User.objects.create_user(
            email="student.critical@student.university.edu.ng",
            password=self.password,
            full_name="Student Critical",
            role=UserRole.STUDENT,
            department="Computer Science",
        )
        self.student = StudentProfile.objects.create(
            user=self.student_user,
            matric_number="CSC/2022/9001",
            faculty="Computing",
            department="Computer Science",
            programme="B.Sc. Computer Science",
            admission_year=2022,
            gpa_scale=5.0,
        )
        self.empty_student_user = User.objects.create_user(
            email="empty.critical@student.university.edu.ng",
            password=self.password,
            full_name="Empty Student",
            role=UserRole.STUDENT,
            department="Computer Science",
        )
        self.empty_student = StudentProfile.objects.create(
            user=self.empty_student_user,
            matric_number="CSC/2022/9002",
            faculty="Computing",
            department="Computer Science",
            programme="B.Sc. Computer Science",
            admission_year=2022,
            gpa_scale=5.0,
        )

        session = AcademicSession.objects.create(name="2025/2026", is_current=True)
        semester = Semester.objects.create(session=session, name="First")
        course = Course.objects.create(
            course_code="CSC 401",
            course_title="Software Engineering",
            credit_unit=3,
            department="Computer Science",
        )
        StudentResult.objects.create(
            student=self.student,
            course=course,
            semester=semester,
            score=80,
            grade="A",
            grade_point=5.0,
            approved=True,
            verified_by=self.exam_officer,
        )

    def _transcript(self, student=None, status_value=TranscriptStatus.SUBMITTED, **kwargs):
        self._ref_counter += 1
        return TranscriptRequest.objects.create(
            student=student or self.student,
            reference_code=f"TRX-2026-{self._ref_counter:04d}",
            recipient_name="Admissions",
            recipient_organization="Example University",
            recipient_email="admissions@example.edu",
            purpose="Postgraduate Admission",
            status=status_value,
            **kwargs,
        )

    def _auth(self, user):
        self.client.force_authenticate(user=user)

    # Empty transcripts -------------------------------------------------

    def test_empty_transcript_approval_is_blocked(self):
        trx = self._transcript(
            student=self.empty_student,
            status_value=TranscriptStatus.ACADEMIC_VERIFICATION,
        )
        self._auth(self.hod)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/approve/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.ACADEMIC_VERIFICATION)

    def test_empty_transcript_draft_generation_is_blocked(self):
        trx = self._transcript(
            student=self.empty_student,
            status_value=TranscriptStatus.APPROVED,
        )
        self._auth(self.registry)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/generate/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.APPROVED)
        self.assertFalse(trx.pdf_file)

    # Workflow order ----------------------------------------------------

    def test_approval_from_submitted_is_blocked(self):
        trx = self._transcript(status_value=TranscriptStatus.SUBMITTED)
        self._auth(self.hod)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/approve/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.SUBMITTED)

    def test_registry_officer_cannot_approve(self):
        trx = self._transcript(status_value=TranscriptStatus.ACADEMIC_VERIFICATION)
        self._auth(self.registry)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/approve/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.ACADEMIC_VERIFICATION)

    def test_signing_from_approved_is_blocked(self):
        trx = self._transcript(status_value=TranscriptStatus.APPROVED)
        self._auth(self.registry)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/sign/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.APPROVED)

    def test_signing_fails_closed_when_engine_unavailable(self):
        trx = self._transcript(
            status_value=TranscriptStatus.GENERATED,
            verification_id="TXCRITICAL01",
        )
        self._auth(self.registry)
        with mock.patch(
            "transcripts.engine_adapter._load_team3_engine", return_value=None
        ):
            res = self.client.post(f"/api/v1/transcripts/{trx.id}/sign/")
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.GENERATED)
        self.assertFalse(trx.sha256_hash)

    # Department scoping ------------------------------------------------

    def test_blank_department_hod_has_no_approval_or_list_access(self):
        trx = self._transcript(status_value=TranscriptStatus.ACADEMIC_VERIFICATION)
        self._auth(self.blank_hod)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/approve/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.ACADEMIC_VERIFICATION)

        list_res = self.client.get("/api/v1/transcripts/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 0)

        students_res = self.client.get("/api/v1/students/")
        self.assertEqual(students_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(students_res.data), 0)

    def test_approver_from_other_department_is_blocked(self):
        trx = self._transcript(status_value=TranscriptStatus.ACADEMIC_VERIFICATION)
        self._auth(self.other_approver)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/approve/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        trx.refresh_from_db()
        self.assertEqual(trx.status, TranscriptStatus.ACADEMIC_VERIFICATION)

    def test_registry_blank_department_keeps_central_list_access(self):
        self._transcript(status_value=TranscriptStatus.SUBMITTED)
        self._auth(self.registry)
        res = self.client.get("/api/v1/transcripts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)

    # Public verification ----------------------------------------------

    def test_public_verification_rejects_reference_code(self):
        trx = self._transcript(
            status_value=TranscriptStatus.ISSUED,
            verification_id="TXCRITICAL02",
        )
        self.client.force_authenticate(user=None)
        by_ref = self.client.get(f"/api/v1/verify/{trx.reference_code}/")
        self.assertEqual(by_ref.status_code, status.HTTP_200_OK)
        self.assertEqual(by_ref.data["status"], "NOT_FOUND")
        self.assertNotIn("student_name", by_ref.data)
        self.assertNotIn("verification_id", by_ref.data)

        by_id = self.client.get(f"/api/v1/verify/{trx.verification_id}/")
        self.assertEqual(by_id.status_code, status.HTTP_200_OK)
        self.assertEqual(by_id.data["status"], "VALID")

    def test_public_verification_does_not_leak_unissued_record(self):
        trx = self._transcript(
            status_value=TranscriptStatus.GENERATED,
            verification_id="TXCRITICAL03",
        )
        self.client.force_authenticate(user=None)
        res = self.client.get(f"/api/v1/verify/{trx.verification_id}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "NOT_FOUND")
        self.assertNotIn("verification_id", res.data)
        self.assertNotIn("transcript_ref", res.data)
        self.assertNotIn("student_name", res.data)

    def test_public_verification_revoked_hides_reason(self):
        trx = self._transcript(
            status_value=TranscriptStatus.REVOKED,
            verification_id="TXCRITICAL04",
            revocation_reason="Internal investigation detail.",
        )
        self.client.force_authenticate(user=None)
        res = self.client.get(f"/api/v1/verify/{trx.verification_id}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "REVOKED")
        self.assertNotIn("revocation_reason", res.data)

    # Draft PDF access and marking --------------------------------------

    def test_auditor_cannot_download_draft_pdf(self):
        trx = self._transcript(
            status_value=TranscriptStatus.GENERATED,
            verification_id="TXCRITICAL05",
        )
        trx.pdf_file.save("draft.pdf", ContentFile(b"%PDF-1.4 draft"), save=True)

        self._auth(self.auditor)
        res = self.client.get(f"/api/v1/transcripts/{trx.id}/download/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Registry Officer with blank department can still download.
        self._auth(self.registry)
        ok = self.client.get(f"/api/v1/transcripts/{trx.id}/download/")
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        b"".join(ok.streaming_content)

    def test_generated_draft_pdf_is_marked_draft_without_signature_wording(self):
        trx = self._transcript(status_value=TranscriptStatus.APPROVED)
        self._auth(self.registry)
        res = self.client.post(f"/api/v1/transcripts/{trx.id}/generate/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], TranscriptStatus.GENERATED)
        # Verification ID stays hidden until issuance.
        self.assertIsNone(res.data["verification_id"])

        trx.refresh_from_db()
        pdf_bytes = trx.pdf_file.read()
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        try:
            from io import BytesIO

            from pypdf import PdfReader

            text = "\n".join(
                page.extract_text() or "" for page in PdfReader(BytesIO(pdf_bytes)).pages
            )
        except ImportError:
            text = pdf_bytes.decode("latin-1", "ignore")
        self.assertIn("DRAFT", text)
        self.assertNotIn("Tamper-Evident", text)
        self.assertNotIn("digitally signed", text.lower().replace("not signed", ""))

    # Dashboard counts ---------------------------------------------------

    def test_overview_count_definitions(self):
        self._transcript(status_value=TranscriptStatus.SUBMITTED)
        self._transcript(status_value=TranscriptStatus.PENDING_REVIEW)
        self._transcript(status_value=TranscriptStatus.UNDER_REVIEW)
        self._transcript(status_value=TranscriptStatus.ACADEMIC_VERIFICATION)
        self._transcript(status_value=TranscriptStatus.APPROVED)
        self._transcript(status_value=TranscriptStatus.GENERATED)
        self._transcript(status_value=TranscriptStatus.ISSUED)
        self._transcript(status_value=TranscriptStatus.REVOKED)
        self._transcript(status_value=TranscriptStatus.REJECTED)

        self._auth(self.admin)
        res = self.client.get("/api/v1/admin/overview/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["pending_requests"], 4)
        # Approved counts every request that passed approval.
        self.assertEqual(res.data["approved_transcripts"], 4)
        self.assertEqual(res.data["issued_transcripts"], 1)
        self.assertEqual(res.data["revoked_transcripts"], 1)
