/**
 * Motion design tokens — the single source of truth for timing and easing
 * across the Digital Transcript System. CSS mirrors live in motion.css
 * (`--ease-*`, `--dur-*`) so CSS and JS animations stay in lock-step.
 */

export type CubicBezier = [number, number, number, number];

export const ease = {
  /** Signature Sunrise Editorial curve: crisp takeoff, long silky deceleration. */
  out: [0.22, 1, 0.36, 1] as CubicBezier,
  /** Material-style emphasized deceleration for UI chrome. */
  emphasized: [0.2, 0, 0, 1] as CubicBezier,
  /** Symmetric curve for curtains, wipes, and circular menu reveals. */
  inOut: [0.65, 0, 0.35, 1] as CubicBezier,
  /** Quick acceleration used for exits. */
  in: [0.55, 0, 1, 0.45] as CubicBezier,
  /** Soft overshoot for confirmations. */
  back: [0.34, 1.56, 0.64, 1] as CubicBezier,
} as const;

export const duration = {
  instant: 0.12,
  fast: 0.2,
  base: 0.35,
  slow: 0.6,
  cinematic: 0.9,
} as const;

export const spring = {
  /** UI chrome: indicators, toggles. */
  snappy: { type: 'spring', stiffness: 520, damping: 38, mass: 0.8 },
  /** Liquid morphing pills, tabs, and capsules. */
  liquid: { type: 'spring', stiffness: 360, damping: 28, mass: 0.9 },
  /** Panels and popovers. */
  soft: { type: 'spring', stiffness: 260, damping: 30, mass: 1 },
  /** Magnetic + physical feedback. */
  gentle: { type: 'spring', stiffness: 170, damping: 22, mass: 0.9 },
} as const;

export const stagger = {
  tight: 0.035,
  base: 0.06,
  loose: 0.1,
} as const;
