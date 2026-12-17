/**
 * ISOLATED UI DEVELOPMENT MOCK DATA ONLY
 * Synthetic records used strictly when VITE_USE_MOCK_API=true.
 * Do not treat as authoritative institutional records.
 */
import type {
  AcademicSession,
  AuditEvent,
  AuditIntegrityResult,
  Course,
  SigningServiceStatus,
  StudentProfile,
  StudentResult,
  SystemOverview,
  TranscriptRequest,
  TranscriptShare,
  User,
  VerificationAccessEvent,
} from '../types';

export const MOCK_USERS: User[] = [
  {
    id: 'usr-admin-1',
    email: 'admin@university.edu.ng',
    full_name: 'Engr. Victor O. Adebayo',
    role: 'SUPER_ADMIN',
    department: 'ICT Services',
    staff_id: 'ADM/2018/0001',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T09:15:00Z',
  },
  {
    id: 'usr-reg-1',
    email: 'registry@university.edu.ng',
    full_name: 'Dr. Evelyn Amadi',
    role: 'REGISTRY_OFFICER',
    department: 'Academic Records',
    staff_id: 'REG/2019/0284',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T10:02:00Z',
  },
  {
    id: 'usr-exam-1',
    email: 'exams@university.edu.ng',
    full_name: 'Mr. Chinedu Okafor',
    role: 'EXAM_OFFICER',
    department: 'Software Engineering',
    faculty: 'Faculty of Engineering & Technology',
    staff_id: 'EXM/2017/0110',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T08:40:00Z',
  },
  {
    id: 'usr-hod-1',
    email: 'hod.csc@university.edu.ng',
    full_name: 'Prof. Ibrahim K. Bello',
    role: 'HOD',
    department: 'Faculty of Engineering',
    faculty: 'Faculty of Engineering & Technology',
    staff_id: 'DEAN/ENG/2016/0041',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T11:20:00Z',
  },
  {
    id: 'usr-stu-1',
    email: 's.okon@student.university.edu.ng',
    full_name: 'Samuel E. Okon',
    role: 'STUDENT',
    department: 'Software Engineering',
    faculty: 'Faculty of Engineering & Technology',
    staff_id: 'MAT/2021/0412',
    mfa_enabled: false,
    is_active: true,
    last_login: '2026-12-16T12:05:00Z',
  },
  {
    id: 'usr-aud-1',
    email: 'auditor@university.edu.ng',
    full_name: 'Arch. Joseph Cole',
    role: 'AUDITOR',
    department: 'Internal Audit',
    staff_id: 'AUD/2020/0114',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T09:50:00Z',
  },
  {
    id: 'usr-reg-2',
    email: 'c.nwosu@university.edu.ng',
    full_name: 'Dr. Chidi A. Nwosu',
    role: 'REGISTRY_OFFICER',
    department: 'Digital Credentials',
    staff_id: 'REG/2015/0012',
    mfa_enabled: true,
    is_active: true,
    last_login: '2026-12-16T11:48:00Z',
  },
];

function student(
  id: string,
  matric: string,
  name: string,
  programme: string,
  department: string,
  cgpa: number,
  standing: string
): StudentProfile {
  return {
    id,
    matric_number: matric,
    full_name: name,
    email: `${name.split(' ')[0].toLowerCase()}@student.university.edu.ng`,
    faculty: 'Faculty of Engineering & Technology',
    department,
    programme,
    admission_year: 2021,
    graduation_year: 2026,
    gpa: cgpa,
    cgpa,
    gpa_scale: 5.0,
    total_credits: 134,
    standing,
  };
}

export const MOCK_STUDENTS: StudentProfile[] = [
  {
    ...student('stu-001', 'MAT/2021/0412', 'Samuel E. Okon', 'Bachelor of Science (B.Sc.) in Software Engineering', 'Software Engineering', 4.42, 'First Class Honours'),
    email: 's.okon@student.university.edu.ng',
    gpa: 4.79,
  },
  student('stu-002', 'MAT/2021/0154', 'Amina B. Yusuf', 'B.Sc. Economics', 'Economics', 4.21, 'Second Class Upper'),
  student('stu-003', 'MAT/2020/0732', 'Chinedu K. Nwachukwu', 'LL.B. Law', 'Law', 3.96, 'Second Class Upper'),
  student('stu-004', 'MAT/2021/0309', 'Fatima T. Bello', 'B.Eng. Electrical Engineering', 'Electrical Engineering', 3.74, 'Second Class Upper'),
  student('stu-005', 'MAT/2021/0188', 'Ngozi Eze', 'B.Sc. Software Engineering', 'Software Engineering', 4.11, 'Second Class Upper'),
];

export const MOCK_SESSIONS: AcademicSession[] = [
  {
    id: 'ses-2025-2026',
    name: '2025/2026',
    is_current: true,
    semesters: [
      { id: 'sem-1', name: 'First' },
      { id: 'sem-2', name: 'Second' },
    ],
  },
  {
    id: 'ses-2024-2025',
    name: '2024/2025',
    is_current: false,
    semesters: [
      { id: 'sem-3', name: 'First' },
      { id: 'sem-4', name: 'Second' },
    ],
  },
];

const COURSE_ROWS: [string, string, number, string, number][] = [
  // code, title, units, grade, score
  ['SWE 401', 'Software Design', 3, 'A', 78],
  ['SWE 403', 'Software Testing', 3, 'B', 66],
  ['SWE 405', 'Secure Software Engineering', 3, 'A', 82],
  ['CSC 407', 'Research Methods', 2, 'B', 64],
  ['SWE 409', 'Final Year Project', 6, 'A', 86],
  ['SWE 402', 'Distributed Systems', 3, 'A', 74],
  ['SWE 404', 'Formal Methods & Verification', 3, 'B', 67],
  ['SWE 406', 'Cryptography & Network Security', 3, 'A', 80],
  ['SWE 408', 'Software Architecture', 3, 'A', 77],
  ['SWE 410', 'Professional Practice', 2, 'A', 81],
];

export const MOCK_COURSES: Course[] = COURSE_ROWS.map(([code, title, units], i) => ({
  id: `crs-${i + 1}`,
  course_code: code,
  course_title: title,
  credit_unit: units,
  department: 'Software Engineering',
  level: 400,
}));

const GRADE_POINTS: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };

export const MOCK_RESULTS: StudentResult[] = [
  ...COURSE_ROWS.map(([code, title, units, grade, score], i) => ({
    id: `res-${i + 1}`,
    student_id: 'stu-001',
    matric_number: 'MAT/2021/0412',
    student_name: 'Samuel E. Okon',
    session_name: '2025/2026',
    semester: i < 5 ? 'First' : 'Second',
    course_code: code,
    course_title: title,
    credit_unit: units,
    score,
    grade,
    grade_point: GRADE_POINTS[grade],
    approved: true,
    verified_by: 'Mr. Chinedu Okafor',
    verified_at: '2026-11-12T10:00:00Z',
  })),
  ...(
    [
      ['SWE 301', 'Software Requirements Engineering', 3, 'A', 79, 'First'],
      ['SWE 303', 'Database Systems', 3, 'B', 68, 'First'],
      ['SWE 302', 'Human-Computer Interaction', 2, 'A', 75, 'Second'],
      ['SWE 304', 'Operating Systems', 3, 'C', 57, 'Second'],
    ] as [string, string, number, string, number, string][]
  ).map(([code, title, units, grade, score, sem], i) => ({
    id: `res-p${i + 1}`,
    student_id: 'stu-001',
    matric_number: 'MAT/2021/0412',
    student_name: 'Samuel E. Okon',
    session_name: '2024/2025',
    semester: sem,
    course_code: code,
    course_title: title,
    credit_unit: units,
    score,
    grade,
    grade_point: GRADE_POINTS[grade],
    approved: true,
    verified_by: 'Mr. Chinedu Okafor',
    verified_at: '2025-10-02T10:00:00Z',
  })),
  {
    id: 'res-n1',
    student_id: 'stu-005',
    matric_number: 'MAT/2021/0188',
    student_name: 'Ngozi Eze',
    session_name: '2025/2026',
    semester: 'Second',
    course_code: 'SWE 406',
    course_title: 'Cryptography & Network Security',
    credit_unit: 3,
    score: 71,
    grade: 'A',
    grade_point: 5,
    approved: false,
  },
  {
    id: 'res-n2',
    student_id: 'stu-005',
    matric_number: 'MAT/2021/0188',
    student_name: 'Ngozi Eze',
    session_name: '2025/2026',
    semester: 'Second',
    course_code: 'SWE 410',
    course_title: 'Professional Practice',
    credit_unit: 2,
    score: 63,
    grade: 'B',
    grade_point: 4,
    approved: false,
  },
];

function trx(partial: Partial<TranscriptRequest> & Pick<TranscriptRequest, 'id' | 'reference_code' | 'student_id' | 'status'>): TranscriptRequest {
  const s = MOCK_STUDENTS.find((x) => x.id === partial.student_id)!;
  return {
    matric_number: s.matric_number,
    student_name: s.full_name,
    programme: s.programme,
    department: s.department,
    recipient_name: 'Admissions Office',
    recipient_organization: 'Recipient Institution',
    recipient_email: 'records@example.org',
    purpose: 'Postgraduate Admission',
    delivery_mode: 'DIGITAL',
    version: 1,
    submitted_at: '2026-12-11T09:00:00Z',
    updated_at: '2026-12-11T09:00:00Z',
    cgpa: s.cgpa,
    gpa_scale: s.gpa_scale,
    ...partial,
  };
}

export const MOCK_TRANSCRIPTS: TranscriptRequest[] = [
  trx({
    id: 'trx-001',
    reference_code: 'TRX-2026-0412',
    student_id: 'stu-001',
    status: 'ISSUED',
    recipient_name: 'Postgraduate Admissions',
    recipient_organization: 'University of Edinburgh',
    recipient_email: 'admissions.postgrad@ed.ac.uk',
    verification_id: '8f72a91c-466e-4374-1c3a-487b2b661793',
    sha256_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    certificate_serial: 'UNI-CA-2026-0094',
    submitted_at: '2026-12-05T09:30:00Z',
    updated_at: '2026-12-14T11:24:00Z',
    issued_at: '2026-12-14T11:24:00Z',
  }),
  trx({
    id: 'trx-003',
    reference_code: 'REQ-2026-0894',
    student_id: 'stu-001',
    status: 'ACADEMIC_VERIFICATION',
    recipient_name: 'Admissions',
    recipient_organization: 'Imperial College London',
    recipient_email: 'pg.admissions@imperial.ac.uk',
    submitted_at: '2026-12-10T08:45:00Z',
    updated_at: '2026-12-12T16:30:00Z',
  }),
  trx({
    id: 'trx-005',
    reference_code: 'REQ-2026-0892',
    student_id: 'stu-002',
    status: 'SUBMITTED',
    recipient_organization: 'London School of Economics',
    submitted_at: '2026-12-11T10:10:00Z',
    updated_at: '2026-12-11T10:10:00Z',
  }),
  trx({
    id: 'trx-006',
    reference_code: 'REQ-2026-0889',
    student_id: 'stu-003',
    status: 'APPROVED',
    recipient_organization: 'Nigerian Law School',
    purpose: 'Professional Certification',
    submitted_at: '2026-12-11T12:00:00Z',
    updated_at: '2026-12-15T09:00:00Z',
  }),
  trx({
    id: 'trx-007',
    reference_code: 'REQ-2026-0885',
    student_id: 'stu-004',
    status: 'REJECTED',
    recipient_organization: 'Shell Petroleum Development Company',
    purpose: 'Employment Verification',
    rejection_reason: 'Credit total on draft does not match Senate board sheet for 300 level.',
    submitted_at: '2026-12-12T08:20:00Z',
    updated_at: '2026-12-14T15:00:00Z',
  }),
  trx({
    id: 'trx-008',
    reference_code: 'REQ-2026-0881',
    student_id: 'stu-005',
    status: 'UNDER_REVIEW',
    recipient_organization: 'Paystack Nigeria',
    purpose: 'Employment Verification',
    submitted_at: '2026-12-13T11:20:00Z',
    updated_at: '2026-12-15T14:00:00Z',
  }),
  trx({
    id: 'trx-009',
    reference_code: 'TRX-2026-0411',
    student_id: 'stu-002',
    status: 'ISSUED',
    recipient_organization: 'University of Toronto',
    verification_id: '2b1d0c77-1e5f-4d0a-9c4e-55a1f0d6b311',
    submitted_at: '2026-12-02T09:00:00Z',
    updated_at: '2026-12-14T10:52:00Z',
    issued_at: '2026-12-14T10:52:00Z',
  }),
  trx({
    id: 'trx-004',
    reference_code: 'TRX-2026-0391',
    student_id: 'stu-005',
    status: 'REVOKED',
    recipient_organization: 'World Education Services',
    purpose: 'Credential Evaluation',
    verification_id: '3c91f44b-7e12-4082-a319-99d41e2b8c02',
    revocation_reason: 'Superseded by corrected course unit entry in SWE 403.',
    submitted_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-12-08T12:15:00Z',
    issued_at: '2026-11-25T14:00:00Z',
    revoked_at: '2026-12-08T12:15:00Z',
  }),
];

function audit(
  sequence: number,
  event_type: AuditEvent['event_type'],
  actor_name: string,
  actor_role: string,
  target_ref: string,
  timestamp: string,
  details: string,
  outcome: AuditEvent['outcome'] = 'SUCCESS'
): AuditEvent {
  return {
    id: `EVT-2026-${9400 + sequence}`,
    sequence,
    event_type,
    actor_name,
    actor_role,
    target_ref,
    outcome,
    ip_address: actor_role === 'PUBLIC' ? '197.210.55.12' : '10.24.8.14',
    chain_hash: `${(sequence * 2654435761).toString(16).slice(0, 10)}…${sequence.toString(16)}`,
    timestamp,
    details,
  };
}

export const MOCK_AUDIT_EVENTS: AuditEvent[] = [
  audit(81, 'PDF_SIGNED', 'Signing Service (System)', 'SYSTEM', 'TRX-2026-0412', '2026-12-14T11:24:02Z', 'Signed TRX-2026-0412 (Samuel E. Okon) with PAdES baseline signature.'),
  audit(80, 'TRANSCRIPT_APPROVED', 'Prof. Ibrahim K. Bello', 'HOD', 'REQ-2026-0889', '2026-12-14T11:15:30Z', 'Authorized request REQ-2026-0889 for digital signing.'),
  audit(79, 'PDF_SIGNED', 'Signing Service (System)', 'SYSTEM', 'TRX-2026-0411', '2026-12-14T10:52:14Z', 'Signed TRX-2026-0411 (Amina B. Yusuf).'),
  audit(78, 'RESULT_VERIFIED', 'Dr. Evelyn Amadi', 'REGISTRY_OFFICER', 'REQ-2026-0894', '2026-12-14T10:45:10Z', 'Verified academic grades for REQ-2026-0894.'),
  audit(77, 'VERIFICATION_LOOKUP', 'Public Verifier (QR Scan)', 'PUBLIC', 'TRX-2026-0391', '2026-12-14T09:12:05Z', 'QR scan of TRX-2026-0391 returned REVOKED.', 'WARNING'),
  audit(76, 'TRANSCRIPT_REJECTED', 'Dr. Evelyn Amadi', 'REGISTRY_OFFICER', 'REQ-2026-0885', '2026-12-14T08:58:00Z', 'Flagged for department review: credit total mismatch.', 'WARNING'),
  audit(75, 'VERIFICATION_PDF_UPLOAD', 'External Verifier', 'PUBLIC', 'TRX-2026-0412', '2026-12-14T08:40:00Z', 'Uploaded PDF failed signature validation (modified after signing).', 'FAILURE'),
  audit(74, 'USER_ROLE_UPDATED', 'Engr. Victor O. Adebayo', 'SUPER_ADMIN', 'usr-reg-2', '2026-12-13T16:02:00Z', 'Assigned Registry Officer role to Dr. Chidi A. Nwosu.'),
  audit(73, 'TRANSCRIPT_REVOKED', 'Dr. Evelyn Amadi', 'REGISTRY_OFFICER', 'TRX-2026-0391', '2026-12-08T12:15:00Z', 'Revoked with dual approval: superseded by corrected course unit entry.', 'WARNING'),
  audit(72, 'MFA_VERIFIED', 'Prof. Ibrahim K. Bello', 'HOD', 'usr-hod-1', '2026-12-08T08:01:00Z', 'Privileged sign-in completed with MFA.'),
];

export const MOCK_SYSTEM_OVERVIEW: SystemOverview = {
  total_students: 4760,
  total_users: 4812,
  pending_requests: 28,
  approved_transcripts: 116,
  issued_transcripts: 1842,
  revoked_transcripts: 2,
  verifications_24h: 47,
  security_alerts_open: 0,
  signing_key_status: 'ACTIVE',
  service_health: 'HEALTHY',
  uptime_pct: 99.98,
  key_storage_status: 'ONLINE',
  key_storage_label: 'FIPS 140-2 Level 3 HSM',
};

export const MOCK_SIGNING_STATUS: SigningServiceStatus = {
  service_status: 'OPERATIONAL',
  key_status: 'ACTIVE',
  certificate_subject: 'University Academic Registry (Official Credentials)',
  certificate_issuer: 'University Certification Authority (Root PKI)',
  algorithm: 'RSA-3072 with SHA-256',
  valid_until: '2028-11-15T00:00:00Z',
  key_storage: 'Hardware Security Module (FIPS 140-2 Level 3)',
  timestamp_authority: 'RFC 3161 University Time-Stamp Authority',
  tsa_connected: true,
  signature_standard: 'PAdES Baseline (B-T)',
  queue_pending: 0,
  issued_this_semester: 1842,
  next_key_rotation: '2027-04-07T00:00:00Z',
};

export const MOCK_AUDIT_INTEGRITY: AuditIntegrityResult = {
  intact: true,
  total_events: 24816,
  anomalies: 0,
  first_broken_sequence: null,
  checked_at: '2026-12-16T09:40:00Z',
};

export const MOCK_SHARES: TranscriptShare[] = [
  {
    id: 'shr-1',
    transcript_id: 'trx-001',
    transcript_ref: 'TRX-2026-0412',
    recipient_name: 'University of Edinburgh (Postgraduate Admissions)',
    recipient_email: 'admissions.postgrad@ed.ac.uk',
    kind: 'DIRECT',
    status: 'ACCESSED',
    view_count: 3,
    expires_at: '2027-03-15T00:00:00Z',
    created_at: '2026-12-14T12:00:00Z',
  },
  {
    id: 'shr-2',
    transcript_id: 'trx-001',
    transcript_ref: 'TRX-2026-0412',
    recipient_name: 'Shell Petroleum Development Company (HR Department)',
    recipient_email: 'hr.verification@shell.com',
    kind: 'DIRECT',
    status: 'ACCESSED',
    view_count: 2,
    expires_at: '2027-01-30T00:00:00Z',
    created_at: '2026-12-14T12:10:00Z',
  },
  {
    id: 'shr-3',
    transcript_id: 'trx-001',
    transcript_ref: 'TRX-2026-0412',
    recipient_name: 'Public Verification URL / QR Code',
    kind: 'PUBLIC',
    status: 'ACTIVE',
    view_count: 1,
    expires_at: null,
    created_at: '2026-12-14T11:24:00Z',
  },
];

export const MOCK_ACCESS_EVENTS: VerificationAccessEvent[] = [
  { id: 'acc-4', timestamp: '2026-12-15T14:10:00Z', accessor: 'Shell Petroleum HR', method: 'SHARED_LINK', transcript_ref: 'TRX-2026-0412', outcome: 'VALID' },
  { id: 'acc-3', timestamp: '2026-12-14T16:32:00Z', accessor: 'University of Edinburgh Admissions', method: 'SECURE_DISPATCH', transcript_ref: 'TRX-2026-0412', outcome: 'VALID' },
  { id: 'acc-2', timestamp: '2026-12-14T12:15:00Z', accessor: 'QR Code Scan (Mobile)', method: 'QR_SCAN', transcript_ref: 'TRX-2026-0412', outcome: 'VALID' },
  { id: 'acc-1', timestamp: '2026-12-14T11:28:00Z', accessor: 'University Academic Registry', method: 'ISSUANCE', transcript_ref: 'TRX-2026-0412', outcome: 'ISSUED' },
];
