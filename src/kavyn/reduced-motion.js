// True when the visitor asked their system to reduce motion. Safe to call during SSR.
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
