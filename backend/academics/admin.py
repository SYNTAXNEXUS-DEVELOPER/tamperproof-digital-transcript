from django.contrib import admin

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


@admin.register(Faculty)
class FacultyAdmin(admin.ModelAdmin):
    list_display = ("code", "name")


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "faculty")
    list_filter = ("faculty",)


@admin.register(Programme)
class ProgrammeAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "department", "gpa_scale", "duration_years")
    list_filter = ("department",)


@admin.register(StaffProfile)
class StaffProfileAdmin(admin.ModelAdmin):
    list_display = ("staff_id", "user", "title", "department_ref")
    search_fields = ("staff_id", "user__full_name", "user__email")


@admin.register(CourseRegistration)
class CourseRegistrationAdmin(admin.ModelAdmin):
    list_display = ("student", "course", "semester", "status", "registered_at")
    list_filter = ("status", "semester__session")


@admin.register(AcademicSession)
class AcademicSessionAdmin(admin.ModelAdmin):
    list_display = ("name", "is_current", "created_at")


@admin.register(Semester)
class SemesterAdmin(admin.ModelAdmin):
    list_display = ("session", "name")


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("course_code", "course_title", "credit_unit", "department", "level")
    list_filter = ("department", "level")
    search_fields = ("course_code", "course_title")


@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ("matric_number", "user", "faculty", "department", "programme", "admission_year")
    search_fields = ("matric_number", "user__full_name", "user__email")
    list_filter = ("faculty", "department")


@admin.register(StudentResult)
class StudentResultAdmin(admin.ModelAdmin):
    list_display = ("student", "course", "semester", "score", "grade", "approved", "verified_by")
    list_filter = ("approved", "semester__session", "grade")
    search_fields = ("student__matric_number", "course__course_code")
