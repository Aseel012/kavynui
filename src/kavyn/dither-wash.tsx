'use client'

import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'

/* Vendored from dither-kit's ordered-dither painter — gradient.tsx and pixel.ts from @dither-kit/cli 0.1.1 (MIT).
   The 4x4 Bayer threshold set and the alpha recipe are the kit's own, unchanged. Two additions: `phase` samples
   that matrix at a continuous offset so the grain travels every frame instead of turning one whole step at a
   time, and the cells are written through ImageData rather than one fillRect each, so a 60fps repaint is cheap.
   It is copied in rather than imported because a registry component has to ship on its own. */

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((v) => (v + 0.5) / 16))

// A card wash never needs more cells than this, whatever the surface size.
const MAX_COLS = 960
const MAX_ROWS = 600

// Phase turns per second. One turn travels the threshold map four cells, so the grain crosses a cell in
// about 0.2s — slow enough to read as drift, fast enough that no two frames land on the same arrangement.
const SPEED = 0.3
// The wave travels a whole cell down for every cell across, so the wrap at the end of a phase turn lands on
// the same point of the matrix and the loop is invisible.
const SKEW = 1
// Density runs between these two across the card: never empty at the top, never saturated at the bottom, so the
// grain reads as one texture over the whole face instead of a band along an edge.
const DENSITY_LOW = 0.22
const DENSITY_HIGH = 0.64

export type DitherWashProps = {
  /** Ink colour. Any CSS colour, including a theme variable or a color-mix. */
  ink?: string
  /** Where the wash is densest: "up" reads as a glow rising from the bottom edge. */
  direction?: 'up' | 'down' | 'left' | 'right'
  /** CSS px per dither cell — bigger is chunkier. */
  cell?: number
  /** Overall opacity multiplier. */
  opacity?: number
  /** Drift the texture. False paints one still frame and leaves it. */
  motion?: boolean
  className?: string
}

// Resolve any CSS colour (theme vars, color-mix) to rgb once per string, through the browser's own parser.
const cache = new Map<string, [number, number, number] | null>()
function rgbOf(ink: string): [number, number, number] | null {
  if (cache.has(ink)) return cache.get(ink) ?? null
  let out: [number, number, number] | null = null
  if (typeof document !== 'undefined') {
    const probe = document.createElement('span')
    probe.style.color = ink
    probe.style.display = 'none'
    document.body.appendChild(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    const m = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
    if (m) out = [Number(m[1]), Number(m[2]), Number(m[3])]
  }
  cache.set(ink, out)
  return out
}

/** The kit's 4x4 threshold set, sampled at a fractional cell offset with wraparound. */
function threshold(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const x0 = xi & 3
  const x1 = (xi + 1) & 3
  const y0 = yi & 3
  const y1 = (yi + 1) & 3
  const a = BAYER4[y0][x0]
  const b = BAYER4[y0][x1]
  const c = BAYER4[y1][x0]
  const d = BAYER4[y1][x1]
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf
}

/** One frame of the kit's ordered-dither ramp, with `phase` sliding the threshold offset continuously. */
function paint(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ink: string,
  direction: NonNullable<DitherWashProps['direction']>,
  cell: number,
  opacity: number,
  phase: number
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx || width <= 0 || height <= 0) return
  const cols = Math.min(MAX_COLS, Math.max(4, Math.round(width / cell)))
  const rows = Math.min(MAX_ROWS, Math.max(4, Math.round(height / cell)))
  const fill = rgbOf(ink)
  if (!fill) return
  if (canvas.width !== cols || canvas.height !== rows) {
    canvas.width = cols
    canvas.height = rows
  }
  const [r, g, b] = fill
  const img = ctx.createImageData(cols, rows)
  const data = img.data
  // Four cells of travel per phase turn, on both axes so the grain drifts diagonally.
  const ox = phase * 4
  const oy = phase * 4 * SKEW
  for (let y = 0; y < rows; y++) {
    // t runs 0 at the `from` edge → 1 at the `to` edge. It never changes with the phase, so the wash keeps
    // its density while the thresholds move through it.
    const t =
      direction === 'up'
        ? 1 - (y + 0.5) / rows
        : direction === 'down'
          ? (y + 0.5) / rows
          : direction === 'left'
            ? 0.5
            : 0.5
    const density = DENSITY_LOW + (DENSITY_HIGH - DENSITY_LOW) * (1 - t)
    for (let x = 0; x < cols; x++) {
      const dt =
        direction === 'left'
          ? DENSITY_LOW + (DENSITY_HIGH - DENSITY_LOW) * ((x + 0.5) / cols)
          : direction === 'right'
            ? DENSITY_LOW + (DENSITY_HIGH - DENSITY_LOW) * (1 - (x + 0.5) / cols)
            : density
      const lit = dt > threshold(x + ox, y + oy)
      // Dissolve to transparent: lit cells carry the ramp, off cells keep a faint tint that also fades out.
      // Same alpha pair as the kit's gradient.
      const alpha = (lit ? 0.35 + 0.65 * dt : 0.12 * dt) * opacity
      if (alpha <= 0.004) continue
      const i = (y * cols + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = alpha * 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

/**
 * Dithered wash for a card backdrop, painted with dither-kit's ordered-dither engine. Fills its nearest
 * positioned ancestor. `motion` drifts the texture by advancing the phase, which is what a hover drives.
 */
export default function DitherWash({
  ink = 'currentColor',
  direction = 'up',
  cell = 3,
  opacity = 1,
  motion = false,
  className = '',
}: DitherWashProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  const phase = useRef(0)
  const drift = motion && !reduce

  // Paint on mount, on any prop change, and whenever the surface resizes. One still frame when idle.
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const draw = () => {
      const box = wrap.getBoundingClientRect()
      paint(canvas, box.width, box.height, ink, direction, cell, opacity, phase.current)
    }
    draw()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(draw)
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [ink, direction, cell, opacity])

  // The drift itself: every animation frame advances the phase by real elapsed time, so the grain moves
  // continuously and a frame rate change never turns into a stutter.
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!drift || !wrap || !canvas) return
    let raf = 0
    let last = 0
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      const dt = last ? Math.min(now - last, 250) : 16
      last = now
      phase.current = (phase.current + (dt / 1000) * SPEED) % 1
      const box = wrap.getBoundingClientRect()
      paint(canvas, box.width, box.height, ink, direction, cell, opacity, phase.current)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [drift, ink, direction, cell, opacity])

  return (
    <div ref={wrapRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {/* The canvas paints at full strength; --dither-wash-opacity lets the surface tone it per theme. */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ imageRendering: 'pixelated', opacity: 'var(--dither-wash-opacity, 1)' }}
      />
    </div>
  )
}
