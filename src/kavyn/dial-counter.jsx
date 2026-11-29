'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'

// Geometry is drawn in a 920 x 343 box and scaled with the card, so nothing can overflow at any width.
const W = 920, H = 343, CX = 460, RING_Y = 595, RADIUS = 427
const PITCH = 3.4 // degrees between ticks
const SPAN = 54 // ticks are drawn out to this angle each side
const GLYPHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
const SPRING = { stiffness: 220, damping: 30, mass: 1 } // one spring drives the ticks and the digits

const num = (v, fallback) => { const n = Number(v); return Number.isFinite(n) ? n : fallback }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')

// Tick colours come from CSS variables on the card (see className) so they re-theme with the .light class.
const TICKS = (() => {
  const out = []
  for (let k = -Math.ceil(SPAN / PITCH); k <= Math.ceil(SPAN / PITCH); k++) {
    const a = (k + 0.5) * PITCH
    if (Math.abs(a) > SPAN) continue
    const t = (a + SPAN) / (2 * SPAN) // 0 = left (blue) .. 1 = right (gold)
    const edge = Math.abs(a) / SPAN
    const hue = t < 0.5 ? 'var(--dc-blue)' : 'var(--dc-gold)'
    const amount = Math.round(Math.min(1, edge * 1.15) * 100)
    out.push({ a, color: `color-mix(in srgb, ${hue} ${amount}%, var(--dc-mid))`, len: 76 + 26 * edge, opacity: 0.6 + 0.4 * edge })
  }
  return out
})()

function Column({ sv, place }) {
  // Continuous odometer roll: the ones column follows the value, higher columns step while the one below wraps.
  const y = useTransform(sv, (raw) => {
    const p = Math.abs(raw) / 10 ** place
    if (place === 0) return `translateY(${-(p % 10)}em)`
    const lower = Math.abs(raw) / 10 ** (place - 1)
    const ramp = clamp((lower % 10 - 9) / 1, 0, 1)
    return `translateY(${-((Math.floor(lower / 10) % 10) + ramp)}em)`
  })
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden" aria-hidden="true">
      <motion.span className="absolute inset-x-0 top-0 flex flex-col will-change-transform" style={{ transform: y }}>
        {GLYPHS.map((n, i) => <span key={i} className="block h-[1em] text-center leading-none">{n}</span>)}
      </motion.span>
    </span>
  )
}

/**
 * @param {{ value?: any, defaultValue?: any, min?: any, max?: any, step?: any, speed?: any, label?: any, prefix?: any, suffix?: any, disabled?: any, onChange?: any }} props
 */
export default function DialCounter({
  value = undefined,
  defaultValue = 0,
  min = 0,
  max = 100,
  step = 1,
  speed = 6,
  label = 'Value',
  prefix = '',
  suffix = '',
  disabled = false,
  onChange = undefined,
}) {
  // Props are untrusted: bad numbers fall back, min/max are swapped if reversed, everything is capped.
  let lo = clamp(num(min, 0), -1e9, 1e9)
  let hi = clamp(num(max, 100), -1e9, 1e9)
  if (lo > hi) [lo, hi] = [hi, lo]
  if (lo === hi) hi = lo + 1
  const st = clamp(Math.abs(num(step, 1)) || 1, 1e-3, hi - lo)
  const pps = clamp(num(speed, 6), 1, 40)
  const snap = useCallback((v) => clamp(Math.round((clamp(num(v, lo), lo, hi) - lo) / st) * st + lo, lo, hi), [lo, hi, st])
  const decimals = Math.min(3, (String(st).split('.')[1] || '').length)
  const pre = text(prefix, 4)
  const suf = text(suffix, 4)
  const name = text(label, 40) || 'Value'

  const [current, setCurrent] = useState(() => snap(value ?? defaultValue))
  const reduce = useReducedMotion()
  const raw = useMotionValue(current)
  const sv = useSpring(raw, SPRING)
  const lastSync = useRef(null)

  // Follow value / defaultValue when they change, and re-clamp when min/max/step change.
  useEffect(() => {
    const key = `${value}|${defaultValue}|${lo}|${hi}|${st}`
    if (lastSync.current === key) return
    lastSync.current = key
    setCurrent(snap(value ?? defaultValue))
  }, [value, defaultValue, lo, hi, st, snap])

  useEffect(() => {
    raw.set(current)
    if (reduce) sv.jump(current)
  }, [current, reduce, raw, sv])

  const commit = useCallback((v) => {
    const next = snap(v)
    setCurrent((prev) => {
      if (prev !== next && typeof onChange === 'function') queueMicrotask(() => onChange(next))
      return next
    })
  }, [snap, onChange])

  const drag = useRef(null)
  const [dragging, setDragging] = useState(false)
  const cardRef = useRef(null)
  const onDown = (e) => {
    if (disabled || e.button > 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, v: current }
    setDragging(true)
  }
  const onMove = (e) => {
    const d = drag.current
    if (!d) return
    const width = cardRef.current?.getBoundingClientRect().width || 480
    // Dragging left raises the value. A huge range never needs more than ~1.5 card widths of travel.
    const perUnit = Math.min(pps, (1.5 * width) / ((hi - lo) / st))
    commit(d.v + ((d.x - e.clientX) / perUnit) * st)
  }
  const onUp = (e) => {
    drag.current = null
    setDragging(false)
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }
  const onKey = (e) => {
    if (disabled) return
    const big = Math.max(st, (hi - lo) / 10)
    const map = { ArrowLeft: -st, ArrowDown: -st, ArrowRight: st, ArrowUp: st, PageDown: -big, PageUp: big }
    if (e.key in map) { e.preventDefault(); commit(current + map[e.key]) }
    else if (e.key === 'Home') { e.preventDefault(); commit(lo) }
    else if (e.key === 'End') { e.preventDefault(); commit(hi) }
  }

  const shown = Math.abs(current)
  const digits = useMemo(() => Math.max(1, Math.floor(Math.log10(Math.max(shown, 1))) + 1), [shown])
  const frac = decimals ? shown.toFixed(decimals).split('.')[1] : ''
  const chars = digits + (decimals ? decimals + 1 : 0) + pre.length + suf.length + (current < 0 ? 1 : 0)
  const phase = useTransform(sv, (x) => -(((x / st) * PITCH * 0.5) % PITCH))
  const readout = `${pre}${current.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suf}`

  return (
    <div
      ref={cardRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={name}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={current}
      aria-valuetext={readout}
      aria-disabled={disabled || undefined}
      onKeyDown={onKey}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={`relative mx-auto w-full max-w-[480px] select-none overflow-hidden rounded-[4cqw] bg-panel text-tx ring-1 ring-line2 outline-none [--dc-blue:#7894e0] [--dc-gold:#d8c06a] [--dc-mid:#b4b4ba] [.light_&]:[--dc-blue:#3550b0] [.light_&]:[--dc-gold:#9a7510] [.light_&]:[--dc-mid:#4a4a50] [container-type:inline-size] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${disabled ? 'opacity-50' : dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{ aspectRatio: `${W} / ${H}`, touchAction: 'pan-y', boxShadow: '0 18px 40px -22px rgba(0,0,0,.35)' }}
    >
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 9%, #000 91%, transparent 100%)', maskImage: 'linear-gradient(90deg, transparent 0%, #000 9%, #000 91%, transparent 100%)' }}
      >
        <motion.svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible will-change-transform" style={{ rotate: phase, transformOrigin: `50% ${(RING_Y / H) * 100}%` }} aria-hidden="true">
          {TICKS.map((t) => (
            <line key={t.a} x1={CX} x2={CX} y1={RING_Y - RADIUS} y2={RING_Y - RADIUS + t.len} style={{ stroke: t.color }} strokeOpacity={t.opacity} strokeWidth="5.5" strokeLinecap="round" transform={`rotate(${t.a} ${CX} ${RING_Y})`} />
          ))}
        </motion.svg>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <linearGradient id="dc-needle" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--tx)' }} />
            <stop offset="0.7" style={{ stopColor: 'var(--tx)' }} />
            <stop offset="1" style={{ stopColor: 'var(--tx)' }} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x={CX - 4} y="138" width="8" height={H - 138} rx="4" fill="url(#dc-needle)" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-[16.5%] flex justify-center overflow-hidden px-[6%]">
        <div
          className="flex items-center font-medium leading-none tracking-tight text-tx [font-variant-numeric:tabular-nums]"
          style={{ fontSize: `min(5.4cqw, calc(84cqw / ${Math.max(chars, 2) * 0.64}))` }}
        >
          {pre ? <span className="mr-[0.1em] inline-block h-[1em] leading-none">{pre}</span> : null}
          {current < 0 ? <span className="inline-block h-[1em] leading-none">-</span> : null}
          {Array.from({ length: digits }, (_, i) => digits - 1 - i).map((place) => <Column key={place} sv={sv} place={place} />)}
          {frac ? <span className="inline-block h-[1em] leading-none">.{frac}</span> : null}
          {suf ? <span className="ml-[0.1em] inline-block h-[1em] leading-none">{suf}</span> : null}
        </div>
      </div>
    </div>
  )
}
