import { apiDownloadBlob, apiRequest, USE_MOCK_API } from './client';
import {
  MOCK_AUDIT_EVENTS,
  MOCK_COURSES,
  MOCK_RESULTS,
  MOCK_SESSIONS,
  MOCK_STUDENTS,
  MOCK_SYSTEM_OVERVIEW,
  MOCK_TRANSCRIPTS,
  MOCK_USERS,
} from './mockData';
import type {
  AcademicSession,
  AuditEvent,
  Course,
  LoginResponse,
  StudentProfile,
  StudentResult,
  SystemOverview,
  TranscriptRequest,
  User,
  UserRole,
  VerificationResult,
} from '../types';

function delay(ms = 220) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const authService = {
  async login(email: string, password: string): Promise<LoginResponse> {
    if (USE_MOCK_API) {
      await delay();
      const user = MOCK_USERS.find((u) => u.email.toLowerCase() === email.toLowerCase()) || MOCK_USERS[4];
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
      body: { email, password },
      skipAuth: true,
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
      const token = localStorage.getItem('vt_access_token') || '';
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
      return MOCK_STUDENTS[0];
    }
    return apiRequest<StudentProfile>('/students/me/profile/');
  },
};

export const academicsService = {
  async listSessions(): Promise<AcademicSession[]> {
    if (USE_MOCK_API) {
      await delay();
      return MOCK_SESSIONS;
    }
    return apiRequest<AcademicSession[]>('/academics/sessions/');
  },

  async listCourses(): Promise<Course[]> {
    if (USE_MOCK_API) {
      await delay();
      return MOCK_COURSES;
    }
    return apiRequest<Course[]>('/academics/courses/');
  },

  async listResults(studentId?: string): Promise<StudentResult[]> {
    if (USE_MOCK_API) {
      await delay();
      return studentId ? MOCK_RESULTS.filter((r) => r.student_id === studentId) : MOCK_RESULTS;
    }
    const path = studentId ? `/results/${studentId}/` : '/results/';
    return apiRequest<StudentResult[]>(path);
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
  }): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const created: TranscriptRequest = {
        id: `trx-${Date.now()}`,
        reference_code: `TRX-2026-00${MOCK_TRANSCRIPTS.length + 1}`,
        student_id: 'stu-001',
        matric_number: 'CSC/2022/0418',
        student_name: 'Tunde Balogun',
        programme: 'B.Sc. Computer Science',
        department: 'Computer Science',
        ...payload,
        status: 'SUBMITTED',
        version: 1,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        cgpa: 4.42,
        gpa_scale: 5.0,
      };
      MOCK_TRANSCRIPTS.unshift(created);
      return created;
    }
    return apiRequest<TranscriptRequest>('/transcripts/request/', {
      method: 'POST',
      body: payload,
    });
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

  async approve(id: string): Promise<TranscriptRequest> {
    if (USE_MOCK_API) {
      await delay();
      const item = MOCK_TRANSCRIPTS.find((t) => t.id === id);
      if (!item) throw new Error('Transcript not found');
      item.status = 'APPROVED';
      item.updated_at = new Date().toISOString();
      return { ...item };
    }
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/approve/`, { method: 'POST' });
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

  async replace(id: string): Promise<TranscriptRequest> {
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
    return apiRequest<TranscriptRequest>(`/transcripts/${id}/replace/`, { method: 'POST' });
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

export const verificationService = {
  async verifyById(verificationId: string): Promise<VerificationResult> {
    if (USE_MOCK_API) {
      await delay();
      const trimmed = verificationId.trim();
      const match =
        MOCK_TRANSCRIPTS.find((t) => t.verification_id === trimmed) ||
        (trimmed === '8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11' ? MOCK_TRANSCRIPTS[0] : undefined);

      if (trimmed.toLowerCase().includes('tamper') || trimmed.toLowerCase().includes('invalid')) {
        return {
          status: 'INVALID',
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

      if (!match) {
        return {
          status: 'NOT_FOUND',
          verification_id: trimmed,
          message: 'No transcript record matches the provided Verification ID in the institutional registry.',
        };
      }
      if (match.status === 'REVOKED') {
        return {
          status: 'REVOKED',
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
          signature_valid: false,
          document_hash_match: false,
          message: 'This transcript was previously issued and has been officially revoked.',
        };
      }
      if (match.status !== 'ISSUED') {
        return {
          status: 'PENDING',
          verification_id: match.verification_id,
          transcript_ref: match.reference_code,
          message: 'A record exists but has not completed official issuance.',
        };
      }
      return {
        status: 'VALID',
        verification_id: match.verification_id,
        transcript_ref: match.reference_code,
        institution: 'University Academic Registry',
        student_name: match.student_name,
        matric_number: match.matric_number,
        programme: match.programme,
        faculty: 'Faculty of Engineering & Technology',
        department: match.department,
        award_class: 'First Class Honours',
        graduation_date: '2026-11-18T00:00:00Z',
        issued_at: match.issued_at,
        signature_valid: true,
        document_hash_match: true,
        certificate_issuer: 'University Academic Registry CA (Authorized)',
        message: 'This document has been cryptographically validated against the university registry and is genuine and unaltered.',
      };
    }
    return apiRequest<VerificationResult>(`/verify/${encodeURIComponent(verificationId.trim())}/`, {
      skipAuth: true,
    });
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
    return apiRequest<VerificationResult>('/verify/document/', {
      method: 'POST',
      body: formData,
      skipAuth: true,
    });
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

  async listUsers(): Promise<User[]> {
    if (USE_MOCK_API) {
      await delay();
      return [...MOCK_USERS];
    }
    return apiRequest<User[]>('/users/');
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

  async listAuditEvents(eventType?: string): Promise<AuditEvent[]> {
    if (USE_MOCK_API) {
      await delay();
      if (!eventType || eventType === 'ALL') return [...MOCK_AUDIT_EVENTS];
      return MOCK_AUDIT_EVENTS.filter((e) => e.event_type === eventType);
    }
    const qs = eventType && eventType !== 'ALL' ? `?event_type=${encodeURIComponent(eventType)}` : '';
    return apiRequest<AuditEvent[]>(`/audit/${qs}`);
  },
};
