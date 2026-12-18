"""Idempotent management command to seed realistic VeriTranscript institutional demo data."""

import uuid

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.utils import timezone

from academics.models import (
    AcademicSession,
    Course,
    CourseRegistration,
    Department,
    Faculty,
    Programme,
    Semester,
    StaffProfile,
    StudentProfile,
    StudentResult,
)
from accounts.models import User, UserRole
from audit.models import AuditEvent, AuditEventType, AuditOutcome
from audit.services import log_audit_event
from transcripts.engine_adapter import generate_and_sign_transcript
from transcripts.models import (
    ApprovalRecord,
    CryptographicKey,
    DeliveryMode,
    RevocationRecord,
    TranscriptRequest,
    TranscriptStatus,
)


class Command(BaseCommand):
    help = "Seed idempotent VeriTranscript institutional accounts, academic records, and sample transcripts."

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            default="VeriTranscript#2026",
            help="Default password for seeded demo accounts (default: VeriTranscript#2026).",
        )

    def handle(self, *args, **options):
        default_pw = options["password"]

        users_spec = [
            ("admin@university.edu.ng", "Dr. Adewale Ogunleye", UserRole.SUPER_ADMIN, "", "", True, True),
            ("registry@university.edu.ng", "Mrs. Folake Adeyemi", UserRole.REGISTRY_OFFICER, "Academic Registry", "", True, False),
            ("exams@university.edu.ng", "Mr. Chinedu Okafor", UserRole.EXAM_OFFICER, "Computer Science", "Computing & Engineering", True, False),
            ("hod.csc@university.edu.ng", "Prof. Amina Bello", UserRole.HOD, "Computer Science", "Computing & Engineering", True, False),
            ("t.balogun@student.university.edu.ng", "Tunde Balogun", UserRole.STUDENT, "Computer Science", "Computing & Engineering", False, False),
            ("n.eze@student.university.edu.ng", "Ngozi Eze", UserRole.STUDENT, "Software Engineering", "Computing & Engineering", False, False),
            ("auditor@university.edu.ng", "Ms. Zainab Yusuf", UserRole.AUDITOR, "Internal Audit", "", True, False),
        ]

        users = {}
        for email, full_name, role, dept, faculty, mfa, is_super in users_spec:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "full_name": full_name,
                    "role": role,
                    "department": dept,
                    "faculty": faculty,
                    "mfa_enabled": mfa,
                    "is_active": True,
                    "is_staff": is_super,
                    "is_superuser": is_super,
                },
            )
            if created:
                user.set_password(default_pw)
                user.save(update_fields=["password"])
            users[email] = user

        # Faculties, Departments & Programmes
        fac_ce, _ = Faculty.objects.get_or_create(
            code="FCE",
            defaults={"name": "Computing & Engineering"},
        )
        dept_csc, _ = Department.objects.get_or_create(
            code="CSC",
            defaults={"faculty": fac_ce, "name": "Computer Science"},
        )
        dept_swe, _ = Department.objects.get_or_create(
            code="SWE",
            defaults={"faculty": fac_ce, "name": "Software Engineering"},
        )
        prog_csc, _ = Programme.objects.get_or_create(
            code="BSC-CSC",
            defaults={"department": dept_csc, "name": "B.Sc. Computer Science", "gpa_scale": 5.0},
        )
        prog_swe, _ = Programme.objects.get_or_create(
            code="BSC-SWE",
            defaults={"department": dept_swe, "name": "B.Sc. Software Engineering", "gpa_scale": 5.0},
        )

        # Staff profiles
        StaffProfile.objects.get_or_create(
            staff_id="STF-REG-001",
            defaults={"user": users["registry@university.edu.ng"], "title": "Senior Registry Officer"},
        )
        StaffProfile.objects.get_or_create(
            staff_id="STF-EXM-001",
            defaults={
                "user": users["exams@university.edu.ng"],
                "title": "Departmental Examination Officer",
                "faculty_ref": fac_ce,
                "department_ref": dept_csc,
            },
        )
        StaffProfile.objects.get_or_create(
            staff_id="STF-HOD-001",
            defaults={
                "user": users["hod.csc@university.edu.ng"],
                "title": "Head of Department",
                "faculty_ref": fac_ce,
                "department_ref": dept_csc,
            },
        )

        # Academic sessions & semesters
        ses_2526, _ = AcademicSession.objects.get_or_create(name="2025/2026", defaults={"is_current": True})
        ses_2425, _ = AcademicSession.objects.get_or_create(name="2024/2025", defaults={"is_current": False})
        sem_2526_1, _ = Semester.objects.get_or_create(session=ses_2526, name=Semester.SemesterName.FIRST)
        sem_2526_2, _ = Semester.objects.get_or_create(session=ses_2526, name=Semester.SemesterName.SECOND)
        sem_2425_1, _ = Semester.objects.get_or_create(session=ses_2425, name=Semester.SemesterName.FIRST)
        Semester.objects.get_or_create(session=ses_2425, name=Semester.SemesterName.SECOND)

        # Courses
        courses_spec = [
            ("SWE 401", "Software Design & Architecture", 3, "Computer Science", 400),
            ("SWE 403", "Software Testing & Quality Assurance", 3, "Computer Science", 400),
            ("SWE 405", "Secure Software Engineering", 3, "Computer Science", 400),
            ("CSC 407", "Research Methods in Computing", 2, "Computer Science", 400),
            ("SWE 409", "Final Year Project", 6, "Computer Science", 400),
            ("CSC 301", "Algorithms & Data Structures", 3, "Computer Science", 300),
        ]
        courses = {}
        for code, title, unit, dept, level in courses_spec:
            course, _ = Course.objects.get_or_create(
                course_code=code,
                defaults={
                    "course_title": title,
                    "credit_unit": unit,
                    "department": dept,
                    "level": level,
                },
            )
            courses[code] = course

        # Student profiles
        stu_tunde, _ = StudentProfile.objects.get_or_create(
            matric_number="CSC/2022/0418",
            defaults={
                "user": users["t.balogun@student.university.edu.ng"],
                "faculty": "Computing & Engineering",
                "department": "Computer Science",
                "programme": "B.Sc. Computer Science",
                "programme_ref": prog_csc,
                "current_level": 400,
                "admission_year": 2022,
                "graduation_year": 2026,
                "gpa_scale": 5.0,
            },
        )
        stu_ngozi, _ = StudentProfile.objects.get_or_create(
            matric_number="SWE/2022/0192",
            defaults={
                "user": users["n.eze@student.university.edu.ng"],
                "faculty": "Computing & Engineering",
                "department": "Software Engineering",
                "programme": "B.Sc. Software Engineering",
                "programme_ref": prog_swe,
                "current_level": 400,
                "admission_year": 2022,
                "graduation_year": 2026,
                "gpa_scale": 5.0,
            },
        )

        # Course results
        exam_officer = users["exams@university.edu.ng"]
        now = timezone.now()
        results_spec = [
            (stu_tunde, sem_2526_1, courses["SWE 401"], 78, True),
            (stu_tunde, sem_2526_1, courses["SWE 403"], 68, True),
            (stu_tunde, sem_2526_1, courses["SWE 405"], 82, True),
            (stu_tunde, sem_2526_2, courses["CSC 407"], 65, False),
            (stu_tunde, sem_2526_2, courses["SWE 409"], 86, True),
            (stu_tunde, sem_2425_1, courses["CSC 301"], 74, True),
            (stu_ngozi, sem_2526_1, courses["SWE 401"], 66, True),
            (stu_ngozi, sem_2526_1, courses["SWE 403"], 72, True),
            (stu_ngozi, sem_2526_1, courses["SWE 405"], 64, True),
        ]
        for stu, sem, crs, score, approved in results_spec:
            reg, _ = CourseRegistration.objects.get_or_create(
                student=stu,
                semester=sem,
                course=crs,
                defaults={"status": CourseRegistration.RegistrationStatus.COMPLETED},
            )
            StudentResult.objects.get_or_create(
                student=stu,
                semester=sem,
                course=crs,
                defaults={
                    "registration": reg,
                    "score": score,
                    "approved": approved,
                    "verified_by": exam_officer if approved else None,
                    "verified_at": now if approved else None,
                },
            )

        # Sample Transcript Requests
        hod = users["hod.csc@university.edu.ng"]
        registry = users["registry@university.edu.ng"]

        tunde_metrics = stu_tunde.compute_academic_metrics()
        ngozi_metrics = stu_ngozi.compute_academic_metrics()

        # 1. Issued transcript with generated PDF & SHA-256 fingerprint
        trx_issued, created = TranscriptRequest.objects.get_or_create(
            reference_code="TRX-2026-0001",
            defaults={
                "student": stu_tunde,
                "recipient_name": "Graduate Admissions Office",
                "recipient_organization": "University of Manchester",
                "recipient_email": "admissions@manchester.ac.uk",
                "purpose": "Postgraduate Admission",
                "delivery_mode": DeliveryMode.DIGITAL,
                "status": TranscriptStatus.ISSUED,
                "version": 1,
                "verification_id": uuid.UUID("8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11"),
                "cgpa_snapshot": tunde_metrics["cgpa"],
                "gpa_scale_snapshot": stu_tunde.gpa_scale,
                "award_class_snapshot": tunde_metrics["standing"],
                "approved_by": hod,
                "approved_at": now,
                "issued_by": registry,
                "issued_at": now,
            },
        )
        if created or not trx_issued.pdf_file:
            artefact = generate_and_sign_transcript(trx_issued)
            trx_issued.sha256_hash = artefact.sha256_hash
            trx_issued.certificate_serial = artefact.certificate_serial
            trx_issued.certificate_subject = artefact.certificate_subject
            trx_issued.certificate_issuer = artefact.certificate_issuer
            trx_issued.pdf_file.save(
                f"{trx_issued.reference_code}-v1-signed.pdf",
                ContentFile(artefact.pdf_bytes),
                save=False,
            )
            trx_issued.save()

        # 2. Pending HOD approval (Computer Science)
        TranscriptRequest.objects.get_or_create(
            reference_code="TRX-2026-0002",
            defaults={
                "student": stu_tunde,
                "recipient_name": "Graduate Fellowship Office",
                "recipient_organization": "ETH Zurich",
                "recipient_email": "admissions@ethz.ch",
                "purpose": "Postgraduate Admission",
                "delivery_mode": DeliveryMode.DIGITAL,
                "status": TranscriptStatus.ACADEMIC_VERIFICATION,
                "version": 1,
                "cgpa_snapshot": tunde_metrics["cgpa"],
                "gpa_scale_snapshot": stu_tunde.gpa_scale,
                "award_class_snapshot": tunde_metrics["standing"],
            },
        )

        # 3. Approved, ready for Registry PDF generation / signing
        TranscriptRequest.objects.get_or_create(
            reference_code="TRX-2026-0003",
            defaults={
                "student": stu_tunde,
                "recipient_name": "Scholarship Committee",
                "recipient_organization": "Commonwealth Scholarship Commission",
                "recipient_email": "awards@cscuk.org.uk",
                "purpose": "Scholarship Application",
                "delivery_mode": DeliveryMode.DIGITAL,
                "status": TranscriptStatus.APPROVED,
                "version": 1,
                "cgpa_snapshot": tunde_metrics["cgpa"],
                "gpa_scale_snapshot": stu_tunde.gpa_scale,
                "award_class_snapshot": tunde_metrics["standing"],
                "approved_by": hod,
                "approved_at": now,
            },
        )

        # 4. Revoked transcript (for revocation verification & replacement demos)
        trx_revoked, rev_created = TranscriptRequest.objects.get_or_create(
            reference_code="TRX-2026-0004",
            defaults={
                "student": stu_ngozi,
                "recipient_name": "WES Credential Evaluation",
                "recipient_organization": "World Education Services",
                "recipient_email": "records@wes.org",
                "purpose": "Credential Evaluation",
                "delivery_mode": DeliveryMode.DIGITAL,
                "status": TranscriptStatus.REVOKED,
                "version": 1,
                "verification_id": uuid.UUID("3c91f44b-7e12-4082-a319-99d41e2b8c02"),
                "cgpa_snapshot": ngozi_metrics["cgpa"],
                "gpa_scale_snapshot": stu_ngozi.gpa_scale,
                "award_class_snapshot": ngozi_metrics["standing"],
                "issued_by": registry,
                "issued_at": now,
                "revoked_by": registry,
                "revoked_at": now,
                "revocation_reason": "Superseded by corrected course unit entry in SWE 403.",
            },
        )
        if rev_created or not trx_revoked.pdf_file:
            artefact = generate_and_sign_transcript(trx_revoked)
            trx_revoked.sha256_hash = artefact.sha256_hash
            trx_revoked.certificate_serial = artefact.certificate_serial
            trx_revoked.certificate_subject = artefact.certificate_subject
            trx_revoked.certificate_issuer = artefact.certificate_issuer
            trx_revoked.pdf_file.save(
                f"{trx_revoked.reference_code}-v1-signed.pdf",
                ContentFile(artefact.pdf_bytes),
                save=False,
            )
            trx_revoked.save()

        # Public-key / certificate registry (never stores private keys)
        CryptographicKey.objects.get_or_create(
            key_id="UNI-RSA3072-2026-01",
            defaults={
                "certificate_serial": "UNI-CA-2026-0094",
                "subject": "CN=University Transcript Authority",
                "issuer": "CN=University Institutional Root CA",
                "algorithm": "RSA-3072 / SHA-256",
                "status": CryptographicKey.KeyStatus.ACTIVE,
            },
        )

        # Seed initial audit events only if the audit table is empty
        if AuditEvent.objects.count() == 0:
            log_audit_event(
                event_type=AuditEventType.TRANSCRIPT_APPROVED,
                actor=hod,
                target_ref="TRX-2026-0003",
                outcome=AuditOutcome.SUCCESS,
                details="Departmental approval granted for official transcript issuance.",
            )
            log_audit_event(
                event_type=AuditEventType.TRANSCRIPT_ISSUED,
                actor=registry,
                target_ref="TRX-2026-0001",
                outcome=AuditOutcome.SUCCESS,
                details="Transcript v1 officially issued with cryptographic fingerprint.",
            )
            log_audit_event(
                event_type=AuditEventType.TRANSCRIPT_REVOKED,
                actor=registry,
                target_ref="TRX-2026-0004",
                outcome=AuditOutcome.WARNING,
                details="Revoked official transcript v1: Superseded by corrected course unit entry in SWE 403.",
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded VeriTranscript demo data successfully. Default password for demo accounts: {default_pw}"
            )
        )
