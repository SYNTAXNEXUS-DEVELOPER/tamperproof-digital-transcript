import React from 'react';
import './ui.css';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, hint, icon }) => {
  return (
    <div className="vt-card vt-card-pad">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div className="stack-sm">
          <span className="label-md" style={{ color: 'var(--color-on-surface-variant)' }}>
            {label}
          </span>
          <span className="vt-stat-value">{value}</span>
          {hint && <span className="body-sm">{hint}</span>}
        </div>
        {icon && (
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--radius-default)',
              backgroundColor: 'var(--color-surface-low)',
              color: 'var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
};
