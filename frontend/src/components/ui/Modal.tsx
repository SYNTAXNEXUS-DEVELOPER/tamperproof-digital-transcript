import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { backdropVariants, dialogVariants } from '../../motion';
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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="vt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
        >
          <motion.div
            className={`vt-modal ${size === 'lg' ? 'vt-modal-lg' : ''}`}
            variants={dialogVariants}
            data-rv-skip="true"
            onClick={(e) => e.stopPropagation()}
          >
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
