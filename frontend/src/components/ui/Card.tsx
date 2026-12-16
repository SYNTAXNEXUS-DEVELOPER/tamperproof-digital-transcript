import React from 'react';
import './ui.css';

interface CardProps {
  title?: React.ReactNode;
  subtitle?: string;
  action?: React.ReactNode;
  interactive?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  action,
  interactive = false,
  className = '',
  children,
}) => {
  return (
    <section
      className={`vt-card ${interactive ? 'vt-card-interactive' : ''} ${className}`.trim()}
    >
      {(title || action) && (
        <div className="vt-card-header">
          <div>
            {title && <h2 className="title-md">{title}</h2>}
            {subtitle && <p className="body-sm" style={{ marginTop: 2 }}>{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="vt-card-body">{children}</div>
    </section>
  );
};
