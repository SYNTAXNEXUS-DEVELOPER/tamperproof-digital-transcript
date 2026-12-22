import React from 'react';
import './ui.css';

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  mono?: boolean;
  hideOptionalTag?: boolean;
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  error,
  hint,
  mono = false,
  hideOptionalTag = false,
  id,
  className = '',
  required,
  ...rest
}) => {
  const inputId = id || `field-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="vt-field">
      <label className="vt-label" htmlFor={inputId}>
        {label}
        {required ? (
          <span style={{ color: '#dc2626', marginLeft: 3 }} aria-hidden="true">*</span>
        ) : !hideOptionalTag ? (
          <span style={{ color: '#7c6a5a', fontWeight: 500, fontSize: '0.88em', marginLeft: 4 }}>
            (Optional)
          </span>
        ) : null}
      </label>
      <input
        id={inputId}
        required={required}
        className={`vt-input ${mono ? 'mono' : ''} ${error ? 'vt-input-error' : ''} ${className}`.trim()}
        {...rest}
      />
      {error && <span className="vt-field-error">{error}</span>}
      {!error && hint && <span className="vt-field-hint">{hint}</span>}
    </div>
  );
};
