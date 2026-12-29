import React from 'react';
import { Loader2 } from 'lucide-react';
import './ui.css';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'teal' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}) => {
  return (
    <button
      className={`vt-btn vt-btn-${variant} ${size === 'sm' ? 'vt-btn-sm' : ''} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <span className="mx-btn-stack">
        <span>
          {loading && <Loader2 size={14} className="mx-spinner" aria-hidden="true" />}
          {children}
        </span>
      </span>
    </button>
  );
};
