import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { Check, FileSearch } from 'lucide-react';
import {
  revealVariants,
  staggerContainer,
  staggerItem,
  tabStageVariants,
  type RevealDirection,
} from './variants';
import { duration, ease, stagger } from './tokens';

/* ------------------------------------------------------------------ */
/* Scroll-triggered section & stagger helpers                         */
/* ------------------------------------------------------------------ */

interface MotionRevealProps {
  direction?: RevealDirection;
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const MotionReveal: React.FC<MotionRevealProps> = ({
  direction = 'up',
  delay = 0,
  className,
  style,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.12 });

  return (
    <motion.div
      ref={ref}
      className={className}
      style={style}
      variants={revealVariants(direction, delay)}
      initial="hidden"
      animate={inView ? 'visible' : 'hidden'}
    >
      {children}
    </motion.div>
  );
};

interface MotionStaggerProps {
  gap?: number;
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const MotionStagger: React.FC<MotionStaggerProps> = ({
  gap = stagger.base,
  delay = 0,
  className,
  style,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.08 });

  return (
    <motion.div
      ref={ref}
      className={className}
      style={style}
      variants={staggerContainer(gap, delay)}
      initial="hidden"
      animate={inView ? 'visible' : 'hidden'}
    >
      {children}
    </motion.div>
  );
};

export const MotionItem: React.FC<{
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ className, style, children }) => (
  <motion.div className={className} style={style} variants={staggerItem}>
    {children}
  </motion.div>
);

/* ------------------------------------------------------------------ */
/* Directional tab stage for in-dashboard views                       */
/* ------------------------------------------------------------------ */

interface TabStageProps {
  activeKey: string;
  order?: string[];
  children: React.ReactNode;
}

export const TabStage: React.FC<TabStageProps> = ({ activeKey, order, children }) => {
  const prevKeyRef = useRef(activeKey);
  const dirRef = useRef(1);

  if (prevKeyRef.current !== activeKey) {
    if (order && order.length > 0) {
      const prevIdx = order.indexOf(prevKeyRef.current);
      const nextIdx = order.indexOf(activeKey);
      dirRef.current = prevIdx >= 0 && nextIdx >= 0 ? (nextIdx >= prevIdx ? 1 : -1) : 1;
    } else {
      dirRef.current = 1;
    }
    prevKeyRef.current = activeKey;
  }

  return (
    <AnimatePresence mode="wait" custom={dirRef.current} initial={false}>
      <motion.div
        key={activeKey}
        custom={dirRef.current}
        variants={tabStageVariants}
        initial="initial"
        animate="enter"
        exit="exit"
        style={{ display: 'flex', flexDirection: 'column', gap: 'inherit' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

/* ------------------------------------------------------------------ */
/* Processing stage overlay (PDF verification / Transcript issuance)  */
/* ------------------------------------------------------------------ */

interface ProcessingStageProps {
  active: boolean;
  title?: string;
  steps?: string[];
}

const DEFAULT_STEPS = [
  'Reading document structure & metadata',
  'Computing SHA-256 cryptographic digest',
  'Validating institutional PAdES signature',
];

export const ProcessingStage: React.FC<ProcessingStageProps> = ({
  active,
  title = 'Verifying Cryptographic Integrity',
  steps = DEFAULT_STEPS,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!active) {
      setStepIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 650);
    return () => window.clearInterval(id);
  }, [active, steps.length]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className="mx-processing"
          initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
          animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.base, ease: ease.out }}
          role="status"
          aria-live="polite"
        >
          <motion.div
            className="mx-processing-inner"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: duration.base, ease: ease.out }}
          >
            <div className="vpp-emblem" style={{ marginBottom: 0 }}>
              <motion.svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <motion.line
                  x1="6"
                  y1="10"
                  x2="18"
                  y2="10"
                  stroke="#b45309"
                  strokeWidth="2"
                  animate={{ y1: [7, 16, 7], y2: [7, 16, 7] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                />
              </motion.svg>
            </div>

            <div className="mx-processing-title">{title}</div>

            <div className="mx-progress-track" style={{ width: '100%' }}>
              <motion.div
                className="mx-progress-fill"
                initial={{ scaleX: 0.15 }}
                animate={{ scaleX: Math.min(0.92, (stepIdx + 1) / steps.length) }}
                transition={{ duration: 0.55, ease: ease.out }}
              />
            </div>

            <ul className="mx-steps">
              {steps.map((label, i) => {
                const state = i < stepIdx ? 'done' : i === stepIdx ? 'active' : 'pending';
                return (
                  <li key={label} className="mx-step" data-state={state}>
                    <span className="mx-step-dot">
                      {state === 'done' ? (
                        <Check size={11} />
                      ) : state === 'active' ? (
                        <motion.span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: 'currentColor',
                          }}
                          animate={{ scale: [0.8, 1.25, 0.8] }}
                          transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                        />
                      ) : null}
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ------------------------------------------------------------------ */
/* Skeleton & Empty State                                             */
/* ------------------------------------------------------------------ */

export const SkeletonBlock: React.FC<{
  height?: number | string;
  width?: number | string;
  radius?: number | string;
  style?: React.CSSProperties;
}> = ({ height = 16, width = '100%', radius = 8, style }) => (
  <div
    className="mx-skeleton"
    style={{ height, width, borderRadius: radius, ...style }}
    aria-hidden="true"
  />
);

export const EmptyState: React.FC<{
  title?: string;
  message: string;
  icon?: React.ReactNode;
}> = ({ title, message, icon }) => (
  <motion.div
    className="mx-empty"
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: duration.base, ease: ease.out }}
  >
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: 12,
        background: '#f5ede2',
        border: '1px solid #e5d5c3',
        color: '#6d4120',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {icon || <FileSearch size={20} />}
    </div>
    {title && (
      <div style={{ fontWeight: 700, fontSize: 14, color: '#23150b' }}>{title}</div>
    )}
    <p className="body-sm" style={{ maxWidth: 380 }}>
      {message}
    </p>
  </motion.div>
);
