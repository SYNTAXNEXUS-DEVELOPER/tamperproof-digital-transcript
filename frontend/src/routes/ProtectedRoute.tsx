import React from 'react';
import { Navigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { ShieldSealIcon } from '../motion';
import type { UserRole } from '../types';
import { getRoleHomePath } from '../utils/format';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-session-loader" role="status" aria-live="polite">
        <motion.div
          className="vpp-emblem"
          animate={{ scale: [0.96, 1.03, 0.96] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ShieldSealIcon size={28} />
        </motion.div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, color: '#23150b' }}>
            Verifying Institutional Session
          </div>
          <p className="body-sm" style={{ marginTop: 4 }}>
            Checking cryptographic credentials…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <>{children}</>;
};
