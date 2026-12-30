import { apiDownloadBlob, apiRequest, getStoredTokens, setStoredTokens, USE_MOCK_API } from './client';
import {
  MOCK_ACCESS_EVENTS,
  MOCK_AUDIT_EVENTS,
  MOCK_AUDIT_INTEGRITY,
  MOCK_COURSES,
  MOCK_DEPARTMENTS,
  MOCK_EVALUATION_METRICS,
  MOCK_PUBLIC_CERTIFICATES,
  MOCK_RESULTS,
  MOCK_REVOCATIONS,
  MOCK_SECURITY_ALERTS,
  MOCK_SESSIONS,
  MOCK_SHARES,
  MOCK_SIGNING_STATUS,
  MOCK_STUDENTS,
  MOCK_SYSTEM_OVERVIEW,
  MOCK_TRANSCRIPTS,
  MOCK_USERS,
  MOCK_VERIFICATION_LOGS,
} from './mockData';
import type {
  AcademicSession,
  AuditEvent,
  AuditIntegrityResult,
  Course,
  DepartmentItem,
  DepartmentProgramme,
  EvaluationMetrics,
  FacultyItem,
  InstitutionalSettingsItem,
  LoginResponse,
  NotificationItem,
  PasswordChangeRequestItem,
  PublicCertificateRecord,
  RevocationRecord,
  SecurityAlert,
  SigningServiceStatus,
  StudentProfile,
  StudentResult,
  SupportTicketItem,
  SystemOverview,
  TranscriptRequest,
  TranscriptShare,
  User,
  UserRole,
  VerificationAccessEvent,
  VerificationLogEntry,
  VerificationOutcome,
  VerificationResult,
} from '../types';

function delay(ms = 220) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function mockTransition(
  id: string,
  status: TranscriptRequest['status'],
  live: () => Promise<TranscriptRequest>,
  extra: Partial<TranscriptRequest> = {}
): Promise<TranscriptRequest> {
  if (!USE_MOCK_API) return live();
  await delay();
  const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
  if (!item) throw new Error('Transcript not found');
  Object.assign(item, extra, { status, updated_at: new Date().toISOString() });
  return { ...item };
}


export const authService = {
  /**
   * `identifier` is a Matriculation Number, staff ID, personal email, or school email.
   */
  async login(identifier: string, password: string, loginCategory?: 'student' | 'staff' | 'admin'): Promise<LoginResponse> {
    if (USE_MOCK_API) {
      await delay();
      const id = identifier.trim().toLowerCase();
      const user =
        MOCK_USERS.find((u) => u.email.toLowerCase() === id || u.staff_id?.toLowerCase() === id) ||
        MOCK_USERS[4];
      if (!password) throw new Error('Password is required.');
      if (user.mfa_enabled) {
        return { mfa_required: true, mfa_session_token: `mock-mfa-${user.id}`, user };
      }
      return {
        mfa_required: false,
        tokens: { access: `mock-jwt-${user.id}`, refresh: `mock-refresh-${user.id}` },
        user,
      };
    }
    return apiRequest<LoginResponse>('/auth/login/', {
      method: 'POST',
      body: { identifier, password, ...(loginCategory ? { login_category: loginCategory } : {}) },
      skipAuth: true,
    });
  },

  async logout(): Promise<void> {
    if (USE_MOCK_API) return;
    try {
      const { refresh } = getStoredTokens();
      await apiRequest('/auth/logout/', { method: 'POST', body: refresh ? { refresh } : {} });
    } catch {
      // Best-effort token revocation and audit log on logout
    }
  },

  async changePassword(newPassword: string, currentPassword?: string): Promise<{ detail: string; user: User }> {
    const res = await apiRequest<{ detail: string; user: User; tokens?: { access: string; refresh: string } }>('/auth/change-password/', {
      method: 'POST',
      body: { new_password: newPassword, current_password: currentPassword || '' },
    });
    if (res.tokens) setStoredTokens(res.tokens.access, res.tokens.refresh);
    return res;
  },

  async sendEmailVerification(): Promise<{ detail: string; email_configured: boolean }> {
    return apiRequest('/auth/email/send-verification/', { method: 'POST' });
  },

  async confirmEmailVerification(token: string): Promise<{ detail: string; email_verified: boolean }> {
    return apiRequest('/auth/email/verify/', { method: 'POST', body: { token }, skipAuth: true });
  },

  async getMfaStatus(): Promise<{ mfa_enabled: boolean; recovery_codes_remaining: number }> {
    return apiRequest('/auth/mfa/status/');
  },

  async setupMfa(): Promise<{ mfa_secret: string; otpauth_uri: string }> {
    return apiRequest('/auth/mfa/setup/', { method: 'POST' });
  },

  async confirmMfa(code: string): Promise<{ mfa_enabled: boolean; recovery_codes: string[]; detail: string }> {
    return apiRequest('/auth/mfa/confirm/', { method: 'POST', body: { code } });
  },

  async disableMfa(password: string, code: string): Promise<{ mfa_enabled: boolean; detail: string }> {
    return apiRequest('/auth/mfa/disable/', { method: 'POST', body: { password, code } });
  },

  async listPasswordChangeRequests(): Promise<PasswordChangeRequestItem[]> {
    return apiRequest('/auth/password-change-requests/');
  },

  async submitPasswordChangeRequest(reason: string): Promise<PasswordChangeRequestItem> {
    return apiRequest('/auth/password-change-requests/', { method: 'POST', body: { reason } });
  },

  async reviewPasswordChangeRequest(
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNotes = ''
  ): Promise<PasswordChangeRequestItem> {
    return apiRequest(`/auth/password-change-requests/${requestId}/review/`, {
      method: 'POST',
      body: { decision, review_notes: reviewNotes },
    });
  },

  async verifyMfa(mfaSessionToken: string, code: string): Promise<LoginResponse> {
    if (USE_MOCK_API) {
      await delay();
      if (code.trim().length !== 6) {
        throw new Error('Enter a valid 6-digit authentication code.');
      }
      const userId = mfaSessionToken.replace('mock-mfa-', '');
      const user = MOCK_USERS.find((u) => u.id === userId) || MOCK_USERS[0];
      return {
        mfa_required: false,
        tokens: { access: `mock-jwt-${user.id}`, refresh: `mock-refresh-${user.id}` },
        user,
      };
    }
    return apiRequest<LoginResponse>('/auth/mfa/verify/', {
      method: 'POST',
      body: { mfa_session_token: mfaSessionToken, code },
      skipAuth: true,
    });
  },

  async getCurrentUser(): Promise<User> {
    if (USE_MOCK_API) {
      await delay(100);
      const token = getStoredTokens().access || '';
      const userId = token.replace('mock-jwt-', '');
      const found = MOCK_USERS.find((u) => u.id === userId);
      if (!found) throw new Error('Session expired');
      return found;
    }
    return apiRequest<User>('/auth/me/');
  },

  async requestPasswordReset(email: string): Promise<{ detail: string }> {
    if (USE_MOCK_API) {
      await delay();
      return { detail: `If an account exists for ${email}, a password reset link has been sent.` };
    }
    return apiRequest<{ detail: string }>('/auth/password-reset/', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },

  async confirmPasswordReset(uid: string, token: string, newPassword: string): Promise<{ detail: string }> {
    if (USE_MOCK_API) {
      await delay();
      return { detail: 'Your password has been updated. You may now sign in.' };
    }
    return apiRequest<{ detail: string }>('/auth/password-reset/confirm/', {
      method: 'POST',
      body: { uid, token, new_password: newPassword },
      skipAuth: true,
    });
  },
};

export const studentService = {
  async listStudents(query = ''): Promise<StudentProfile[]> {
    if (USE_MOCK_API) {
      await delay();
      const q = query.trim().toLowerCase();
      if (!q) return MOCK_STUDENTS;
      return MOCK_STUDENTS.filter(
        (s) => s.full_name.toLowerCase().includes(q) || s.matric_number.toLowerCase().includes(q)
      );
    }
    const qs = query ? `?search=${encodeURIComponent(query)}` : '';
    return apiRequest<StudentProfile[]>(`/students/${qs}`);
  },

  async getStudent(id: string): Promise<StudentProfile> {
    if (USE_MOCK_API) {
      await delay();
      return MOCK_STUDENTS.find((s) => s.id === id) || MOCK_STUDENTS[0];
    }
    return apiRequest<StudentProfile>(`/students/${id}/`);
  },

  async getMyProfile(): Promise<StudentProfile> {
    if (USE_MOCK_API) {
      await delay();
      return { ...MOCK_STUDENTS[0], privacy_consent_public_award: MOCK_STUDENTS[0].privacy_consent_public_award ?? true };
    }
    return apiRequest<StudentProfile>('/students/me/profile/');
  },

  async updatePrivacyConsent(allowAwardDisclosure: boolean): Promise<StudentProfile> {
    if (USE_MOCK_API) {
      await delay();
      MOCK_STUDENTS[0].privacy_consent_public_award = allowAwardDisclosure;
      return { ...MOCK_STUDENTS[0] };
    }
    return apiRequest<StudentProfile>('/students/me/profile/', {
      method: 'PATCH',
      body: { privacy_consent_public_award: allowAwardDisclosure },
    });
  },
};

function computeGradeFromScore(score: number): { grade: string; point: number } {
  if (score >= 70) return { grade: 'A', point: 5.0 };
  if (score >= 60) return { grade: 'B', point: 4.0 };
  if (score >= 50) return { grade: 'C', point: 3.0 };
  if (score >= 45) return { grade: 'D', point: 2.0 };
  if (score >= 40) return { grade: 'E', point: 1.0 };
  return { grade: 'F', point: 0.0 };
}

export const academicsService = {
  async listDepartments(): Promise<DepartmentProgramme[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_DEPARTMENTS];
    }
    return apiRequest<DepartmentProgramme[]>('/academics/programmes/');
  },

  async listSessions(): Promise<AcademicSession[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_SESSIONS];
    }
    return apiRequest<AcademicSession[]>('/academics/sessions/');
  },

  async createSession(name: string, isCurrent: boolean): Promise<AcademicSession> {
    if (USE_MOCK_API) {
      await delay();
      if (isCurrent) {
        MOCK_SESSIONS.forEach((s) => {
          s.is_current = false;
        });
      }
      const created: AcademicSession = {
        id: `ses-${Date.now()}`,
        name,
        is_current: isCurrent,
        semesters: [
          { id: `sem-${Date.now()}-1`, name: 'First' },
          { id: `sem-${Date.now()}-2`, name: 'Second' },
        ],
      };
      MOCK_SESSIONS.unshift(created);
      return created;
    }
    return apiRequest<AcademicSession>('/academics/sessions/', {
      method: 'POST',
      body: { name, is_current: isCurrent },
    });
  },

  async listCourses(): Promise<Course[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_COURSES];
    }
    return apiRequest<Course[]>('/academics/courses/');
  },

  async createCourse(payload: Omit<Course, 'id'>): Promise<Course> {
    if (USE_MOCK_API) {
      await delay();
      const created: Course = { id: `crs-${Date.now()}`, ...payload };
      MOCK_COURSES.unshift(created);
      return created;
    }
    return apiRequest<Course>('/academics/courses/', { method: 'POST', body: payload });
  },

  async listResults(studentId?: string): Promise<StudentResult[]> {
    if (USE_MOCK_API) {
      await delay();
      return studentId ? MOCK_RESULTS.filter((r) => r.student_id === studentId) : [...MOCK_RESULTS];
    }
    const path = studentId ? `/results/${studentId}/` : '/results/';
    return apiRequest<StudentResult[]>(path);
  },

  async recordResult(payload: {
    student_id: string;
    course_id: string;
    session_name: string;
    semester: 'First' | 'Second';
    score: number;
    is_carryover?: boolean;
  }): Promise<StudentResult> {
    if (USE_MOCK_API) {
      await delay();
      const stu = MOCK_STUDENTS.find((s) => s.id === payload.student_id) || MOCK_STUDENTS[0];
      const crs = MOCK_COURSES.find((c) => c.id === payload.course_id) || MOCK_COURSES[0];
      const duplicate = MOCK_RESULTS.some(
        (r) =>
          r.student_id === stu.id &&
          r.course_code === crs.course_code &&
          r.session_name === payload.session_name &&
          r.semester === payload.semester
      );
      if (duplicate) {
        throw new Error(`Duplicate registration: ${stu.matric_number} already has a result for ${crs.course_code} in ${payload.session_name} (${payload.semester}).`);
      }
      const { grade, point } = computeGradeFromScore(payload.score);
      const created: StudentResult = {
        id: `res-${Date.now()}`,
        student_id: stu.id,
        matric_number: stu.matric_number,
        student_name: stu.full_name,
        session_name: payload.session_name,
        semester: payload.semester,
        course_code: crs.course_code,
        course_title: crs.course_title,
        credit_unit: crs.credit_unit,
        score: payload.score,
        grade,
        grade_point: point,
        approved: false,
        is_carryover: payload.is_carryover,
      };
      MOCK_RESULTS.unshift(created);
      return created;
    }
    return apiRequest<StudentResult>('/results/', { method: 'POST', body: payload });
  },

  async verifyResult(resultId: string): Promise<StudentResult> {
    if (USE_MOCK_API) {
      await delay();
      const target = MOCK_RESULTS.find((r) => r.id === resultId);
      if (!target) throw new Error('Result record not found');
      target.approved = true;
      target.verified_at = new Date().toISOString();
      return { ...target };
    }
    return apiRequest<StudentResult>(`/results/${resultId}/verify/`, { method: 'POST' });
  },

  async verifyAllResults(): Promise<{ verified_count: number; detail: string }> {
    if (USE_MOCK_API) {
      await delay();
      let count = 0;
      for (const r of MOCK_RESULTS) {
        if (!r.approved) {
          r.approved = true;
          r.verified_at = new Date().toISOString();
          count++;
        }
      }
      return { verified_count: count, detail: `Verified ${count} pending result(s).` };
    }
    return apiRequest<{ verified_count: number; detail: string }>('/results/verify-all/', { method: 'POST' });
  },

  async editResult(resultId: string, payload: { score?: number; is_carryover?: boolean }): Promise<StudentResult> {
    return apiRequest<StudentResult>(`/results/${resultId}/edit/`, { method: 'PATCH', body: payload });
  },

  async listFaculties(): Promise<FacultyItem[]> {
    return apiRequest<FacultyItem[]>('/academics/faculties/');
  },

  async createFaculty(payload: { code: string; name: string; is_active?: boolean }): Promise<FacultyItem> {
    return apiRequest<FacultyItem>('/academics/faculties/', { method: 'POST', body: payload });
  },

  async updateFaculty(id: string, payload: Partial<FacultyItem>): Promise<FacultyItem> {
    return apiRequest<FacultyItem>(`/academics/faculties/${id}/`, { method: 'PATCH', body: payload });
  },

  async listDepartmentsRaw(): Promise<DepartmentItem[]> {
    return apiRequest<DepartmentItem[]>('/academics/departments/');
  },

  async createDepartment(payload: { faculty_id: string; code: string; name: string; is_active?: boolean; is_approved?: boolean }): Promise<DepartmentItem> {
    return apiRequest<DepartmentItem>('/academics/departments/', { method: 'POST', body: payload });
  },

  async updateDepartment(id: string, payload: Record<string, unknown>): Promise<DepartmentItem> {
    return apiRequest<DepartmentItem>(`/academics/departments/${id}/`, { method: 'PATCH', body: payload });
  },

  async createProgramme(payload: {
    department_id: string;
    degree_code: string;
    programme: string;
    gpa_scale?: number;
    duration_years?: number;
    min_graduation_credits?: number;
  }): Promise<DepartmentProgramme> {
    return apiRequest<DepartmentProgramme>('/academics/programmes/', { method: 'POST', body: payload });
  },

  async updateProgramme(id: string, payload: Record<string, unknown>): Promise<DepartmentProgramme> {
    return apiRequest<DepartmentProgramme>(`/academics/programmes/${id}/`, { method: 'PATCH', body: payload });
  },

  async setCurrentSession(id: string): Promise<AcademicSession> {
    return apiRequest<AcademicSession>(`/academics/sessions/${id}/`, { method: 'PATCH', body: { is_current: true } });
  },
};

export const transcriptService = {
  async listRequests(): Promise<TranscriptRequest[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_TRANSCRIPTS];
    }
    return apiRequest<TranscriptRequest[]>('/transcripts/');
  },

  async submitRequest(payload: {
    recipient_name: string;
    recipient_organization: string;
    recipient_email: string;
    purpose: string;
    delivery_mode: 'DIGITAL' | 'OFFICIAL_PORTAL';
    recipient_reference?: string;
    declaration_accepted?: boolean;
  }): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const me = MOCK_STUDENTS[0];
      const created: TranscriptRequest = {
        id: `trx-${Date.now()}`,
        reference_code: `REQ-2026-0${900 + MOCK_TRANSCRIPTS.length}`,
        student_id: me.id,
        matric_number: me.matric_number,
        student_name: me.full_name,
        programme: me.programme,
        department: me.department,
        recipient_name: payload.recipient_name,
        recipient_organization: payload.recipient_organization,
        recipient_email: payload.recipient_email,
        purpose: payload.purpose,
        delivery_mode: payload.delivery_mode,
        recipient_reference: payload.recipient_reference,
        status: 'SUBMITTED',
        version: 1,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        cgpa: me.cgpa,
        gpa_scale: me.gpa_scale,
      };
      MOCK_TRANSCRIPTS.unshift(created);
      return created;
    }
    return apiRequest<TranscriptRequest>('/transcripts/request/', {
      method: 'POST',
      body: payload,
    });
  },

  /** PROPOSED: POST /transcripts/{id}/review/ — Registry starts academic record check (SUBMITTED → UNDER_REVIEW). */
  async startReview(id: string): Promise<TranscriptRequest> {
    return mockTransition(id, 'UNDER_REVIEW', () =>
      apiRequest<TranscriptRequest>(`/transcripts/${id}/review/`, { method: 'POST' })
    );
  },

  /** PROPOSED: POST /transcripts/{id}/verify-records/ — Registry confirms records and routes to approver (→ ACADEMIC_VERIFICATION). */
  async verifyRecords(id: string): Promise<TranscriptRequest> {
    return mockTransition(id, 'ACADEMIC_VERIFICATION', () =>
      apiRequest<TranscriptRequest>(`/transcripts/${id}/verify-records/`, { method: 'POST' })
    );
  },

  /** PROPOSED: POST /transcripts/{id}/flag/ { reason } — Registry flags a discrepancy for department review. */
  async flag(id: string, reason: string): Promise<TranscriptRequest> {
    return mockTransition(
      id,
      'REJECTED',
      () => apiRequest<TranscriptRequest>(`/transcripts/${id}/flag/`, { method: 'POST', body: { reason } }),
      { rejection_reason: reason }
    );
  },

  async generate(id: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'GENERATED';
      item.updated_at = new Date().toISOString();
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/generate/`, { method: 'POST' });
  },

  async approve(id: string, note?: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'APPROVED';
      item.approval_note = note;
      item.updated_at = new Date().toISOString();
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/approve/`, {
      method: 'POST',
      body: note ? { note } : undefined,
    });
  },

  async reject(id: string, reason: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'REJECTED';
      item.rejection_reason = reason;
      item.updated_at = new Date().toISOString();
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/reject/`, {
      method: 'POST',
      body: { reason },
    });
  },

  async signAndIssue(id: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'ISSUED';
      item.verification_id = item.verification_id || crypto.randomUUID();
      item.issued_at = new Date().toISOString();
      item.updated_at = item.issued_at;
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/sign/`, { method: 'POST' });
  },

  async revoke(id: string, reason: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'REVOKED';
      item.revocation_reason = reason;
      item.revoked_at = new Date().toISOString();
      item.updated_at = item.revoked_at;
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/revoke/`, {
      method: 'POST',
      body: { reason },
    });
  },

  async replace(id: string, reason?: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      const replacement: TranscriptRequest = {
        ...item,
        id: `trx-${Date.now()}`,
        reference_code: `${item.reference_code}-R`,
        version: item.version + 1,
        status: 'UNDER_REVIEW',
        revocation_reason: undefined,
        revoked_at: undefined,
        issued_at: undefined,
        verification_id: undefined,
        updated_at: new Date().toISOString(),
      };
      MOCK_TRANSCRIPTS.unshift(replacement);
      return replacement;
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/replace/`, {
      method: 'POST',
      body: reason ? { reason } : undefined,
    });
  },

  async cancelRequest(id: string): Promise<TranscriptRequest> {
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/cancel/`, { method: 'POST' });
  },

  async downloadPdf(id: string): Promise<Blob> {
    if (USE_MOCK_API) {
      await delay();
      return new Blob(
        [`VeriTranscript Mock PDF Placeholder for ${id}. Connect Team 3 ReportLab/pyHanko backend for signed PDF.`],
        { type: 'application/pdf' }
      );
    }
    return apiDownloadBlob(`/transcripts/${id}/download/`);
  },
};

type RawBackendVerification = Omit<VerificationResult, 'status'> & { status: string };

function normalizeBackendOutcome(
  raw: RawBackendVerification,
  mode: 'QR_LOOKUP' | 'PDF_UPLOAD'
): VerificationResult {
  const mappedStatus: VerificationOutcome =
    raw.status === 'RECORD_FOUND'
      ? 'VALID'
      : raw.status === 'NOT_ISSUED'
        ? 'PENDING'
        : (raw.status as VerificationOutcome);
  return {
    ...raw,
    status: mappedStatus,
    verification_mode: raw.verification_mode || mode,
  };
}

export const verificationService = {
  async verifyById(verificationId: string): Promise<VerificationResult> {
    if (USE_MOCK_API) {
      await delay();
      const trimmed = verificationId.trim();
      const match =
        MOCK_TRANSCRIPTS.find((t) => t.verification_id === trimmed || t.reference_code.toLowerCase() === trimmed.toLowerCase()) ||
        (trimmed === '8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11' ? MOCK_TRANSCRIPTS[0] : undefined);

      if (trimmed.toLowerCase().includes('tamper') || trimmed.toLowerCase().includes('invalid')) {
        return {
          status: 'INVALID',
          verification_mode: 'QR_LOOKUP',
          verification_id: '8f72a91c-466e-4374-1c3a-487b2b661793',
          transcript_ref: 'TRX-2026-0412',
          reported_filename: 'Transcript_Samuel_Okon.pdf',
          student_name: 'Samuel E. Okon',
          matric_number: 'MAT/2021/0412',
          programme: 'Bachelor of Science (B.Sc.) in Software Engineering',
          signature_valid: false,
          document_hash_match: false,
          message: 'The cryptographic signature is broken or post-signing alterations were detected.',
        };
      }

      if (trimmed.toLowerCase().includes('pending')) {
        return {
          status: 'PENDING',
          verification_mode: 'QR_LOOKUP',
          verification_id: trimmed,
          transcript_ref: 'REQ-2026-0894',
          message: 'A transcript application exists in the university workflow, but it has not completed official signing and issuance.',
        };
      }

      if (!match) {
        return {
          status: 'NOT_FOUND',
          verification_mode: 'QR_LOOKUP',
          verification_id: trimmed,
          message: 'No transcript record matches the provided Verification ID in the institutional registry.',
        };
      }
      if (match.status === 'REVOKED') {
        return {
          status: 'REVOKED',
          verification_mode: 'QR_LOOKUP',
          verification_id: match.verification_id,
          transcript_ref: match.reference_code,
          institution: 'University Academic Registry',
          student_name: match.student_name,
          matric_number: match.matric_number,
          programme: match.programme,
          faculty: 'Faculty of Engineering & Technology',
          department: match.department,
          issued_at: match.issued_at,
          revoked_at: match.revoked_at,
          revocation_reason: match.revocation_reason,
          message: 'This transcript was previously issued and has been officially revoked.',
        };
      }
      if (match.status !== 'ISSUED') {
        return {
          status: 'PENDING',
          verification_mode: 'QR_LOOKUP',
          verification_id: match.verification_id || match.reference_code,
          transcript_ref: match.reference_code,
          message: 'A record exists in the registry workflow, but it has not completed official digital signing and issuance.',
        };
      }
      const stu = MOCK_STUDENTS.find((s) => s.id === match.student_id);
      const allowAward = stu?.privacy_consent_public_award ?? true;
      return {
        status: 'VALID',
        verification_mode: 'QR_LOOKUP',
        verification_id: match.verification_id,
        transcript_ref: match.reference_code,
        institution: 'University Academic Registry',
        student_name: match.student_name,
        matric_number: match.matric_number,
        programme: match.programme,
        faculty: 'Faculty of Engineering & Technology',
        department: match.department,
        award_class: allowAward ? stu?.standing || 'First Class Honours' : 'Controlled Disclosure (Student Consent Required)',
        graduation_date: '2026-11-18T00:00:00Z',
        issued_at: match.issued_at,
        certificate_issuer: 'University Academic Registry CA (Authorized)',
        message: 'Authoritative registry record confirmed active and valid. Upload the PDF file below to verify its embedded PAdES digital signature and detect copied QR codes.',
      };
    }
    const raw = await apiRequest<RawBackendVerification>(
      `/verify/${encodeURIComponent(verificationId.trim())}/`,
      { skipAuth: true }
    );
    return normalizeBackendOutcome(raw, 'QR_LOOKUP');
  },

  async verifyDocument(file: File, verificationId?: string): Promise<VerificationResult> {
    if (USE_MOCK_API) {
      await delay(350);
      if (
        !file.name.toLowerCase().endsWith('.pdf') ||
        file.name.toLowerCase().includes('tamper') ||
        file.name.toLowerCase().includes('fake') ||
        file.name.toLowerCase().includes('invalid')
      ) {
        return {
          status: 'INVALID',
          verification_mode: 'PDF_UPLOAD',
          verification_id: verificationId || '8f72a91c-466e-4374-1c3a-487b2b661793',
          transcript_ref: 'TRX-2026-0412',
          reported_filename: file.name,
          student_name: 'Samuel E. Okon',
          matric_number: 'MAT/2021/0412',
          programme: 'Bachelor of Science (B.Sc.) in Software Engineering',
          signature_valid: false,
          document_hash_match: false,
          message: 'Cryptographic signature validation failed or document content does not match the official issued artefact.',
        };
      }
      return {
        status: 'VALID',
        verification_mode: 'PDF_UPLOAD',
        verification_id: verificationId || '8f72a91c-466e-4374-1c3a-487b2b661793',
        transcript_ref: 'TRX-2026-0412',
        reported_filename: file.name,
        institution: 'University Academic Registry',
        student_name: 'Samuel E. Okon',
        matric_number: 'MAT/2021/0412',
        programme: 'Bachelor of Science (B.Sc.) in Software Engineering',
        faculty: 'Faculty of Engineering & Technology',
        department: 'Software Engineering',
        award_class: 'First Class Honours',
        graduation_date: '2026-11-18T00:00:00Z',
        issued_at: '2026-12-14T11:24:00Z',
        signature_valid: true,
        document_hash_match: true,
        certificate_subject: 'CN=University Transcript Authority',
        certificate_issuer: 'University Academic Registry CA (Authorized)',
        message: 'This document has been cryptographically validated against the university registry and is genuine and unaltered.',
      };
    }
    const formData = new FormData();
    formData.append('file', file);
    if (verificationId?.trim()) {
      formData.append('verification_id', verificationId.trim());
    }
    const raw = await apiRequest<RawBackendVerification>('/verify/document/', {
      method: 'POST',
      body: formData,
      skipAuth: true,
    });
    return {
      ...normalizeBackendOutcome(raw, 'PDF_UPLOAD'),
      reported_filename: raw.reported_filename || file.name,
    };
  },

  async listVerificationLogs(): Promise<VerificationLogEntry[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_VERIFICATION_LOGS];
    }
    return apiRequest<VerificationLogEntry[]>('/verify/logs/');
  },

  async listPublicCertificates(): Promise<PublicCertificateRecord[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_PUBLIC_CERTIFICATES];
    }
    return apiRequest<PublicCertificateRecord[]>('/signing/certificates/', { skipAuth: true });
  },
};

export const adminAuditService = {
  async getOverview(): Promise<SystemOverview> {
    if (USE_MOCK_API) {
      await delay();
      return MOCK_SYSTEM_OVERVIEW;
    }
    return apiRequest<SystemOverview>('/admin/overview/');
  },

  async listUsers(params?: { search?: string; role?: string; status?: string }): Promise<User[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_USERS];
    }
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.role && params.role !== 'ALL') qs.set('role', params.role);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    const query = qs.toString();
    return apiRequest<User[]>(`/users/${query ? `?${query}` : ''}`);
  },

  async getUserDetail(userId: string): Promise<{
    user: User;
    activity: AuditEvent[];
    password_requests: PasswordChangeRequestItem[];
  }> {
    return apiRequest(`/users/${userId}/`);
  },

  async updateUserRole(userId: string, role: UserRole, isActive: boolean): Promise<User> {
    if (USE_MOCK_API) {
      await delay();
      const target = MOCK_USERS.find((u) => u.id === userId);
      if (!target) throw new Error('User not found');
      target.role = role;
      target.is_active = isActive;
      return { ...target };
    }
    return apiRequest<User>(`/users/${userId}/`, {
      method: 'PATCH',
      body: { role, is_active: isActive },
    });
  },

  async updateUser(userId: string, payload: Record<string, unknown>): Promise<User> {
    return apiRequest<User>(`/users/${userId}/`, { method: 'PATCH', body: payload });
  },

  async resetUserPassword(userId: string, password?: string): Promise<{
    user_id: string;
    temporary_password: string | null;
    must_change_password: boolean;
    detail: string;
  }> {
    return apiRequest(`/users/${userId}/reset-password/`, {
      method: 'POST',
      body: password ? { password } : {},
    });
  },

  async suspendUser(userId: string, reason: string): Promise<User> {
    return apiRequest<User>(`/users/${userId}/suspend/`, {
      method: 'POST',
      body: { reason },
    });
  },

  async reactivateUser(userId: string): Promise<User> {
    return apiRequest<User>(`/users/${userId}/reactivate/`, {
      method: 'POST',
    });
  },

  async getInstitutionalSettings(): Promise<InstitutionalSettingsItem> {
    return apiRequest<InstitutionalSettingsItem>('/admin/settings/');
  },

  async updateInstitutionalSettings(payload: Partial<InstitutionalSettingsItem>): Promise<InstitutionalSettingsItem> {
    return apiRequest<InstitutionalSettingsItem>('/admin/settings/', { method: 'PATCH', body: payload });
  },

  async resetUserMfa(userId: string): Promise<{
    user_id: string;
    email: string;
    full_name: string;
    mfa_enabled: boolean;
    mfa_secret: string;
    otpauth_uri: string;
  }> {
    if (USE_MOCK_API) {
      await delay();
      return {
        user_id: userId,
        email: 'staff@university.edu.ng',
        full_name: 'Staff Member',
        mfa_enabled: true,
        mfa_secret: 'JBSWY3DPEHPK3PXP',
        otpauth_uri: 'otpauth://totp/VeriTranscript:staff@university.edu.ng?secret=JBSWY3DPEHPK3PXP&issuer=VeriTranscript',
      };
    }
    return apiRequest(`/users/${userId}/reset-mfa/`, {
      method: 'POST',
    });
  },

  async listAuditEvents(params?: string | {
    event_type?: string;
    user?: string;
    target?: string;
    outcome?: string;
    date_from?: string;
    date_to?: string;
  }): Promise<AuditEvent[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_AUDIT_EVENTS];
    }
    if (typeof params === 'string') {
      const qs = params && params !== 'ALL' ? `?event_type=${encodeURIComponent(params)}` : '';
      return apiRequest<AuditEvent[]>(`/audit/${qs}`);
    }
    const qs = new URLSearchParams();
    if (params?.event_type && params.event_type !== 'ALL') qs.set('event_type', params.event_type);
    if (params?.user) qs.set('user', params.user);
    if (params?.target) qs.set('target', params.target);
    if (params?.outcome && params.outcome !== 'ALL') qs.set('outcome', params.outcome);
    if (params?.date_from) qs.set('date_from', params.date_from);
    if (params?.date_to) qs.set('date_to', params.date_to);
    const query = qs.toString();
    return apiRequest<AuditEvent[]>(`/audit/${query ? `?${query}` : ''}`);
  },

  async createUser(payload: {
    full_name: string;
    email?: string;
    personal_email: string;
    school_email?: string;
    role: UserRole;
    department?: string;
    faculty?: string;
    staff_id?: string;
    matric_number?: string;
    programme?: string;
    current_level?: number;
    admission_year?: number;
    is_active?: boolean;
    password?: string;
    generate_password?: boolean;
    must_change_password?: boolean;
    mfa_enabled?: boolean;
  }): Promise<User & { generated_password?: string; initial_password?: string; email_sent?: boolean; welcome_email_sent?: boolean; email_recipients?: string[]; email_warning?: string | null }> {
    if (USE_MOCK_API) {
      await delay();
      const initialPassword =
        payload.role === 'STUDENT'
          ? 'student'
          : payload.role === 'SUPER_ADMIN'
            ? payload.password || `MockAdmin!${Math.floor(1000 + Math.random() * 9000)}x`
            : `staff${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
      const created: User & { generated_password: string; initial_password: string; email_sent: boolean; email_warning: string } = {
        id: `usr-${Date.now()}`,
        ...payload,
        email: payload.personal_email,
        personal_email: payload.personal_email,
        school_email: payload.school_email || null,
        mfa_enabled: payload.mfa_enabled ?? payload.role !== 'STUDENT',
        is_active: payload.is_active ?? true,
        must_change_password: true,
        generated_password: initialPassword,
        initial_password: initialPassword,
        email_sent: false,
        email_warning: 'Account created in mock mode, so no welcome email was sent.',
      };
      MOCK_USERS.push(created);
      return created;
    }
    return apiRequest<User & { generated_password?: string; initial_password?: string; email_sent?: boolean; welcome_email_sent?: boolean; email_recipients?: string[]; email_warning?: string | null }>('/users/', { method: 'POST', body: payload });
  },

  /** PROPOSED (Team 3): GET /audit/integrity/ — latest hash-chain integrity sweep result. */
  async getIntegrity(): Promise<AuditIntegrityResult> {
    if (USE_MOCK_API) {
      await delay();
      return { ...MOCK_AUDIT_INTEGRITY };
    }
    return apiRequest<AuditIntegrityResult>('/audit/integrity/');
  },

  /** PROPOSED (Team 3): POST /audit/verify-chain/ — recompute H_i = SHA256(H_(i-1) || E_i) across the ledger. */
  async verifyChain(): Promise<AuditIntegrityResult> {
    if (USE_MOCK_API) {
      await delay(700);
      MOCK_AUDIT_INTEGRITY.checked_at = new Date().toISOString();
      return { ...MOCK_AUDIT_INTEGRITY };
    }
    return apiRequest<AuditIntegrityResult>('/audit/verify-chain/', { method: 'POST' });
  },
};

/** PROPOSED CONTRACTS (Team 2/3): secure recipient sharing of issued transcripts. */
export const shareService = {
  async listShares(): Promise<TranscriptShare[]> {
    if (USE_MOCK_API) {
      await delay();
      return MOCK_SHARES.map((s) => ({ ...s }));
    }
    return apiRequest<TranscriptShare[]>('/students/me/shares/');
  },

  async createShare(payload: {
    transcript_id: string;
    recipient_name: string;
    recipient_email: string;
    expires_at?: string;
  }): Promise<TranscriptShare> {
    if (USE_MOCK_API) {
      await delay();
      const t = MOCK_TRANSCRIPTS.find((x) => x.id === payload.transcript_id);
      const created: TranscriptShare = {
        id: `shr-${Date.now()}`,
        transcript_id: payload.transcript_id,
        transcript_ref: t?.reference_code || '',
        recipient_name: payload.recipient_name,
        recipient_email: payload.recipient_email,
        kind: 'DIRECT',
        status: 'ACTIVE',
        view_count: 0,
        expires_at: payload.expires_at || null,
        created_at: new Date().toISOString(),
      };
      MOCK_SHARES.unshift(created);
      return created;
    }
    return apiRequest<TranscriptShare>(`/transcripts/${payload.transcript_id}/shares/`, {
      method: 'POST',
      body: payload,
    });
  },

  async revokeShare(shareId: string): Promise<TranscriptShare> {
    if (USE_MOCK_API) {
      await delay();
      const s = MOCK_SHARES.find((x) => x.id === shareId);
      if (!s) throw new Error('Share not found');
      s.status = 'REVOKED';
      return { ...s };
    }
    return apiRequest<TranscriptShare>(`/shares/${shareId}/revoke/`, { method: 'POST' });
  },

  async listAccessEvents(): Promise<VerificationAccessEvent[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_ACCESS_EVENTS];
    }
    return apiRequest<VerificationAccessEvent[]>('/students/me/verification-access/');
  },
};

/**
 * PROPOSED CONTRACTS (Team 3): signing service status and operator checks.
 * The frontend never handles private keys; these endpoints return status only.
 */
export const signingService = {
  async getStatus(): Promise<SigningServiceStatus> {
    if (USE_MOCK_API) {
      await delay();
      return {
        ...MOCK_SIGNING_STATUS,
        queue_pending: MOCK_TRANSCRIPTS.filter((t) => t.status === 'APPROVED' || t.status === 'GENERATED').length,
      };
    }
    return apiRequest<SigningServiceStatus>('/signing/status/');
  },

  async runKeyTest(): Promise<{ ok: boolean; detail: string; checked_at: string }> {
    if (USE_MOCK_API) {
      await delay(600);
      return { ok: true, detail: 'Test signature created and validated against the institutional certificate chain.', checked_at: new Date().toISOString() };
    }
    return apiRequest('/signing/key-test/', { method: 'POST' });
  },

  async checkTimestampAuthority(): Promise<{ ok: boolean; detail: string; checked_at: string }> {
    if (USE_MOCK_API) {
      await delay(500);
      return { ok: true, detail: 'RFC 3161 time-stamp token received and verified.', checked_at: new Date().toISOString() };
    }
    return apiRequest('/signing/tsa-check/', { method: 'POST' });
  },

  async scheduleKeyRotation(reason: string): Promise<{ detail: string }> {
    if (USE_MOCK_API) {
      await delay(400);
      return { detail: 'Key rotation request recorded. A second authorised administrator must approve it.' };
    }
    return apiRequest('/signing/key-rotation/', { method: 'POST', body: { reason } });
  },
};

/**
 * Dual-control revocation workflow (Development Guide Section 12, steps 10–15):
 * Step 10: Authorised officer initiates revocation request with reason.
 * Step 11: Second authorised officer co-approves revocation.
 * Step 12: Transcript status becomes REVOKED and event is logged.
 */
export const revocationService = {
  async listRevocations(): Promise<RevocationRecord[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_REVOCATIONS];
    }
    return apiRequest<RevocationRecord[]>('/revocations/');
  },

  async initiateRevocation(transcriptId: string, reason: string, actorName: string): Promise<RevocationRecord> {
    if (USE_MOCK_API) {
      await delay();
      const target = MOCK_TRANSCRIPTS.find((t) => t.id === transcriptId);
      if (!target) throw new Error('Transcript record not found');
      target.revocation_pending = true;
      target.revocation_initiated_by = actorName;
      const created: RevocationRecord = {
        id: `rev-${Date.now()}`,
        transcript_id: target.id,
        transcript_ref: target.reference_code,
        student_name: target.student_name,
        matric_number: target.matric_number,
        version: target.version,
        reason,
        initiated_by: actorName,
        initiated_at: new Date().toISOString(),
        status: 'PENDING_SECOND_APPROVAL',
      };
      MOCK_REVOCATIONS.unshift(created);
      return created;
    }
    return apiRequest<RevocationRecord>(`/transcripts/${transcriptId}/revoke/initiate/`, {
      method: 'POST',
      body: { reason },
    });
  },

  async approveRevocation(revocationId: string, approverName: string): Promise<RevocationRecord> {
    if (USE_MOCK_API) {
      await delay();
      const rec = MOCK_REVOCATIONS.find((r) => r.id === revocationId);
      if (!rec) throw new Error('Revocation request not found');
      rec.status = 'REVOKED';
      rec.approved_by = approverName;
      rec.approved_at = new Date().toISOString();
      const trx = MOCK_TRANSCRIPTS.find((t) => t.id === rec.transcript_id);
      if (trx) {
        trx.status = 'REVOKED';
        trx.revocation_pending = false;
        trx.revocation_reason = rec.reason;
        trx.revoked_at = rec.approved_at;
        trx.updated_at = rec.approved_at;
      }
      return { ...rec };
    }
    return apiRequest<RevocationRecord>(`/revocations/${revocationId}/approve/`, {
      method: 'POST',
    });
  },
};

export const monitoringService = {
  async listSecurityAlerts(): Promise<SecurityAlert[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_SECURITY_ALERTS];
    }
    return apiRequest<SecurityAlert[]>('/admin/security-alerts/');
  },

  async getEvaluationMetrics(): Promise<EvaluationMetrics> {
    if (USE_MOCK_API) {
      await delay();
      return { ...MOCK_EVALUATION_METRICS };
    }
    return apiRequest<EvaluationMetrics>('/admin/evaluation-metrics/');
  },
};

export const notificationService = {
  async list(): Promise<{ unread_count: number; items: NotificationItem[] }> {
    return apiRequest('/notifications/');
  },
  async markRead(id: string): Promise<NotificationItem> {
    return apiRequest(`/notifications/${id}/read/`, { method: 'POST' });
  },
  async markAllRead(): Promise<{ unread_count: number }> {
    return apiRequest('/notifications/read-all/', { method: 'POST' });
  },
};

export const supportService = {
  async listTickets(): Promise<SupportTicketItem[]> {
    return apiRequest('/support/tickets/');
  },
  async getTicket(ticketId: string): Promise<SupportTicketItem> {
    return apiRequest(`/support/tickets/${ticketId}/`);
  },
  async createTicket(payload: { category: string; subject: string; description: string }): Promise<SupportTicketItem> {
    return apiRequest('/support/tickets/', { method: 'POST', body: payload });
  },
  async updateStatus(ticketId: string, status: string): Promise<SupportTicketItem> {
    return apiRequest(`/support/tickets/${ticketId}/`, { method: 'PATCH', body: { status } });
  },
  async reply(ticketId: string, message: string): Promise<SupportTicketItem> {
    return apiRequest(`/support/tickets/${ticketId}/reply/`, { method: 'POST', body: { message } });
  },
};
