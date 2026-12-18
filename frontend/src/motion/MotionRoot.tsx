import React, { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { startMotionEngine } from './engine';
import { ease } from './tokens';
import './motion.css';

interface MotionRootProps {
  children: React.ReactNode;
}

/**
 * Global motion provider. Wraps the entire app in MotionConfig (respecting
 * `prefers-reduced-motion`) and boots the document-level motion engine
 * (scroll reveals, stat count-ups, spotlight, magnetic CTAs, sub-tab ink).
 */
export const MotionRoot: React.FC<MotionRootProps> = ({ children }) => {
  useEffect(() => {
    return startMotionEngine();
  }, []);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.45, ease: ease.out }}>
      {children}
    </MotionConfig>
  );
};
