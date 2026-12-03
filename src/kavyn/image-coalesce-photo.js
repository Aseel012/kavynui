// Small helpers for Image Coalesce.
// Kept in their own file so the component stays short; the registry copies it along with the component.

export const num = (v, fallback) => { const n = Number(v); return Number.isFinite(n) ? n : fallback }
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOut = (t) => 1 - (1 - t) ** 3

// Small seeded random so the picture and the particle cloud look the same on every run.
export const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }

// Draws the image into the frame like CSS object-fit: cover.
export function drawCover(ctx, img, w, h) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
}
