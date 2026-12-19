import type { Variants } from 'motion/react';
import { duration, ease, stagger } from './tokens';

/**
 * Reusable variant presets. Every component-level animation in the app draws
 * from these so motion stays coherent: chrome uses `emphasized`, content
 * reveals use `out`, exits use `in` and are always shorter than entrances.
 */

export type RevealDirection = 'up' | 'down' | 'left' | 'right' | 'depth' | 'blur' | 'mask' | 'scale' | 'liquid';

const hiddenByDirection: Record<RevealDirection, Record<string, string | number>> = {
  up: { opacity: 0, y: 28 },
  down: { opacity: 0, y: -20 },
  left: { opacity: 0, x: -40 },
  right: { opacity: 0, x: 40 },
  depth: { opacity: 0, scale: 0.94, y: 18, filter: 'blur(6px)' },
  blur: { opacity: 0, filter: 'blur(10px)', y: 6 },
  mask: { opacity: 0, y: '0.6em', clipPath: 'inset(0 0 100% 0)' },
  scale: { opacity: 0, scale: 0.9 },
  liquid: { opacity: 0, scale: 0.93, y: 22, filter: 'blur(8px)' },
};

export function revealVariants(direction: RevealDirection = 'up', delay = 0): Variants {
  return {
    hidden: hiddenByDirection[direction],
    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      filter: 'blur(0px)',
      clipPath: 'inset(0 0 0% 0)',
      transition: { duration: duration.slow + 0.1, ease: ease.out, delay },
      transitionEnd: { filter: 'none', clipPath: 'none' },
    },
  };
}

export const staggerContainer = (gap: number = stagger.base, delayChildren = 0): Variants => ({
  hidden: {},
  visible: { transition: { staggerChildren: gap, delayChildren } },
  exit: { transition: { staggerChildren: gap / 2, staggerDirection: -1 } },
});

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 14, filter: 'blur(4px)' },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: duration.base + 0.15, ease: ease.out },
    transitionEnd: { filter: 'none' },
  },
  exit: { opacity: 0, y: -6, transition: { duration: duration.fast, ease: ease.in } },
};

/** Route-level transition: layered depth + blur reveal. */
export const pageVariants: Variants = {
  initial: {
    opacity: 0,
    y: 22,
    scale: 0.992,
    filter: 'blur(8px)',
  },
  enter: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: duration.slow + 0.1,
      ease: ease.out,
      opacity: { duration: duration.base + 0.1, ease: ease.out },
    },
    transitionEnd: { filter: 'none' },
  },
  exit: {
    opacity: 0,
    y: -12,
    scale: 0.99,
    filter: 'blur(5px)',
    transition: { duration: 0.22, ease: ease.in },
  },
};

/** In-shell tab switch (dashboards): directional slide with soft blur. */
export const tabStageVariants: Variants = {
  initial: (dir: number) => ({ opacity: 0, x: dir * 36, filter: 'blur(6px)' }),
  enter: {
    opacity: 1,
    x: 0,
    filter: 'blur(0px)',
    transition: { duration: duration.slow, ease: ease.out },
    transitionEnd: { filter: 'none' },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir * -24,
    filter: 'blur(4px)',
    transition: { duration: 0.2, ease: ease.in },
  }),
};

/** Modal / dialog panel. */
export const dialogVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: 24, filter: 'blur(8px)' },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.55, ease: ease.out, when: 'beforeChildren', staggerChildren: 0.06 },
    transitionEnd: { filter: 'none' },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 12,
    filter: 'blur(4px)',
    transition: { duration: 0.22, ease: ease.in },
  },
};

export const backdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.35, ease: ease.emphasized } },
  exit: { opacity: 0, transition: { duration: 0.25, ease: ease.in, delay: 0.05 } },
};

/** Anchored popover (notifications, dropdowns). */
export const popoverVariants: Variants = {
  hidden: { opacity: 0, scale: 0.92, y: -10, filter: 'blur(6px)' },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.42, ease: ease.out, staggerChildren: 0.05, delayChildren: 0.08 },
    transitionEnd: { filter: 'none' },
  },
  exit: { opacity: 0, scale: 0.96, y: -6, transition: { duration: 0.18, ease: ease.in } },
};
