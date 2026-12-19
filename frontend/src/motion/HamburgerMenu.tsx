import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { duration, ease } from './tokens';

/* ------------------------------------------------------------------ */
/* Three-line futuristic hamburger (100% / 100% / 70% -> symmetric X) */
/* ------------------------------------------------------------------ */

interface HamburgerButtonProps {
  open: boolean;
  onToggle: () => void;
  className?: string;
  ariaLabel?: string;
  controlsId?: string;
}

export const HamburgerButton: React.FC<HamburgerButtonProps> = ({
  open,
  onToggle,
  className = '',
  ariaLabel = 'Toggle navigation menu',
  controlsId,
}) => {
  const morph = { duration: 0.48, ease: ease.inOut };

  return (
    <button
      type="button"
      className={`mx-menu-toggle ${className}`.trim()}
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-expanded={open}
      aria-controls={controlsId}
    >
      <span className="mx-burger" aria-hidden="true">
        <motion.span
          className="mx-burger-line"
          initial={false}
          animate={{
            y: open ? 7 : 0,
            rotate: open ? 45 : 0,
          }}
          transition={morph}
        />
        <motion.span
          className="mx-burger-line"
          initial={false}
          animate={{
            opacity: open ? 0 : 1,
            scaleX: open ? 0.2 : 1,
          }}
          transition={{ duration: 0.26, ease: ease.inOut }}
        />
        <motion.span
          className="mx-burger-line"
          initial={false}
          animate={{
            y: open ? -7 : 0,
            x: open ? 0 : -3.3,
            scaleX: open ? 1 : 0.7,
            rotate: open ? -45 : 0,
          }}
          transition={morph}
        />
      </span>
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* Cinematic full-viewport navigation drawer / overlay                */
/* ------------------------------------------------------------------ */

export interface NavOverlayItem {
  id: string;
  label: string;
  to?: string;
  href?: string;
  active?: boolean;
  onClick?: () => void;
}

interface NavOverlayProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  items: NavOverlayItem[];
  footer?: React.ReactNode;
  id?: string;
}

export const NavOverlay: React.FC<NavOverlayProps> = ({
  open,
  onClose,
  title = 'Navigation',
  items,
  footer,
  id,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          id={id}
          className="mx-nav-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: ease.out }}
        >
          {/* Circular radial expansion from hamburger origin */}
          <motion.div
            className="mx-nav-curtain"
            initial={{ clipPath: 'circle(0% at calc(100% - 44px) 42px)' }}
            animate={{ clipPath: 'circle(155% at calc(100% - 44px) 42px)' }}
            exit={{ clipPath: 'circle(0% at calc(100% - 44px) 42px)' }}
            transition={{ duration: 0.78, ease: ease.inOut }}
          />
          <motion.div
            className="mx-nav-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, delay: 0.15, ease: ease.out }}
          />

          <div className="mx-nav-scroll" onClick={(e) => e.stopPropagation()}>
            <motion.div
              className="mx-nav-kicker"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.45, delay: 0.18, ease: ease.out }}
            >
              {title}
            </motion.div>

            <ul className="mx-nav-list">
              {items.map((item, idx) => {
                const indexText = String(idx + 1).padStart(2, '0');
                const delay = 0.22 + idx * 0.065;
                const inner = (
                  <>
                    <span className="mx-nav-index">{indexText}</span>
                    <span className="mx-nav-mask">
                      <motion.span
                        className="mx-nav-label"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        exit={{ y: '-40%', opacity: 0 }}
                        transition={{ duration: 0.55, delay, ease: ease.out }}
                      >
                        {item.label}
                      </motion.span>
                    </span>
                    {item.active && (
                      <motion.span
                        className="mx-nav-active-dot"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.4, delay: delay + 0.15, ease: ease.back }}
                        aria-hidden="true"
                      />
                    )}
                  </>
                );

                return (
                  <li key={item.id} className="mx-nav-li">
                    {item.to ? (
                      <Link
                        to={item.to}
                        className="mx-nav-link"
                        aria-current={item.active ? 'page' : undefined}
                        onClick={() => {
                          item.onClick?.();
                          onClose();
                        }}
                      >
                        {inner}
                      </Link>
                    ) : item.href ? (
                      <a
                        href={item.href}
                        className="mx-nav-link"
                        onClick={() => {
                          item.onClick?.();
                          onClose();
                        }}
                      >
                        {inner}
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="mx-nav-link"
                        aria-current={item.active ? 'page' : undefined}
                        onClick={() => {
                          item.onClick?.();
                          onClose();
                        }}
                      >
                        {inner}
                      </button>
                    )}
                    <motion.span
                      className="mx-nav-rule"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      exit={{ scaleX: 0 }}
                      transition={{ duration: 0.55, delay: delay + 0.08, ease: ease.out }}
                      aria-hidden="true"
                    />
                  </li>
                );
              })}
            </ul>

            {footer && (
              <motion.div
                className="mx-nav-footer"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{
                  duration: duration.slow,
                  delay: 0.28 + items.length * 0.06,
                  ease: ease.out,
                }}
              >
                {footer}
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
