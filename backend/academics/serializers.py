"""Serializers aligned with Team 1's StudentProfile, AcademicSession, Course, and StudentResult types."""

from rest_framework import serializers

from academics.models import (
    AcademicSession,
    Course,
    Department,
    Faculty,
    Programme,
    Semester,
    StudentProfile,
    StudentResult,
)


class FacultySerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Faculty
        fields = ["id", "code", "name", "is_active"]


class DepartmentSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    faculty_id = serializers.CharField(source="faculty.id", read_only=True)
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)

    class Meta:
        model = Department
        fields = ["id", "code", "name", "faculty_id", "faculty_name", "is_active", "is_approved"]


class ProgrammeSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    faculty_id = serializers.CharField(source="department.faculty.id", read_only=True)
    faculty = serializers.CharField(source="department.faculty.name", read_only=True)
    department_id = serializers.CharField(source="department.id", read_only=True)
    department = serializers.CharField(source="department.name", read_only=True)
    programme = serializers.CharField(source="name", read_only=True)
    degree_code = serializers.CharField(source="code", read_only=True)

    class Meta:
        model = Programme
        fields = [
            "id",
            "faculty_id",
            "faculty",
            "department_id",
            "department",
            "programme",
            "degree_code",
            "gpa_scale",
            "duration_years",
            "min_graduation_credits",
            "is_active",
            "is_approved",
        ]


class SemesterSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Semester
        fields = ["id", "name"]


class AcademicSessionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    semesters = SemesterSerializer(many=True, read_only=True)

    class Meta:
        model = AcademicSession
        fields = ["id", "name", "is_current", "semesters"]


class CourseSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Course
        fields = ["id", "course_code", "course_title", "credit_unit", "department", "level"]


class StudentProfileSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    gpa = serializers.SerializerMethodField()
    cgpa = serializers.SerializerMethodField()
    total_credits = serializers.SerializerMethodField()
    standing = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = [
            "id",
            "matric_number",
            "full_name",
            "email",
            "faculty",
            "department",
            "programme",
            "current_level",
            "admission_year",
            "graduation_year",
            "gpa",
            "cgpa",
            "gpa_scale",
            "total_credits",
            "standing",
            "privacy_consent_public_award",
        ]

    def _metrics(self, obj: StudentProfile) -> dict:
        cache = getattr(obj, "_computed_metrics", None)
        if cache is None:
            cache = obj.compute_academic_metrics()
            obj._computed_metrics = cache
        return cache

    def get_gpa(self, obj: StudentProfile) -> float:
        return self._metrics(obj)["gpa"]

    def get_cgpa(self, obj: StudentProfile) -> float:
        return self._metrics(obj)["cgpa"]

    def get_total_credits(self, obj: StudentProfile) -> int:
        return self._metrics(obj)["total_credits"]

    def get_standing(self, obj: StudentProfile) -> str:
        return self._metrics(obj)["standing"]


class StudentResultSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    student_id = serializers.CharField(source="student.id", read_only=True)
    matric_number = serializers.CharField(source="student.matric_number", read_only=True)
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    session_name = serializers.CharField(source="semester.session.name", read_only=True)
    semester = serializers.CharField(source="semester.name", read_only=True)
    course_code = serializers.CharField(source="course.course_code", read_only=True)
    course_title = serializers.CharField(source="course.course_title", read_only=True)
    credit_unit = serializers.IntegerField(source="course.credit_unit", read_only=True)
    verified_by = serializers.SerializerMethodField()

    is_carryover = serializers.SerializerMethodField()

    class Meta:
        model = StudentResult
        fields = [
            "id",
            "student_id",
            "matric_number",
            "student_name",
            "session_name",
            "semester",
            "course_code",
            "course_title",
            "credit_unit",
            "score",
            "grade",
            "grade_point",
            "approved",
            "is_carryover",
            "verified_by",
            "verified_at",
        ]

    def get_verified_by(self, obj: StudentResult):
        return obj.verified_by.full_name if obj.verified_by else None

    def get_is_carryover(self, obj: StudentResult) -> bool:
        return bool(getattr(obj.registration, "is_carryover", False))
