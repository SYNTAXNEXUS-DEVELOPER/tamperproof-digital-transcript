"""Add personal and optional school login emails.

Existing accounts keep signing in with their current address: it is copied
into ``personal_email`` and remains in the primary ``email`` field. The new
school address starts empty and can be added later by an administrator.
"""

from django.db import migrations, models
from django.db.models import F, Q
from django.db.models.functions import Lower


def backfill_personal_email(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    # The application has always lowercased ``email`` on save. Lowercasing
    # here as well keeps the new case-insensitive constraints valid for any
    # rows written outside the application.
    for user in User.objects.all().iterator():
        normalized = (user.email or "").strip().lower()
        User.objects.filter(pk=user.pk).update(
            email=normalized,
            personal_email=normalized,
        )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0005_reset_unconfirmed_mfa_enrolment"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="personal_email",
            field=models.EmailField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="user",
            name="school_email",
            field=models.EmailField(blank=True, db_index=True, null=True, unique=True),
        ),
        migrations.RunPython(
            backfill_personal_email,
            reverse_code=migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="user",
            name="personal_email",
            field=models.EmailField(db_index=True, unique=True),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                Lower("email"), name="user_email_lower_unique"
            ),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                Lower("personal_email"), name="user_personal_email_lower_unique"
            ),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                Lower("school_email"), name="user_school_email_lower_unique"
            ),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.CheckConstraint(
                condition=Q(school_email__isnull=True)
                | ~Q(school_email__iexact=F("personal_email")),
                name="user_school_email_differs_from_personal",
            ),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.CheckConstraint(
                condition=Q(school_email__isnull=True)
                | ~Q(school_email__iexact=F("email")),
                name="user_school_email_differs_from_primary",
            ),
        ),
    ]
