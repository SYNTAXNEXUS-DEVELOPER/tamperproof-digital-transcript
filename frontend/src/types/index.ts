export type UserRole =
  | 'SUPER_ADMIN'
  | 'REGISTRY_OFFICER'
  | 'EXAM_OFFICER'
  | 'HOD'
  | 'STUDENT'
  | 'AUDITOR';

export type TranscriptStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACADEMIC_VERIFICATION'
  | 'APPROVED'
  | 'GENERATED'
  | 'DIGITALLY_SIGNED'
  | 'ISSUED'
  | 'REJECTED'
  | 'REVOKED';

export type VerificationOutcome =
  | 'VALID'
  | 'INVALID'
  | 'REVOKED'
  | 'NOT_FOUND'
  | 'PENDING';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department?: string;
  faculty?: string;
  staff_id?: string;
  mfa_enabled: boolean;
  is_active: boolean;
  last_login?: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface LoginResponse {
  mfa_required: boolean;
  mfa_session_token?: string;
  tokens?: AuthTokens;
  user?: User;
}

export interface StudentProfile {
  id: string;
  matric_number: string;
  full_name: string;
  email: string;
  faculty: string;
  department: string;
  programme: string;
  admission_year: number;
  graduation_year?: number | null;
  gpa: number;
  cgpa: number;
  gpa_scale: number;
  total_credits: number;
  standing: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  is_current: boolean;
  semesters: { id: string; name: 'First' | 'Second' }[];
}

export interface Course {
  id: string;
  course_code: string;
  course_title: string;
  credit_unit: number;
  department: string;
  level: number;
}

export interface StudentResult {
  id: string;
  student_id: string;
  matric_number: string;
  student_name: string;
  session_name: string;
  semester: string;
  course_code: string;
  course_title: string;
  credit_unit: number;
  score: number;
  grade: string;
  grade_point: number;
  approved: boolean;
  verified_by?: string;
  verified_at?: string;
}

export interface TranscriptRequest {
  id: string;
  reference_code: string;
  student_id: string;
  matric_number: string;
  student_name: string;
  programme: string;
  department: string;
  recipient_name: string;
  recipient_organization: string;
  recipient_email: string;
  purpose: string;
  delivery_mode: 'DIGITAL' | 'OFFICIAL_PORTAL';
  status: TranscriptStatus;
  version: number;
  verification_id?: string;
  sha256_hash?: string;
  certificate_serial?: string;
  rejection_reason?: string;
  revocation_reason?: string;
  recipient_reference?: string;
  approval_note?: string;
  submitted_at: string;
  updated_at: string;
  issued_at?: string;
  revoked_at?: string;
  cgpa?: number;
  gpa_scale?: number;
}

export interface VerificationResult {
  status: VerificationOutcome;
  verification_id?: string;
  transcript_ref?: string;
  reported_filename?: string;
  institution?: string;
  student_name?: string;
  matric_number?: string;
  programme?: string;
  faculty?: string;
  department?: string;
  award_class?: string;
  graduation_date?: string;
  issued_at?: string;
  revoked_at?: string;
  revocation_reason?: string;
  signature_valid?: boolean;
  document_hash_match?: boolean;
  certificate_subject?: string;
  certificate_issuer?: string;
  message: string;
}

export interface AuditEvent {
  id: string;
  sequence: number;
  event_type:
    | 'LOGIN'
    | 'MFA_VERIFIED'
    | 'REQUEST_SUBMITTED'
    | 'RESULT_VERIFIED'
    | 'TRANSCRIPT_APPROVED'
    | 'TRANSCRIPT_REJECTED'
    | 'PDF_GENERATED'
    | 'PDF_SIGNED'
    | 'TRANSCRIPT_ISSUED'
    | 'TRANSCRIPT_REVOKED'
    | 'TRANSCRIPT_REPLACED'
    | 'VERIFICATION_LOOKUP'
    | 'VERIFICATION_PDF_UPLOAD'
    | 'USER_ROLE_UPDATED';
  actor_name: string;
  actor_role: string;
  target_ref: string;
  outcome: 'SUCCESS' | 'FAILURE' | 'WARNING';
  ip_address?: string;
  chain_hash: string;
  timestamp: string;
  details: string;
}

export interface SystemOverview {
  total_students: number;
  pending_requests: number;
  approved_transcripts: number;
  issued_transcripts: number;
  revoked_transcripts: number;
  verifications_24h: number;
  security_alerts_open: number;
  signing_key_status: 'ACTIVE' | 'ROTATION_DUE' | 'UNAVAILABLE';
  total_users?: number;
  service_health?: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  uptime_pct?: number;
  key_storage_status?: 'ONLINE' | 'OFFLINE';
  key_storage_label?: string;
}

/** PROPOSED CONTRACT (needs Team 2/3 agreement): secure recipient share of an issued transcript. */
export interface TranscriptShare {
  id: string;
  transcript_id: string;
  transcript_ref: string;
  recipient_name: string;
  recipient_email?: string;
  kind: 'DIRECT' | 'PUBLIC';
  status: 'ACTIVE' | 'ACCESSED' | 'REVOKED' | 'EXPIRED';
  view_count: number;
  expires_at?: string | null;
  created_at: string;
}

/** PROPOSED CONTRACT: verification access event visible to the student who owns the transcript. */
export interface VerificationAccessEvent {
  id: string;
  timestamp: string;
  accessor: string;
  method: 'SHARED_LINK' | 'SECURE_DISPATCH' | 'QR_SCAN' | 'PDF_UPLOAD' | 'ISSUANCE';
  transcript_ref: string;
  outcome: VerificationOutcome | 'ISSUED';
}

/** PROPOSED CONTRACT (Team 3): read-only status of the signing service. Never contains key material. */
export interface SigningServiceStatus {
  service_status: 'OPERATIONAL' | 'DEGRADED' | 'OFFLINE';
  key_status: 'ACTIVE' | 'ROTATION_DUE' | 'UNAVAILABLE';
  certificate_subject: string;
  certificate_issuer: string;
  algorithm: string;
  valid_until: string;
  key_storage: string;
  timestamp_authority: string;
  tsa_connected: boolean;
  signature_standard: string;
  queue_pending: number;
  issued_this_semester: number;
  next_key_rotation?: string;
}

/** PROPOSED CONTRACT (Team 3): result of recomputing the hash-linked audit chain. */
export interface AuditIntegrityResult {
  intact: boolean;
  total_events: number;
  anomalies: number;
  first_broken_sequence?: number | null;
  checked_at: string;
}
