/**
 * Institution display settings used across the UI.
 * Confirm these values with the Academic Registry before production.
 */
export const PORTAL_CONFIG = {
  institutionName: 'University of Science and Technology',
  registryEmail: 'registrar@university.edu.ng',
  registrarName: 'Dr. Evelyn Amadi',
  registrarTitle: 'Registrar',
  processingTime: '2–3 business days',
  digitalFeeLabel: '₦0.00 (Standard digital copy)',
  publicVerifyBaseUrl: typeof window !== 'undefined' ? `${window.location.origin}/verify` : '/verify',
};
