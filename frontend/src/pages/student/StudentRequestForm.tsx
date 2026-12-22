import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Info, Mail } from 'lucide-react';
import { DocumentScanIcon } from '../../motion';
import { PORTAL_CONFIG } from '../../config/portal';
import type { StudentProfile } from '../../types';

interface StudentRequestFormProps {
  profile: StudentProfile | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (payload: {
    recipient_name: string;
    recipient_organization: string;
    recipient_email: string;
    purpose: string;
    delivery_mode: 'DIGITAL' | 'OFFICIAL_PORTAL';
    recipient_reference?: string;
    declaration_accepted: boolean;
  }) => Promise<void>;
}

export const StudentRequestForm: React.FC<StudentRequestFormProps> = ({
  profile,
  submitting,
  onCancel,
  onSubmit,
}) => {
  const [purpose, setPurpose] = useState('Postgraduate Study Application');
  const [recipientOrg, setRecipientOrg] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'DIGITAL' | 'OFFICIAL_PORTAL'>('DIGITAL');
  const [authChecked, setAuthChecked] = useState(true);
  const [accurateChecked, setAccurateChecked] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!purpose.trim()) nextErrors.purpose = 'Purpose of request is required.';
    if (!recipientOrg.trim()) nextErrors.recipientOrg = 'Recipient institution or organization name is required.';
    if (!recipientEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      nextErrors.recipientEmail = 'Enter a valid recipient contact email address.';
    }
    if (!authChecked || !accurateChecked) {
      nextErrors.declaration = 'Both declarations must be confirmed before submission.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      recipient_name: 'Admissions / Verification Desk',
      recipient_organization: recipientOrg.trim(),
      recipient_email: recipientEmail.trim(),
      purpose,
      delivery_mode: deliveryMode,
      recipient_reference: referenceNo.trim() || undefined,
      declaration_accepted: true,
    });
  };

  const readOnlyBoxStyle: React.CSSProperties = {
    padding: '10px 14px',
    borderRadius: 10,
    backgroundColor: '#f6efe5',
    border: '1px solid #e6d8c5',
  };

  return (
    <div className="stack-lg">
      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <DocumentScanIcon size={13} />
          <span>New Application • Official Transcript Request</span>
        </span>
        <h1 className="pt-serif-title">Request New Digital Transcript</h1>
        <p className="pt-hero-desc">
          Submit a formal request to generate, certify, and digitally sign your official academic transcript.
        </p>

        {/* 3-Step Indicator */}
        <div className="row-center" style={{ gap: 12, marginTop: 8, fontSize: 12.5, fontWeight: 700 }}>
          <span style={{ color: '#6d4120' }}>✓ 1. Student Information</span>
          <span style={{ color: '#cbb7a1' }}>———</span>
          <span style={{ color: '#23150b' }}>2. Recipient &amp; Purpose</span>
          <span style={{ color: '#cbb7a1' }}>———</span>
          <span style={{ color: '#8b7a6b' }}>○ 3. Review &amp; Submit</span>
        </div>
      </header>

      <div className="pt-split-main">
        {/* Left: Request Form */}
        <form onSubmit={handleSubmit} className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm" style={{ color: '#23150b' }}>
            Transcript Request Form
          </h2>

          <div style={{ fontWeight: 700, fontSize: 13 }}>Verified Applicant Details</div>
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-span-6" style={readOnlyBoxStyle}>
              <div className="pt-kv-key">Student Name</div>
              <div className="pt-kv-val">{profile?.full_name || 'Samuel E. Okon'}</div>
            </div>
            <div className="col-span-6" style={readOnlyBoxStyle}>
              <div className="pt-kv-key">Matric Number</div>
              <div className="pt-kv-val mono">{profile?.matric_number || 'MAT/2021/0412'}</div>
            </div>
            <div className="col-span-6" style={readOnlyBoxStyle}>
              <div className="pt-kv-key">Program</div>
              <div className="pt-kv-val">{profile?.programme || 'B.Sc. Software Engineering'}</div>
            </div>
            <div className="col-span-6" style={readOnlyBoxStyle}>
              <div className="pt-kv-key">Faculty</div>
              <div className="pt-kv-val">{profile?.faculty || 'Faculty of Engineering & Technology'}</div>
            </div>
            <div className="col-span-12" style={readOnlyBoxStyle}>
              <div className="pt-kv-key">Status</div>
              <div style={{ color: '#166534', fontWeight: 700, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Check size={14} /> Academic Records Verified • Eligible for Digital Transcript
              </div>
            </div>
          </div>

          <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>
            Transcript Details &amp; Delivery
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-purpose">
              Purpose of Request <span style={{ color: '#dc2626' }} aria-hidden="true">*</span>
            </label>
            <select
              id="req-purpose"
              required
              className="vt-select"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            >
              <option value="Postgraduate Study Application">Postgraduate Study Application</option>
              <option value="Employment Verification">Employment Verification</option>
              <option value="Scholarship Application">Scholarship Application</option>
              <option value="Credential Evaluation (WES / International)">Credential Evaluation (WES / International)</option>
            </select>
            {errors.purpose && <span className="vt-field-error">{errors.purpose}</span>}
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-format">Transcript Format</label>
            <select id="req-format" className="vt-select" disabled value="PADES">
              <option value="PADES">Official Digital Transcript (Digitally Signed PDF with QR Code)</option>
            </select>
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-org">
              Recipient Institution / Organization Name <span style={{ color: '#dc2626' }} aria-hidden="true">*</span>
            </label>
            <input
              id="req-org"
              type="text"
              required
              className={`vt-input ${errors.recipientOrg ? 'vt-input-error' : ''}`}
              placeholder="e.g. University of Edinburgh (Postgraduate Admissions)"
              value={recipientOrg}
              onChange={(e) => {
                setRecipientOrg(e.target.value);
                if (errors.recipientOrg) setErrors((prev) => ({ ...prev, recipientOrg: '' }));
              }}
            />
            {errors.recipientOrg && <span className="vt-field-error">{errors.recipientOrg}</span>}
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-email">
              Recipient Contact / Admissions Email <span style={{ color: '#dc2626' }} aria-hidden="true">*</span>
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Mail size={15} style={{ position: 'absolute', left: 12, color: '#7d6b5d' }} />
              <input
                id="req-email"
                type="email"
                required
                className={`vt-input ${errors.recipientEmail ? 'vt-input-error' : ''}`}
                style={{ paddingLeft: 36 }}
                placeholder="admissions.postgrad@ed.ac.uk"
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  if (errors.recipientEmail) setErrors((prev) => ({ ...prev, recipientEmail: '' }));
                }}
              />
            </div>
            {errors.recipientEmail && <span className="vt-field-error">{errors.recipientEmail}</span>}
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-ref">
              Reference / Application Number <span style={{ color: '#7c6a5a', fontWeight: 500, fontSize: '0.88em' }}>(Optional)</span>
            </label>
            <input
              id="req-ref"
              type="text"
              className="vt-input"
              placeholder="Application Ref: PG-2027-88402"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
            />
          </div>

          <div className="vt-field">
            <label className="vt-label" htmlFor="req-method">
              Delivery Method <span style={{ color: '#dc2626' }} aria-hidden="true">*</span>
            </label>
            <select
              id="req-method"
              required
              className="vt-select"
              value={deliveryMode}
              onChange={(e) => setDeliveryMode(e.target.value as 'DIGITAL' | 'OFFICIAL_PORTAL')}
            >
              <option value="DIGITAL">Secure Direct Email &amp; Digital Transcript Portal Link</option>
              <option value="OFFICIAL_PORTAL">Official Institutional Registry Dispatch</option>
            </select>
          </div>

          <div className="stack-sm" style={{ paddingTop: 4 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Declaration &amp; Authorization</div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                required
                checked={authChecked}
                onChange={(e) => setAuthChecked(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                I authorize the University Academic Registry to generate, digitally sign, and issue my academic transcript with a verifiable QR code.
              </span>
            </label>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                required
                checked={accurateChecked}
                onChange={(e) => setAccurateChecked(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>I confirm that the recipient information provided above is accurate.</span>
            </label>
          </div>

          <div className="row-between" style={{ paddingTop: 8 }}>
            <button type="button" className="pt-btn-cream" onClick={onCancel}>
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </button>
            <button
              type="submit"
              className="pt-btn-bronze"
              disabled={submitting || !authChecked || !accurateChecked}
            >
              <span>{submitting ? 'Submitting…' : 'Submit Application'}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </form>

        {/* Right: Application Summary & Guidelines */}
        <div>
          <div className="pt-section-label">Application Summary &amp; Guidelines</div>
          <div className="pt-panel stack-md">
            <div style={{ fontWeight: 700, fontSize: 15 }}>Request Overview</div>

            <div className="pt-kv-list">
              <div className="pt-kv-item">
                <span className="pt-kv-key">Document Type</span>
                <span className="pt-kv-val">Official Undergraduate Transcript</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Digital Service Fee</span>
                <span className="pt-kv-val">{PORTAL_CONFIG.digitalFeeLabel}</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Digital Security</span>
                <span className="pt-kv-val">Official University Seal &amp; QR Code</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Embedded Security</span>
                <span className="pt-kv-val">Unique Verification QR Code</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Estimated Processing</span>
                <span className="pt-kv-val">{PORTAL_CONFIG.processingTime}</span>
              </div>
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 12,
                backgroundColor: '#f8f0e3',
                border: '1px solid #e6d3b8',
                fontSize: 12,
                lineHeight: '18px',
                color: '#4a3728',
                display: 'flex',
                gap: 10,
              }}
            >
              <Info size={16} style={{ color: '#8b572a', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Notice</strong>
                <br />
                This transcript will be digitally signed by the University signing authority. Once issued, a secure verification link can be shared directly with the recipient.
              </div>
            </div>

            <div style={{ fontSize: 12, color: '#5c5046' }}>
              <strong style={{ color: '#23150b' }}>Need Help</strong>
              <br />
              Questions? Contact Registry at{' '}
              <a href={`mailto:${PORTAL_CONFIG.registryEmail}`} style={{ color: '#6d4120', fontWeight: 700 }}>
                {PORTAL_CONFIG.registryEmail}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
