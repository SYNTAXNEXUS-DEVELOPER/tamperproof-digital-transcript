import React from 'react';
import { X } from 'lucide-react';
import './ui.css';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: 'md' | 'lg';
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  title,
  onClose,
  size = 'md',
  children,
}) => {
  if (!open) return null;

  return (
    <div className="vt-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`vt-modal ${size === 'lg' ? 'vt-modal-lg' : ''}`}>
        <div className="vt-card-header">
          <h3 className="headline-sm">{title}</h3>
          <button
            type="button"
            className="vt-btn vt-btn-ghost vt-btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="vt-card-body">{children}</div>
      </div>
    </div>
  );
};
