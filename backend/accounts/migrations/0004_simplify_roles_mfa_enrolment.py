"""Simplify roles and track confirmed MFA enrolment.

REGISTRAR accounts become REGISTRY_OFFICER and GRADUATE accounts become
STUDENT, which are the portals those roles already shared, so nobody loses
access. Existing users with MFA switched on are treated as already enrolled
so a working super admin authenticator keeps working after deploy.
"""

from django.db import migrations, models
from django.utils import timezone

ROLE_MIGRATION_MAP = {
    "REGISTRAR": "REGISTRY_OFFICER",
    "GRADUATE": "STUDENT",
}


def convert_roles_and_backfill_mfa(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    for old_role, new_role in ROLE_MIGRATION_MAP.items():
        User.objects.filter(role=old_role).update(role=new_role)
    User.objects.filter(mfa_enabled=True, mfa_enrolled_at__isnull=True).update(
        mfa_enrolled_at=timezone.now()
    )


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0003_user_suspended_at_user_suspended_by_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="mfa_enrolled_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="mfasession",
            name="failed_attempts",
            field=models.PositiveSmallIntegerField(default=0),
        ),
        migrations.RunPython(
            convert_roles_and_backfill_mfa,
            reverse_code=migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="user",
            name="role",
            field=models.CharField(
                choices=[
                    ("SUPER_ADMIN", "Super Administrator"),
                    ("REGISTRY_OFFICER", "Registry Officer"),
                    ("EXAM_OFFICER", "Examination Officer"),
                    ("HOD", "Head of Department"),
                    ("APPROVER", "Authorized Approver"),
                    ("STUDENT", "Student"),
                    ("AUDITOR", "Auditor"),
                ],
                db_index=True,
                default="STUDENT",
                max_length=32,
            ),
        ),
    ]
