export type UserRole =
  | 'SUPER_ADMIN'
  | 'REGISTRY_OFFICER'
  | 'EXAM_OFFICER'
  | 'HOD'
  | 'APPROVER'
  | 'STUDENT'
  | 'AUDITOR';

export type TranscriptStatus =
  | 'SUBMITTED'
  | 'PENDING_REVIEW'
  | 'UNDER_REVIEW'
  | 'ACADEMIC_VERIFICATION'
  | 'APPROVED'
  | 'PROCESSING'
  | 'GENERATED'
  | 'DIGITALLY_SIGNED'
  | 'ISSUED'
  | 'REJECTED'
  | 'CANCELLED'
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
  personal_email?: string;
  school_email?: string | null;
  full_name: string;
  role: UserRole;
  department?: string;
  faculty?: string;
  staff_id?: string;
  matric_number?: string;
  programme?: string;
  current_level?: number;
  email_verified?: boolean;
  must_change_password?: boolean;
  mfa_enrolment_required?: boolean;
  account_setup_required?: boolean;
  mfa_enabled: boolean;
  is_active: boolean;
  account_status?: 'ACTIVE' | 'LOCKED' | 'SUSPENDED';
  failed_login_attempts?: number;
  locked_until?: string | null;
  suspension_reason?: string;
  suspended_at?: string | null;
  suspended_by_name?: string | null;
  created_at?: string;
  last_login?: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface LoginResponse {
  mfa_required: boolean;
  must_change_password?: boolean;
  mfa_enrolment_required?: boolean;
  account_setup_required?: boolean;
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
  privacy_consent_public_award?: boolean;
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
  is_carryover?: boolean;
  verified_by?: string;
  verified_at?: string;
}

export interface ApprovalRecordItem {
  id: string;
  reviewer_name: string;
  reviewer_role: string;
  decision: 'APPROVED' | 'REJECTED';
  notes: string;
  decided_at: string;
}

export interface TranscriptRequest {
  id: string;
  reference_code: string;
  student_id: string;
  matric_number: string;
  student_name: string;
  programme: string;
  department: string;
  faculty?: string;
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
  replacement_reason?: string;
  revocation_pending?: boolean;
  revocation_initiated_by?: string;
  supersedes_ref?: string;
  recipient_reference?: string;
  approval_note?: string;
  approval_records?: ApprovalRecordItem[];
  submitted_at: string;
  updated_at: string;
  issued_at?: string;
  revoked_at?: string;
  cgpa?: number;
  gpa_scale?: number;
  award_class?: string;
  approved_results_count?: number;
  pending_results_count?: number;
}

export interface VerificationResult {
  status: VerificationOutcome;
  verification_mode?: 'QR_LOOKUP' | 'PDF_UPLOAD';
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

/** Dual-approval revocation record (Guide Section 12, steps 10-15). */
export interface RevocationRecord {
  id: string;
  transcript_id: string;
  transcript_ref: string;
  student_name: string;
  matric_number: string;
  version: number;
  reason: string;
  initiated_by: string;
  initiated_at: string;
  approved_by?: string;
  approved_at?: string;
  status: 'PENDING_SECOND_APPROVAL' | 'REVOKED';
}

/** Public verification log record (Guide Section 5 verification_logs & Figure 8). */
export interface VerificationLogEntry {
  id: string;
  verification_id: string;
  transcript_ref: string;
  method: 'QR_LOOKUP' | 'PDF_UPLOAD';
  outcome: VerificationOutcome;
  ip_masked: string;
  timestamp: string;
  note: string;
}

/** Security & login monitoring alert (Guide Sections 4, 10, 11). */
export interface SecurityAlert {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category: 'TAMPER_DETECTED' | 'LOGIN_ANOMALY' | 'RATE_LIMIT' | 'KEY_GOVERNANCE';
  title: string;
  details: string;
  ip_address?: string;
  timestamp: string;
  resolved: boolean;
}

/** Academic structure record (Guide Section 5 departments / programmes). */
export interface DepartmentProgramme {
  id: string;
  faculty_id?: string;
  faculty: string;
  department_id?: string;
  department: string;
  programme: string;
  degree_code: string;
  gpa_scale: number;
  duration_years?: number;
  min_graduation_credits: number;
  is_active?: boolean;
  is_approved?: boolean;
}

export interface FacultyItem {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface DepartmentItem {
  id: string;
  code: string;
  name: string;
  faculty_id: string;
  faculty_name: string;
  is_active: boolean;
  is_approved: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  target_url: string;
  target_ref: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface PasswordChangeRequestItem {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  matric_number?: string | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  reviewed_by_name?: string | null;
  review_notes?: string;
  reviewed_at?: string | null;
  created_at: string;
  reset_link?: string;
}

export interface SupportMessageItem {
  id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  is_staff_reply: boolean;
  created_at: string;
}

export interface SupportTicketItem {
  id: string;
  ticket_ref: string;
  user_name: string;
  user_email: string;
  user_role: string;
  category: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  assigned_to_name?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
  messages: SupportMessageItem[];
}

export interface InstitutionalSettingsItem {
  institution_name: string;
  allowed_email_domains: string[];
  enforce_email_domain: boolean;
  require_admin_password_approval: boolean;
  matric_number_pattern: string;
  dual_control_revocation: boolean;
  max_failed_logins: number;
  lockout_minutes: number;
  updated_at: string;
}

/** Public institutional signing certificate metadata (Guide Sections 2, 4, 5 cryptographic_keys). */
export interface PublicCertificateRecord {
  key_id: string;
  serial_number: string;
  subject: string;
  issuer: string;
  algorithm: string;
  sha256_fingerprint: string;
  valid_from: string;
  valid_until: string;
  status: 'ACTIVE' | 'ROTATED' | 'REVOKED';
  public_key_pem: string;
}

/** Prototype evaluation & operational performance indicators (Guide Sections 13 & 18). */
export interface EvaluationMetrics {
  total_verifications?: number;
  valid_verifications?: number;
  invalid_verifications?: number;
  issued_transcripts?: number;
  revoked_transcripts?: number;
  total_audit_events?: number;
  audit_chain_intact?: boolean;
  signing_key_status?: string;
  qr_lookup_latency_ms?: number;
  pdf_validation_latency_ms?: number;
  qr_generation_latency_ms?: number;
  signing_overhead_ms?: number;
  tamper_detection_rate_pct?: number;
  authentic_validation_rate_pct?: number;
  false_acceptance_rate_pct?: number;
  false_rejection_rate_pct?: number;
  throughput_rps?: number;
}
