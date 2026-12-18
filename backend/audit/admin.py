from django.contrib import admin

from audit.models import AuditEvent


@admin.register(AuditEvent)
class AuditEventAdmin(admin.ModelAdmin):
    list_display = ("sequence", "event_type", "actor_name", "actor_role", "target_ref", "outcome", "timestamp")
    list_filter = ("event_type", "outcome", "actor_role")
    search_fields = ("actor_name", "target_ref", "details", "chain_hash")
    readonly_fields = [f.name for f in AuditEvent._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
