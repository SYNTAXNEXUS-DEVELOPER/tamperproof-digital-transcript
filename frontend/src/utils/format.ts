import type { TranscriptStatus, UserRole, VerificationOutcome } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats an ISO date string as "DD MMM YYYY" (e.g., "16 Dec 2026").
 */
export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Formats an ISO timestamp as "DD MMM YYYY, HH:mm UTC".
 */
export function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const mins = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${mins} UTC`;
}

/**
 * Formats GPA/CGPA to exactly 2 decimal places (e.g., "3.84 / 4.00").
 */
export function formatGpa(value?: number | null, scale = 5.0): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—';
  return `${value.toFixed(2)} / ${scale.toFixed(2)}`;
}

export function formatRoleLabel(role: UserRole): string {
  const map: Record<UserRole, string> = {
    SUPER_ADMIN: 'Super Administrator',
    REGISTRAR: 'Registrar',
    REGISTRY_OFFICER: 'Registry Officer',
    EXAM_OFFICER: 'Examination Officer',
    HOD: 'HOD / Approver',
    APPROVER: 'Authorized Approver',
    STUDENT: 'Student',
    GRADUATE: 'Graduate',
    AUDITOR: 'Auditor',
  };
  return map[role] ?? role;
}

export function getRoleHomePath(role: UserRole): string {
  const map: Record<UserRole, string> = {
    SUPER_ADMIN: '/admin',
    REGISTRAR: '/registry',
    REGISTRY_OFFICER: '/registry',
    EXAM_OFFICER: '/exam',
    HOD: '/hod',
    APPROVER: '/hod',
    STUDENT: '/student',
    GRADUATE: '/student',
    AUDITOR: '/auditor',
  };
  return map[role] ?? '/login';
}

export function formatTranscriptStatus(status: TranscriptStatus): string {
  const map: Record<TranscriptStatus, string> = {
    SUBMITTED: 'Submitted',
    PENDING_REVIEW: 'Pending Review',
    UNDER_REVIEW: 'Under Review',
    ACADEMIC_VERIFICATION: 'Academic Verification',
    APPROVED: 'Approved',
    PROCESSING: 'Processing',
    GENERATED: 'Generated',
    DIGITALLY_SIGNED: 'Digitally Signed',
    ISSUED: 'Issued',
    REJECTED: 'Rejected',
    CANCELLED: 'Cancelled',
    REVOKED: 'Revoked',
  };
  return map[status] ?? status;
}

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'teal';

export function getTranscriptStatusTone(status: TranscriptStatus): StatusTone {
  switch (status) {
    case 'ISSUED':
      return 'success';
    case 'DIGITALLY_SIGNED':
    case 'APPROVED':
      return 'teal';
    case 'GENERATED':
    case 'ACADEMIC_VERIFICATION':
    case 'UNDER_REVIEW':
    case 'SUBMITTED':
      return 'info';
    case 'REJECTED':
      return 'warning';
    case 'REVOKED':
      return 'error';
    default:
      return 'neutral';
  }
}

export function getVerificationTone(outcome: VerificationOutcome): StatusTone {
  switch (outcome) {
    case 'VALID':
      return 'success';
    case 'INVALID':
    case 'REVOKED':
      return 'error';
    case 'PENDING':
      return 'warning';
    case 'NOT_FOUND':
    default:
      return 'neutral';
  }
}
