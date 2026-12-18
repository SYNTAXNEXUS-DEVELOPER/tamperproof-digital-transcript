import React from 'react';
import { motion } from 'motion/react';
import { ease } from './tokens';

interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Shield + drawn checkmark for official verification, trust registry, and approvals.
 */
export const ShieldSealIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <motion.path
      d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
      initial={{ pathLength: 0.4, opacity: 0.6 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.75, ease: ease.out }}
    />
    <motion.path
      d="m9 12 2 2 4-4"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.5, delay: 0.25, ease: ease.out }}
    />
  </motion.svg>
);

/**
 * Document with subtle scanning beam for transcript processing & issuance.
 */
export const DocumentScanIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <motion.line
      x1="8"
      y1="13"
      x2="16"
      y2="13"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.55, delay: 0.15, ease: ease.out }}
    />
    <motion.line
      x1="8"
      y1="17"
      x2="13"
      y2="17"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.5, delay: 0.3, ease: ease.out }}
    />
  </motion.svg>
);

/**
 * Security lock with shackle settle for auth, recovery & cryptographic signing.
 */
export const LockSecurityIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <motion.path
      d="M7 11V7a5 5 0 0 1 10 0v4"
      initial={{ y: -2 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6, ease: ease.out }}
    />
    <circle cx="12" cy="16" r="1" fill="currentColor" />
  </motion.svg>
);

/**
 * Cryptographic fingerprint / key-anchor icon for PKI & trust registry.
 */
export const KeyAnchorIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <motion.circle
      cx="7.5"
      cy="15.5"
      r="4.5"
      initial={{ scale: 0.75, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.5, ease: ease.out }}
    />
    <motion.path
      d="m21 2-9.6 9.6"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.55, delay: 0.15, ease: ease.out }}
    />
    <path d="m15.5 7.5 3 3L22 7l-3-3" />
  </motion.svg>
);

/**
 * Certificate seal / award ribbon for academic records & graduation credentials.
 */
export const CertificateSealIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <motion.circle
      cx="12"
      cy="8"
      r="6"
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.55, ease: ease.out }}
    />
    <motion.path
      d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.6, delay: 0.18, ease: ease.out }}
    />
  </motion.svg>
);

/**
 * Ledger / audit trail icon for Auditor dashboard.
 */
export const LedgerAuditIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <motion.line
      x1="8"
      y1="8"
      x2="16"
      y2="8"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.4, delay: 0.1, ease: ease.out }}
    />
    <motion.line
      x1="8"
      y1="12"
      x2="16"
      y2="12"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.4, delay: 0.22, ease: ease.out }}
    />
    <motion.line
      x1="8"
      y1="16"
      x2="13"
      y2="16"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.4, delay: 0.34, ease: ease.out }}
    />
  </motion.svg>
);

/**
 * Animated analytics bar chart icon for metrics & GPA summaries.
 */
export const AnalyticsChartIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <path d="M3 3v18h18" />
    <motion.line
      x1="9"
      y1="17"
      x2="9"
      y2="11"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.45, delay: 0.1, ease: ease.out }}
    />
    <motion.line
      x1="14"
      y1="17"
      x2="14"
      y2="7"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.45, delay: 0.22, ease: ease.out }}
    />
    <motion.line
      x1="19"
      y1="17"
      x2="19"
      y2="13"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.45, delay: 0.34, ease: ease.out }}
    />
  </motion.svg>
);

/**
 * Security alert icon for invalid / tampered verification notices.
 */
export const AlertShieldIcon: React.FC<IconProps> = ({ size = 14, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <motion.line
      x1="12"
      y1="8"
      x2="12"
      y2="13"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.4, delay: 0.15, ease: ease.out }}
    />
    <circle cx="12" cy="16.5" r="0.7" fill="currentColor" />
  </motion.svg>
);

/**
 * Animated notification bell with subtle ring when unread items exist.
 */
export const NotificationBellIcon: React.FC<IconProps & { active?: boolean }> = ({
  size = 15,
  active = false,
  className = '',
  style,
}) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={{ transformOrigin: '50% 4px', ...style }}
    animate={active ? { rotate: [0, -10, 10, -6, 4, 0] } : undefined}
    transition={active ? { duration: 0.9, delay: 0.4, ease: ease.out } : undefined}
    aria-hidden="true"
  >
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </motion.svg>
);

/**
 * Drawn verification checkmark for success states.
 */
export const StatusCheckIcon: React.FC<IconProps> = ({ size = 18, className = '', style }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mx-icon ${className}`.trim()}
    style={style}
    aria-hidden="true"
  >
    <motion.circle
      cx="12"
      cy="12"
      r="10"
      initial={{ pathLength: 0, opacity: 0.4 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.5, ease: ease.out }}
    />
    <motion.path
      d="m9 12 2 2 4-4"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.4, delay: 0.25, ease: ease.out }}
    />
  </motion.svg>
);
