import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { ease } from './tokens';
import { pageVariants } from './variants';

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Application-wide route transition layer inspired by Sunrise Editorial motion:
 * a two-layer gold + bronze curtain wipe + hairline progress beam + smooth settle.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({ children }) => {
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const targetId = decodeURIComponent(location.hash.slice(1));
    const timer = window.setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash]);

  return (
    <>
      <AnimatePresence>
        <motion.div
          key={`curtain-${location.pathname}`}
          className="mx-route-curtain"
          initial={{ scaleY: 1 }}
          animate={{ scaleY: 0 }}
          transition={{ duration: 0.62, ease: ease.inOut }}
          aria-hidden="true"
        >
          <motion.span
            className="mx-route-curtain-gold"
            initial={{ scaleY: 1 }}
            animate={{ scaleY: 0 }}
            transition={{ duration: 0.64, delay: 0.09, ease: ease.inOut }}
          />
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        <motion.div
          key={`beam-${location.pathname}`}
          className="mx-route-beam"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, ease: ease.out, opacity: { times: [0, 0.7, 1], duration: 0.9 } }}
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
