'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface AreaPoint {
  /** Label shown in the tooltip, for example "Mar 4". */
  label: string
  value: number
}

export type AreaChartData = Record<string, AreaPoint[]>

export interface InteractiveAreaChartProps {
  /** Datasets keyed by range label. Each key becomes a tab. */
  data?: AreaChartData
  /** Range shown first. Falls back to the first key. */
  defaultRange?: string
  title?: string
  /** Height of the plot in pixels. */
  height?: number
  /** Text put before every number, like '$'. */
  prefix?: string
  /** Text put after every number, like '%'. */
  suffix?: string
  /** How long the morph between ranges takes, in ms. 0 turns it off. */
  duration?: number
  /** Called while the user scrubs, and with null when they leave. */
  onScrub?: (point: AreaPoint | null, range: string) => void
  className?: string
}

const SAMPLES = 96

function series(seed: number, n: number, start: number, drift: number, wobble: number, labeler: (i: number) => string): AreaPoint[] {
  let s = seed
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  let v = start
  return Array.from({ length: n }, (_, i) => {
    v += drift + (rnd() - 0.5) * wobble
    return { label: labeler(i), value: Math.round(v) }
  })
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DEFAULT_DATA: AreaChartData = {
  '7D': series(7, 7, 9400, 55, 180, (i) => `Day ${i + 1}`),
  '30D': series(30, 30, 8600, 55, 260, (i) => `Day ${i + 1}`),
  '1Y': series(365, 12, 6200, 330, 520, (i) => MONTHS[i]),
}

/** Resample to n points by linear interpolation so any two datasets can be blended point by point. */
function resample(pts: AreaPoint[], n: number): number[] {
  if (pts.length === 0) return Array(n).fill(0)
  if (pts.length === 1) return Array(n).fill(pts[0].value)
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (pts.length - 1)
    const a = Math.floor(t), b = Math.min(a + 1, pts.length - 1)
    return pts[a].value + (pts[b].value - pts[a].value) * (t - a)
  })
}

/** Smooth path through the points using monotone cubic steps, so the curve never overshoots the data. */
function smooth(xs: number[], ys: number[]): string {
  const n = xs.length
  if (n < 2) return ''
  const d: number[] = [], m: number[] = Array(n).fill(0)
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1))
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = Math.hypot(a, b)
    if (h > 3) { m[i] = (3 * a / h) * d[i]; m[i + 1] = (3 * b / h) * d[i] }
  }
  let p = `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`
  for (let i = 0; i < n - 1; i++) {
    const dx = (xs[i + 1] - xs[i]) / 3
    p += `C${(xs[i] + dx).toFixed(2)},${(ys[i] + m[i] * dx).toFixed(2)} ${(xs[i + 1] - dx).toFixed(2)},${(ys[i + 1] - m[i + 1] * dx).toFixed(2)} ${xs[i + 1].toFixed(2)},${ys[i + 1].toFixed(2)}`
  }
  return p
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3)

// A dependency free area chart. Tabs switch between datasets and the line morphs between them, even if you
// switch again halfway. Move the pointer or use the arrow keys to read exact values. Colours come from your theme (--acc).
const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

export default function InteractiveAreaChart({ data = DEFAULT_DATA, defaultRange = '30D', title = 'Portfolio value', height = 260, prefix = '$', suffix = '', duration = 600, onScrub, className = '' }: InteractiveAreaChartProps) {
  // Props are cleaned once here, so bad input (junk text, NaN, huge numbers, empty data) can never break the layout.
  const h = Math.round(clamp(height, 120, 600, 260))
  const dur = clamp(duration, 0, 3000, 600)
  const pre = String(prefix ?? '').slice(0, 12)
  const suf = String(suffix ?? '').slice(0, 12)
  const heading = String(title ?? '').slice(0, 60)
  const clean = useMemo(() => {
    const out: AreaChartData = {}
    for (const [k, v] of Object.entries(data ?? {})) {
      const good = Array.isArray(v) ? v.filter((p) => p && Number.isFinite(Number(p.value))).map((p) => ({ label: String(p.label ?? ''), value: Number(p.value) })) : []
      if (good.length) out[k] = good
    }
    return out
  }, [data])
  const keys = useMemo(() => Object.keys(clean), [clean])
  const [range, setRange] = useState(defaultRange)
  // Follow the defaultRange prop when it changes (a playground control, or the parent picks another one).
  useEffect(() => { setRange(defaultRange) }, [defaultRange])
  const active = keys.includes(range) ? range : keys.includes(defaultRange) ? defaultRange : keys[0]
  const pts = useMemo(() => clean[active] ?? [], [clean, active])
  const target = useMemo(() => resample(pts, SAMPLES), [pts])

  const [shown, setShown] = useState<number[]>(target)
  const shownRef = useRef(target)
  const raf = useRef(0)
  const [width, setWidth] = useState(560)
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')

  // Morph from wherever the line is right now, so an interrupted switch never jumps.
  useEffect(() => {
    cancelAnimationFrame(raf.current)
    const from = shownRef.current, to = target
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!dur || reduce) { shownRef.current = to; setShown(to); return }
    const t0 = performance.now()
    const step = (now: number) => {
      const k = ease(Math.min(1, (now - t0) / dur))
      const cur = to.map((v, i) => from[i] + (v - from[i]) * k)
      shownRef.current = cur; setShown(cur)
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [target, dur])

  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const padX = 8, padTop = 16, padBottom = 8
  const lo = Math.min(...target, ...shown), hi = Math.max(...target, ...shown)
  const span = hi - lo || 1
  const xs = shown.map((_, i) => padX + (i / (SAMPLES - 1)) * (width - padX * 2))
  const ys = shown.map((v) => padTop + (1 - (v - lo) / span) * (h - padTop - padBottom))
  const line = smooth(xs, ys)
  const area = `${line}L${xs[SAMPLES - 1].toFixed(2)},${h}L${xs[0].toFixed(2)},${h}Z`

  const fmt = useCallback((v: number) => `${pre}${Math.round(v).toLocaleString('en-US')}${suf}`, [pre, suf])
  const last = pts[pts.length - 1]?.value ?? 0, first = pts[0]?.value ?? 0
  const change = first ? ((last - first) / Math.abs(first)) * 100 : 0

  // hover is an index into pts (the real data), not into the resampled line.
  const idx = hover == null || pts.length === 0 ? null : Math.min(pts.length - 1, Math.max(0, hover))
  const sel = idx == null ? null : pts[idx]
  const selX = idx == null ? 0 : padX + (pts.length === 1 ? 0.5 : idx / (pts.length - 1)) * (width - padX * 2)
  const selY = idx == null ? 0 : padTop + (1 - (pts[idx].value - lo) / span) * (h - padTop - padBottom)

  const move = (i: number | null) => {
    setHover(i)
    onScrub?.(i == null ? null : pts[Math.min(pts.length - 1, Math.max(0, i))] ?? null, active)
  }
  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = Math.min(1, Math.max(0, (e.clientX - r.left - padX) / (r.width - padX * 2)))
    move(Math.round(f * (pts.length - 1)))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = hover ?? pts.length - 1
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? pts.length - 1 : e.key === 'Escape' ? null : undefined
    if (next === undefined) return
    e.preventDefault()
    move(next === null ? null : Math.min(pts.length - 1, Math.max(0, next)))
  }

  const tipText = sel ? `${sel.label} ${fmt(sel.value)}` : ''
  const tipW = Math.min(width, Math.max(90, tipText.length * 7 + 20))
  const tipLeft = Math.min(width - tipW, Math.max(0, selX - tipW / 2))
  const big = fmt(sel ? sel.value : last)
  const bigSize = big.length > 22 ? 'text-lg' : big.length > 16 ? 'text-xl' : big.length > 11 ? 'text-2xl' : 'text-3xl'

  return (
    <div className={`w-full max-w-xl rounded-2xl border border-line bg-panel p-5 text-tx ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 max-w-full flex-1">
          <p className="truncate text-sm text-mute" title={heading}>{heading}</p>
          <p className={`mt-1 truncate font-semibold tabular-nums tracking-tight ${bigSize}`} title={big}>{big}</p>
          <p className="mt-1 truncate text-xs tabular-nums text-mute">
            {sel ? sel.label : <><span className={change >= 0 ? 'text-acc' : 'text-mute'}>{change >= 0 ? '+' : ''}{change.toFixed(1)}%</span> over {active}</>}
          </p>
        </div>
        <div role="tablist" aria-label="Range" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line p-1">
          {keys.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={k === active} onClick={() => { setHover(null); setRange(k) }}
              className={`max-w-[8rem] shrink-0 truncate rounded-full px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-tx ${k === active ? 'bg-tx text-bg' : 'text-mute hover:text-tx'}`}>
              {k}
            </button>
          ))}
        </div>
      </div>

      <div ref={box} className="relative mt-5 touch-pan-y select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-tx" style={{ height: h }}
        tabIndex={0} role="group" aria-label={`${heading} chart. Use left and right arrow keys to read values.`}
        onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={() => move(null)} onKeyDown={onKey} onBlur={() => move(null)}>
        <svg width={width} height={height} className="absolute inset-0 text-acc" aria-hidden="true">
          <defs>
            <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.35" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={width} y1={h * f} y2={h * f} className="stroke-line" strokeDasharray="3 5" />)}
          <path d={area} fill={`url(#g${uid})`} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {sel && (
            <g>
              <line x1={selX} x2={selX} y1={0} y2={h} className="stroke-line2" />
              <circle cx={selX} cy={selY} r="5" fill="currentColor" className="stroke-bg" strokeWidth="2" />
            </g>
          )}
        </svg>
        {pts.length === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-mute">No data to show</p>}
        {sel && (
          <div className="pointer-events-none absolute top-0 truncate rounded-md border border-line bg-bg px-2 py-1 text-center text-xs tabular-nums shadow-sm" style={{ left: tipLeft, width: tipW }}>
            <span className="text-mute">{sel.label}</span> <span className="font-medium">{fmt(sel.value)}</span>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{sel ? `${sel.label}: ${fmt(sel.value)}` : ''}</p>
    </div>
  )
}
