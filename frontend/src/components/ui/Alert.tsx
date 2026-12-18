import React from 'react';
import { AlertCircle, Info, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { StatusCheckIcon, ease } from '../../motion';
import './ui.css';

interface AlertProps {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
}

export const Alert: React.FC<AlertProps> = ({ tone = 'info', title, children }) => {
  return (
    <motion.div
      className={`vt-alert vt-alert-${tone} ${tone === 'error' ? 'mx-shake' : ''}`}
      role="status"
      initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.35, ease: ease.out }}
    >
      {tone === 'success' ? (
        <StatusCheckIcon size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      ) : tone === 'warning' ? (
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      ) : tone === 'error' ? (
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      ) : (
        <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      )}
      <div>
        {title && <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>}
        <div>{children}</div>
      </div>
    </motion.div>
  );
};
