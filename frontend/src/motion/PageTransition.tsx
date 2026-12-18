import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { ease } from './tokens';
import { pageVariants } from './variants';

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Application-wide route transition layer.
 * Uses a top hairline progress beam + directional mask/blur/depth reveal
 * without blocking pointer interaction or breaking scroll restoration.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({ children }) => {
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname, location.hash]);

  return (
    <>
      <AnimatePresence>
        <motion.div
          key={`beam-${location.pathname}`}
          className="mx-route-beam"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 0.85, ease: ease.out, opacity: { times: [0, 0.7, 1], duration: 0.85 } }}
          aria-hidden="true"
        />
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          className="mx-route-stage"
          variants={pageVariants}
          initial="initial"
          animate="enter"
          exit="exit"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </>
  );
};
