"""Reset MFA enrolment that was never actually confirmed.

Migration 0004 backfilled mfa_enrolled_at for every existing user with
mfa_enabled=True, assuming they already had a working authenticator. That
assumption was wrong for pre-fix accounts: staff and admin sign-in relied on
a shared development bypass code, which has now been removed, and those
users never enrolled an authenticator. Treating them as enrolled locks them
out, because login demands a TOTP code and the setup endpoint refuses to
run for an already enrolled user, so no setup menu ever appears.

Clearing mfa_enrolled_at and the recovery codes sends those users through
the normal gated enrolment flow on their next password login: they receive
restricted tokens, the MFA setup modal appears, they scan the QR code and
confirm a real authenticator. mfa_enabled stays on, so MFA is still
required. Users who genuinely enrolled before this migration simply enrol
once more.
"""

from django.db import migrations


def reset_unconfirmed_mfa_enrolment(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(mfa_enabled=True).update(
        mfa_enrolled_at=None,
        mfa_recovery_codes=[],
    )


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0004_simplify_roles_mfa_enrolment"),
    ]

    operations = [
        migrations.RunPython(
            reset_unconfirmed_mfa_enrolment,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
