import React from 'react';
import type { StatusTone } from '../../utils/format';
import './ui.css';

interface StatusPillProps {
  tone?: StatusTone;
  dot?: boolean;
  children: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  tone = 'neutral',
  dot = true,
  children,
}) => {
  return (
    <span className={`vt-pill vt-pill-${tone}`}>
      {dot && <span className="vt-pill-dot" aria-hidden="true" />}
      {children}
    </span>
  );
};
