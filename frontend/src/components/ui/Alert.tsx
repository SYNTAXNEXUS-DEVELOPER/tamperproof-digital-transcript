import React from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import './ui.css';

interface AlertProps {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
}

export const Alert: React.FC<AlertProps> = ({ tone = 'info', title, children }) => {
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? ShieldAlert
        : tone === 'error'
          ? AlertCircle
          : Info;

  return (
    <div className={`vt-alert vt-alert-${tone}`} role="status">
      <Icon size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        {title && <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
};
