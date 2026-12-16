import React, { useEffect, useState } from 'react';
import { FileCheck2, FileSearch, ShieldAlert, UserCheck } from 'lucide-react';
import { adminAuditService, transcriptService } from '../../api/services';
import { Alert, Card, DataTable, StatCard, StatusPill, Tabs } from '../../components/ui';
import type { Column, TabItem } from '../../components/ui';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { NavItem } from '../../layouts/DashboardLayout';
import type { AuditEvent, TranscriptRequest } from '../../types';
import {
  formatDate,
  formatTimestamp,
  formatTranscriptStatus,
  getTranscriptStatusTone,
} from '../../utils/format';

const NAV_ITEMS: NavItem[] = [
  { id: 'logs', label: 'Audit Logs', icon: <FileSearch size={17} /> },
  { id: 'issuance', label: 'Issuance & Revocations', icon: <FileCheck2 size={17} /> },
];

const AUDIT_TABS: TabItem[] = [
  { id: 'ALL', label: 'All Events' },
  { id: 'TRANSCRIPT_ISSUED', label: 'Issuance' },
  { id: 'VERIFICATION_PDF_UPLOAD', label: 'PDF Verifications' },
  { id: 'TRANSCRIPT_REVOKED', label: 'Revocations' },
  { id: 'TRANSCRIPT_APPROVED', label: 'Approvals' },
];

export const AuditorDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('logs');
  const [eventFilter, setEventFilter] = useState('ALL');
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      adminAuditService.listAuditEvents(eventFilter),
      transcriptService.listRequests(),
    ])
      .then(([ev, trx]) => {
        setEvents(ev);
        setTranscripts(trx);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load audit records.'))
      .finally(() => setLoading(false));
  }, [eventFilter]);

  const auditColumns: Column<AuditEvent>[] = [
    { key: 'seq', header: 'Seq', render: (a) => <span className="mono-sm">#{a.sequence}</span> },
    { key: 'type', header: 'Event Type', render: (a) => <span className="mono-sm">{a.event_type}</span> },
    {
      key: 'actor',
      header: 'Actor',
      render: (a) => (
        <div>
          <div style={{ fontWeight: 600 }}>{a.actor_name}</div>
          <div className="body-sm">{a.actor_role}</div>
        </div>
      ),
    },
    { key: 'target', header: 'Target', render: (a) => <span className="mono-sm">{a.target_ref}</span> },
    { key: 'details', header: 'Details', render: (a) => a.details },
    { key: 'hash', header: 'Chain Hash', render: (a) => <span className="mono-sm">{a.chain_hash}</span> },
    { key: 'time', header: 'Timestamp', render: (a) => formatTimestamp(a.timestamp) },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (a) => (
        <StatusPill tone={a.outcome === 'SUCCESS' ? 'success' : a.outcome === 'WARNING' ? 'warning' : 'error'}>
          {a.outcome}
        </StatusPill>
      ),
    },
  ];

  const transcriptColumns: Column<TranscriptRequest>[] = [
    { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.reference_code}</span> },
    { key: 'student', header: 'Student', render: (r) => `${r.student_name} (${r.matric_number})` },
    { key: 'ver', header: 'Version', render: (r) => <span className="tabular-nums">v{r.version}</span> },
    { key: 'issued', header: 'Issued Date', render: (r) => formatDate(r.issued_at) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusPill tone={getTranscriptStatusTone(r.status)}>
          {formatTranscriptStatus(r.status)}
        </StatusPill>
      ),
    },
    { key: 'reason', header: 'Revocation / Notes', render: (r) => r.revocation_reason || '—' },
  ];

  return (
    <DashboardLayout
      title="Audit & Compliance"
      subtitle="Read-only tamper-evident audit trail, issuance history, and revocation records"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid-12">
          <div className="col-span-4">
            <StatCard label="Audit Events Recorded" value={events.length} icon={<UserCheck size={18} />} />
          </div>
          <div className="col-span-4">
            <StatCard
              label="Issued Transcripts"
              value={transcripts.filter((t) => t.status === 'ISSUED').length}
              icon={<FileCheck2 size={18} />}
            />
          </div>
          <div className="col-span-4">
            <StatCard
              label="Revocation Records"
              value={transcripts.filter((t) => t.status === 'REVOKED').length}
              icon={<ShieldAlert size={18} />}
            />
          </div>
        </div>

        {activeNav === 'logs' && (
          <Card title="Tamper-Evident Audit Trail">
            <div className="stack-md">
              <Tabs items={AUDIT_TABS} activeId={eventFilter} onChange={setEventFilter} />
              <DataTable
                columns={auditColumns}
                data={events}
                keyExtractor={(a) => a.id}
                loading={loading}
              />
            </div>
          </Card>
        )}

        {activeNav === 'issuance' && (
          <Card title="Transcript Issuance & Revocation History">
            <DataTable
              columns={transcriptColumns}
              data={transcripts}
              keyExtractor={(t) => t.id}
              loading={loading}
            />
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};
