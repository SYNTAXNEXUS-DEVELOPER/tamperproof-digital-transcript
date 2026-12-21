"""Academic domain models: Sessions, Semesters, Courses, StudentProfiles, and Results."""

from decimal import Decimal, ROUND_HALF_UP
import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


def calculate_grade_and_point(score: int) -> tuple[str, float]:
    """Compute Nigerian 5.0-scale letter grade and grade point from numeric score (0-100)."""
    if score >= 70:
        return "A", 5.0
    if score >= 60:
        return "B", 4.0
    if score >= 50:
        return "C", 3.0
    if score >= 45:
        return "D", 2.0
    if score >= 40:
        return "E", 1.0
    return "F", 0.0


def classify_standing(cgpa: float, scale: float = 5.0) -> str:
    """Determine degree classification / academic standing from CGPA."""
    if scale <= 0:
        return "Good Standing"
    normalized = (cgpa / scale) * 5.0
    if normalized >= 4.50:
        return "First Class Honours"
    if normalized >= 3.50:
        return "Second Class Upper"
    if normalized >= 2.40:
        return "Second Class Lower"
    if normalized >= 1.50:
        return "Third Class Honours"
    if normalized >= 1.00:
        return "Pass"
    return "Academic Probation"


def _round_gpa(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


class Faculty(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=24, unique=True)
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True)

    class Meta:
        verbose_name_plural = "Faculties"
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Department(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.PROTECT,
        related_name="departments",
    )
    code = models.CharField(max_length=24, unique=True)
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True)
    is_approved = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Programme(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="programmes",
    )
    code = models.CharField(max_length=24, unique=True)
    name = models.CharField(max_length=200, unique=True)
    gpa_scale = models.FloatField(default=5.0)
    duration_years = models.PositiveSmallIntegerField(default=4)
    min_graduation_credits = models.PositiveSmallIntegerField(default=134)
    is_active = models.BooleanField(default=True)
    is_approved = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class StaffProfile(models.Model):
    """Institutional staff record linked 1-to-1 with a staff User account."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="staff_profile",
    )
    staff_id = models.CharField(max_length=64, unique=True, db_index=True)
    title = models.CharField(max_length=120, blank=True, default="")
    faculty_ref = models.ForeignKey(
        Faculty,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_members",
    )
    department_ref = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_members",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["staff_id"]

    def __str__(self) -> str:
        return f"{self.staff_id} ({self.user.full_name})"


class AcademicSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=32, unique=True)  # e.g. "2025/2026"
    is_current = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_current", "-name"]

    def __str__(self) -> str:
        return self.name


class Semester(models.Model):
    class SemesterName(models.TextChoices):
        FIRST = "First", "First"
        SECOND = "Second", "Second"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        related_name="semesters",
    )
    name = models.CharField(max_length=16, choices=SemesterName.choices)

    class Meta:
        unique_together = ("session", "name")
        ordering = ["session__name", "name"]

    def __str__(self) -> str:
        return f"{self.session.name} — {self.name}"


class Course(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course_code = models.CharField(max_length=24, unique=True, db_index=True)
    course_title = models.CharField(max_length=255)
    credit_unit = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    department = models.CharField(max_length=150, db_index=True)
    department_ref = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="courses",
    )
    level = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(100), MaxValueValidator(900)],
    )

    class Meta:
        ordering = ["level", "course_code"]

    def __str__(self) -> str:
        return f"{self.course_code} — {self.course_title}"


class StudentProfile(models.Model):
    """Academic profile linked 1-to-1 with a Student User account."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="student_profile",
    )
    matric_number = models.CharField(max_length=64, unique=True, db_index=True)
    matric_normalized = models.CharField(max_length=64, unique=True, db_index=True, null=True, blank=True)
    faculty = models.CharField(max_length=150)
    department = models.CharField(max_length=150, db_index=True)
    programme = models.CharField(max_length=200)
    programme_ref = models.ForeignKey(
        Programme,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students",
    )
    current_level = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(100), MaxValueValidator(900)],
    )
    admission_year = models.PositiveSmallIntegerField()
    graduation_year = models.PositiveSmallIntegerField(null=True, blank=True)
    gpa_scale = models.FloatField(default=5.0)
    privacy_consent_public_award = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["matric_number"]

    def __str__(self) -> str:
        return f"{self.matric_number} ({self.user.full_name})"

    def save(self, *args, **kwargs):
        self.matric_number = (self.matric_number or "").strip()
        self.matric_normalized = "".join(self.matric_number.upper().split())
        super().save(*args, **kwargs)

    def compute_academic_metrics(self) -> dict:
        """Compute current-session GPA, cumulative CGPA, total credits, and standing from approved results."""
        approved_results = list(
            self.results.filter(approved=True).select_related("course", "semester__session")
        )
        if not approved_results:
            return {
                "gpa": 0.0,
                "cgpa": 0.0,
                "total_credits": 0,
                "standing": "Pending Academic Records",
            }

        total_units = sum(r.course.credit_unit for r in approved_results)
        total_points = sum(r.course.credit_unit * r.grade_point for r in approved_results)
        cgpa = _round_gpa(total_points / total_units) if total_units else 0.0

        # Current session GPA (or latest session with approved results)
        current_session_results = [
            r for r in approved_results if r.semester.session.is_current
        ]
        if not current_session_results:
            latest_session_name = max(r.semester.session.name for r in approved_results)
            current_session_results = [
                r for r in approved_results if r.semester.session.name == latest_session_name
            ]

        sess_units = sum(r.course.credit_unit for r in current_session_results)
        sess_points = sum(
            r.course.credit_unit * r.grade_point for r in current_session_results
        )
        gpa = _round_gpa(sess_points / sess_units) if sess_units else cgpa

        earned_credits = sum(
            r.course.credit_unit for r in approved_results if r.grade != "F"
        )

        return {
            "gpa": gpa,
            "cgpa": cgpa,
            "total_credits": earned_credits,
            "standing": classify_standing(cgpa, self.gpa_scale),
        }


class CourseRegistration(models.Model):
    """Links a StudentProfile to a Course in a specific AcademicSession/Semester."""

    class RegistrationStatus(models.TextChoices):
        REGISTERED = "REGISTERED", "Registered"
        DROPPED = "DROPPED", "Dropped"
        COMPLETED = "COMPLETED", "Completed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name="registrations",
    )
    semester = models.ForeignKey(
        Semester,
        on_delete=models.PROTECT,
        related_name="registrations",
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.PROTECT,
        related_name="registrations",
    )
    status = models.CharField(
        max_length=16,
        choices=RegistrationStatus.choices,
        default=RegistrationStatus.REGISTERED,
    )
    is_carryover = models.BooleanField(default=False)
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("student", "semester", "course")
        ordering = ["-semester__session__name", "course__course_code"]

    def __str__(self) -> str:
        return f"{self.student.matric_number} | {self.course.course_code} ({self.semester})"


class StudentResult(models.Model):
    """Individual course grade record subject to Examination Officer verification."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    registration = models.OneToOneField(
        CourseRegistration,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="result",
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name="results",
    )
    semester = models.ForeignKey(
        Semester,
        on_delete=models.PROTECT,
        related_name="results",
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.PROTECT,
        related_name="results",
    )
    score = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    grade = models.CharField(max_length=2, blank=True)
    grade_point = models.FloatField(default=0.0)
    approved = models.BooleanField(default=False, db_index=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_results",
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("student", "semester", "course")
        ordering = ["-semester__session__name", "semester__name", "course__course_code"]

    def __str__(self) -> str:
        return f"{self.student.matric_number} | {self.course.course_code}: {self.score} ({self.grade})"

    def save(self, *args, **kwargs):
        grade, gp = calculate_grade_and_point(self.score)
        self.grade = grade
        self.grade_point = gp
        super().save(*args, **kwargs)
