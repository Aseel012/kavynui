'use client'

import { useId, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, useVelocity } from 'motion/react'

// Dithered shape slider (sphere, squircle, diamond, flower, ring, star). Drag, swipe, use the arrow keys or tap a side orb.
// The orbs are drawn with ordered (Bayer) dithering: flat colour discs with dot textures that roll as you slide,
// plus a dithered shadow side and highlight so each one reads as a sphere. They are perfect circles at rest
// and squash a little along the drag. The title above and the text below swap with the orb in focus.
// Built with Tailwind and Motion only. Everything scales with the phone width (container units), uses theme
// classes for the screen, and the orbs carry their own colours, so it works in light and dark.

const SPACING = 0.3 // centre to first neighbour, as a fraction of the screen width
const SIZE = 0.26 // centre orb diameter, as a fraction of the screen width
const CELL = 4 // dither cell, in the 100 x 100 orb box
const PERIOD = 200 // texture repeats every 200 units, so rolling is seamless

const ORBS = [
  { id: 'ember', shape: 'sphere', name: 'Ember', a: '#ff5a36', b: '#2a0d07', title: 'Built to run hot' },
  { id: 'tide', shape: 'squircle', name: 'Tide', a: '#2f6bff', b: '#b9d0ff', title: 'Calm under load' },
  { id: 'mint', shape: 'diamond', name: 'Mint', a: '#1fd69a', b: '#04382a', title: 'Sharp by default' },
  { id: 'violet', shape: 'flower', name: 'Violet', a: '#8b5cf6', b: '#e6dcff', title: 'Depth without noise' },
  { id: 'sun', shape: 'ring', name: 'Sun', a: '#ffc72c', b: '#6b3a00', title: 'Made to be touched' },
  { id: 'mono', shape: 'star', name: 'Mono', a: null, b: null, title: 'Quiet and exact' },
]

// ---- ordered dithering, computed once (same on server and client) ----
const bayer = (n) => {
  if (n === 1) return [[0]]
  const m = bayer(n / 2), s = n / 2
  const out = Array.from({ length: n }, () => Array(n).fill(0))
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = m[y][x] * 4
    out[y][x] = v; out[y][x + s] = v + 2; out[y + s][x] = v + 3; out[y + s][x + s] = v + 1
  }
  return out
}
const B8 = bayer(8).map((r) => r.map((v) => (v + 0.5) / 64))
const cellsToPath = (list) => list.map(([x, y]) => `M${x * CELL} ${y * CELL}h${CELL}v${CELL}h-${CELL}z`).join('')

// Shapes. Each one is a radius per angle, R(angle), in a 100 x 100 box. Ring has a hole.
const rad = (p) => (t) => 1 / (Math.abs(Math.cos(t)) ** p + Math.abs(Math.sin(t)) ** p) ** (1 / p)
const SHAPES = {
  sphere: { R: () => 1 },
  squircle: { R: rad(4) },
  diamond: { R: rad(1) },
  flower: { R: (t) => 0.78 + 0.22 * Math.cos(6 * t) },
  ring: { R: () => 1, hole: 0.4 },
  star: { R: rad(0.62) },
}
const num = (v) => Math.round(v * 100) / 100
const outline = (sh) => {
  const pts = []
  for (let k = 0; k < 120; k++) { const t = (k / 120) * Math.PI * 2, r = SHAPES[sh].R(t) * 49; pts.push(`${num(50 + r * Math.cos(t))} ${num(50 + r * Math.sin(t))}`) }
  const hole = SHAPES[sh].hole
  return `M${pts.join('L')}Z` + (hole ? `M${50 + 49 * hole} 50a${49 * hole} ${49 * hole} 0 1 0 ${-98 * hole} 0a${49 * hole} ${49 * hole} 0 1 0 ${98 * hole} 0Z` : '')
}
// Height of the surface at (nx, ny) in -1..1, 0 outside the shape.
const height = (sh, nx, ny) => {
  const { R, hole } = SHAPES[sh]
  const r = Math.hypot(nx, ny), t = Math.atan2(ny, nx)
  if (hole) { const m = (1 + hole) / 2, w = (1 - hole) / 2, d = (r - m) / w; return Math.abs(d) >= 1 ? 0 : Math.sqrt(1 - d * d) }
  const q = r / R(t)
  return q >= 1 ? 0 : Math.sqrt(1 - q * q)
}
// Dithered shadow side and highlight per shape (light from the top left).
const SHADE = Object.fromEntries(Object.keys(SHAPES).map((sh) => {
  const dark = [], hi = []
  const L = [-0.5, -0.6, 0.62], ll = Math.hypot(...L), e = 0.02
  for (let cy = 0; cy < 25; cy++) for (let cx = 0; cx < 25; cx++) {
    const nx = ((cx + 0.5) * CELL - 50) / 50, ny = ((cy + 0.5) * CELL - 50) / 50
    const h = height(sh, nx, ny)
    if (h <= 0) continue
    const gx = (height(sh, nx + e, ny) - height(sh, nx - e, ny)) / (2 * e), gy = (height(sh, nx, ny + e) - height(sh, nx, ny - e)) / (2 * e)
    const gl = Math.hypot(gx, gy, 1), N = [-gx / gl, -gy / gl, 1 / gl]
    const v = Math.max(0, (N[0] * L[0] + N[1] * L[1] + N[2] * L[2]) / ll)
    const t = B8[cy % 8][cx % 8]
    if ((1 - v) * 1.25 - 0.28 > t) dark.push([cx, cy])
    if ((v - 0.8) / 0.2 > t) hi.push([cx, cy])
  }
  return [sh, { dark: cellsToPath(dark), hi: cellsToPath(hi), line: outline(sh) }]
}))

// Texture per orb, sampled on a 75 x 25 cell strip that repeats every 50 cells.
const TEX = {
  ember: (x, y) => 0.5 + 0.5 * Math.sin((2 * Math.PI * 2 * x) / 50 + y * 0.42),
  tide: (x, y) => 0.5 + 0.5 * Math.sin(y * 0.55 + Math.sin((2 * Math.PI * 2 * x) / 50) * 1.3),
  mint: (x, y) => (((x % 10) < 5) !== ((y % 10) < 5) ? 0.9 : 0.12) * (0.75 + 0.25 * Math.sin(x * 0.7)),
  violet: (x, y) => 0.5 + 0.5 * Math.cos((2 * Math.PI * x) / 25) * Math.cos(y * 0.5),
  sun: (x, y) => 0.5 + 0.5 * Math.sin((2 * Math.PI * 3 * x) / 50 + Math.sin(y * 0.3) * 0.8),
  mono: (x, y) => { const h = Math.sin(((x % 50) * 12.9898 + y * 78.233)) * 43758.5453; return h - Math.floor(h) },
}
const TEXTURES = Object.fromEntries(
  Object.entries(TEX).map(([k, f]) => {
    const cells = []
    for (let cy = 0; cy < 25; cy++) for (let cx = 0; cx < 75; cx++) {
      if (f(cx % 50, cy) * 0.95 > B8[cy % 8][cx % 8]) cells.push([cx, cy])
    }
    return [k, cellsToPath(cells)]
  }),
)

const mod = (n, m) => ((n % m) + m) % m
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const wrap = (i, p, n) => mod(i - p + n / 2, n) - n / 2
const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')

// Text that slides up and blurs out while the next one slides in from below.
function Swap({ id, className = '', delay = 0, children }) {
  return (
    <span className={`relative block ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={id}
          className="block"
          initial={{ y: 14, opacity: 0, filter: 'blur(3px)' }}
          animate={{ y: 0, opacity: 1, filter: 'blur(0px)', transition: { type: 'spring', stiffness: 420, damping: 34, delay } }}
          exit={{ y: -14, opacity: 0, filter: 'blur(3px)', transition: { type: 'spring', stiffness: 520, damping: 40 } }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

// One orb. Everything it does comes from the shared position `pos`, the smoothed drag speed and the press amount.
function Orb({ i, o, n, pos, speed, lean, press, uid, active }) {
  const d = useTransform(pos, (p) => wrap(i, p, n))
  const x = useTransform(d, (v) => {
    const a = Math.abs(v)
    return `${(Math.sign(v) * (a <= 1 ? SPACING * a : SPACING + 0.2 * (a - 1)) * 100).toFixed(3)}cqw`
  })
  const y = useTransform(d, (v) => `${(-(1 - Math.min(Math.abs(v), 1)) * 2.4).toFixed(3)}cqw`)
  const base = useTransform([d, press], ([v, p]) => { const a = Math.abs(v); return (a <= 1 ? 1 - 0.4 * a : 0.6 - 0.15 * Math.min(a - 1, 1.2)) * (1 + (p - 1) * (1 - Math.min(a, 1))) })
  // squash a little along the drag, keep the area about the same
  const scaleX = useTransform([base, speed], ([s, v]) => s * (1 + Math.min(v, 3) * 0.1))
  const scaleY = useTransform([base, speed], ([s, v]) => s * (1 - Math.min(v, 3) * 0.06))
  const skewX = useTransform(lean, (v) => clamp(v, -3, 3) * -3.5)
  const opacity = useTransform(d, (v) => clamp(1 - (Math.abs(v) - 2.3) / 0.5, 0, 1))
  const zIndex = useTransform(d, (v) => 10 - Math.round(Math.abs(v) * 3))
  const roll = useTransform(pos, (p) => `translate(${-mod(p * 60 + i * 47, PERIOD)}px, 0px)`)
  const mono = o.a === null
  const SH = SHADE[o.shape]
  return (
    <motion.div
      aria-hidden={!active}
      className="absolute left-[calc(50%-13cqw)] top-[calc(50%-13cqw)] size-[26cqw] will-change-transform"
      style={{ x, y, scaleX, scaleY, skewX, opacity, zIndex }}
    >
      <svg viewBox="0 0 100 100" className={`size-full overflow-visible ${mono ? 'text-tx' : ''}`} role="img" aria-label={o.name} shapeRendering="crispEdges">
        <clipPath id={`${uid}-c${i}`}><path d={SH.line} clipRule="evenodd" /></clipPath>
        <g clipPath={`url(#${uid}-c${i})`}>
          <rect width="100" height="100" fill={mono ? 'currentColor' : o.a} />
          <motion.path d={TEXTURES[o.id]} fill={mono ? undefined : o.b} className={mono ? 'fill-bg' : ''} fillOpacity={mono ? 0.9 : 0.85} style={{ transform: roll, transformOrigin: '0px 0px' }} />
          <path d={SH.dark} fill="#000" fillOpacity=".5" />
          <path d={SH.hi} fill="#fff" fillOpacity=".95" />
        </g>
        <path d={SH.line} fillRule="evenodd" fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="1" strokeLinejoin="round" className={mono ? '' : 'text-tx'} shapeRendering="geometricPrecision" />
      </svg>
    </motion.div>
  )
}


// Sounds are from soundcn (https://soundcn.xyz), all by Kenney, licence CC0 (public domain) per each registry entry's meta:
// click-003 (tap), hover-tick (a tick each time a new orb passes the centre), click-soft (settle). Embedded as data URIs, no network.
// They play only after a user gesture, never under prefers-reduced-motion, and can be turned off with sound={false}.
const SOUNDS = {
  tap: 'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYyLjMuMTAwAAAAAAAAAAAAAAD/+1DAAAAAAAAAAAAAAAAAAAAAAABJbmZvAAAADwAAAAIAAAJxAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr//////////////////////////////////////////////////////////////////wAAAABMYXZjNjIuMTEAAAAAAAAAAAAAAAAkBYYAAAAAAAACcU7MYgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//tQxAAACghZUlTHgAGDlWufHzAAAVWgJg3EszX3mlF95pSk7enve+GBDEMNMg4R8BLACwAsA7BVjjOhDEMQxWKx5EcJwfB/KBiU8/wI7QH+BHaA/ynv6PB8/LgQEMgD78CHO/oGiAIBAQBAYFAA1hDi4z22DmJ7Et+PSEd1f8Y4PmLI5uDYKAWyCmBlSZJ3gAmD0RBEUDS/HKFzC5iZIr/5FTIvE0Yl3/8ipkXi8Yl0u/xEFQVER7/WCoiCoKiL/4VBURPOqgAQuacbblgZh//7UsQEg8aUBv9cMIAgAAA0gAAABIKqErhFDZUNQ7PRK4S8s8r1HiuGlHuSnenrcW9yvO/PcFflep5XqPKfrO9NTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  tick: 'data:audio/mpeg;base64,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',
  settle: 'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYyLjMuMTAwAAAAAAAAAAAAAAD/+1DAAAAAAAAAAAAAAAAAAAAAAABJbmZvAAAADwAAAAIAAAJxAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr//////////////////////////////////////////////////////////////////wAAAABMYXZjNjIuMTEAAAAAAAAAAAAAAAAkBYYAAAAAAAACcU7MYgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//tQxAAACghZUlTHgAGDlWufHzAAAVWgJg3EszX3mlF95pSk7enve+GBDEMNMg4R8BLACwAsA7BVjjOhDEMQxWKx5EcJwfB/KBiU8/wI7QH+BHaA/ynv6PB8/LgQEMgD78CHO/oGiAIBAQBAYFAA1hDi4z22DmJ7Et+PSEd1f8Y4PmLI5uDYKAWyCmBlSZJ3gAmD0RBEUDS/HKFzC5iZIr/5FTIvE0Yl3/8ipkXi8Yl0u/xEFQVER7/WCoiCoKiL/4VBURPOqgAQuacbblgZh//7UsQEg8aUBv9cMIAgAAA0gAAABIKqErhFDZUNQ7PRK4S8s8r1HiuGlHuSnenrcW9yvO/PcFflep5XqPKfrO9NTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
}
const VOLUME = { tap: 0.8, tick: 0.35, settle: 0.6 }
const sx = { ctx: null, buf: {}, unlocked: false, last: 0 }
const playSound = (name) => {
  if (typeof window === 'undefined' || !sx.unlocked || !SOUNDS[name]) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (name === 'tick') { const t = Date.now(); if (t - sx.last < 70) return; sx.last = t }
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    if (!sx.ctx) sx.ctx = new AC()
    const ctx = sx.ctx
    if (ctx.state === 'suspended') ctx.resume()
    if (!sx.buf[name]) {
      const bin = atob(SOUNDS[name].split(',')[1])
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      sx.buf[name] = new Promise((res, rej) => ctx.decodeAudioData(bytes.buffer, res, rej))
    }
    sx.buf[name].then((b) => {
      const src = ctx.createBufferSource(), gain = ctx.createGain()
      src.buffer = b
      gain.gain.value = VOLUME[name] ?? 1
      src.connect(gain).connect(ctx.destination)
      src.start()
    }).catch(() => { delete sx.buf[name] })
  } catch { /* audio is optional */ }
}

/**
 * @param {{ index?: any, items?: any, onChange?: any, sound?: any, className?: any }} props
 */
export default function GlassSphereSlider({ index = 0, items = undefined, onChange = undefined, sound = true, className = '' }) {
  const N = ORBS.length
  const uid = useId().replace(/:/g, '')
  const box = useRef(null)
  const calm = useReducedMotion()
  const start = Number.isInteger(index) ? mod(index, N) : 0
  // Optional copy per orb: [{ title }]. Bad input falls back to the built-in text.
  const copy = ORBS.map((o, i) => {
    const c = Array.isArray(items) && items[i] && typeof items[i] === 'object' ? items[i] : {}
    return { ...o, title: text(c.title, 40) || o.title }
  })
  const pos = useMotionValue(start)
  const speed = useSpring(useTransform(useVelocity(pos), (v) => clamp(Math.abs(v), 0, 4)), { stiffness: 220, damping: 26 })
  const lean = useSpring(useTransform(useVelocity(pos), (v) => v), { stiffness: 220, damping: 26 })
  const press = useSpring(1, { stiffness: 400, damping: 24 })
  const [active, setActive] = useState(start)
  const anim = useRef(null)
  const from = useRef(0)
  const settled = useRef(start)

  useMotionValueEvent(pos, 'change', (p) => {
    const near = mod(Math.round(p), N)
    setActive((a) => { if (a !== near && sound !== false) playSound('tick'); return a === near ? a : near })
  })

  const per = () => (box.current ? box.current.clientWidth * SPACING : 1)
  const goTo = (target, velocity = 0) => {
    anim.current?.stop()
    const done = () => {
      const near = mod(Math.round(target), N)
      if (settled.current !== near) { settled.current = near; if (sound !== false) playSound('settle'); if (typeof onChange === 'function') onChange(near) }
    }
    anim.current = calm
      ? animate(pos, target, { duration: 0, onComplete: done })
      : animate(pos, target, { type: 'spring', stiffness: 170, damping: 20, mass: 1, velocity, onComplete: done })
  }
  const step = (dir) => goTo(Math.round(pos.get()) + dir)

  const onPanStart = () => { sx.unlocked = true; anim.current?.stop(); from.current = pos.get(); press.set(1.06) }
  const onPan = (e, info) => pos.set(from.current - info.offset.x / per())
  const onPanEnd = (e, info) => {
    press.set(1)
    const v = -info.velocity.x / per()
    goTo(Math.round(pos.get() + clamp(v * 0.18, -2, 2)), v)
  }
  const onTap = (e, info) => {
    sx.unlocked = true
    const r = box.current.getBoundingClientRect()
    const rel = (info.point.x - window.scrollX - (r.left + r.width / 2)) / (r.width * SPACING)
    { if (Math.round(rel) !== 0 && sound !== false) playSound('tap'); goTo(Math.round(pos.get() + clamp(Math.round(rel), -2, 2))) }
  }
  const key = (e) => {
    sx.unlocked = true
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); step(1) }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); step(-1) }
  }
  const cur = copy[active]

  return (
    <div className={`mx-auto w-full max-w-[420px] text-tx [container-type:inline-size] ${className}`}>
      <motion.div
        ref={box}
        role="group"
        aria-roledescription="carousel"
        aria-label="Spheres"
        tabIndex={0}
        onPanStart={onPanStart}
        onPan={onPan}
        onPanEnd={onPanEnd}
        onTap={onTap}
        onKeyDown={key}
        className="relative h-[36cqw] w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-tx focus-visible:ring-inset"
      >
        {ORBS.map((o, i) => (
          <Orb key={o.id} i={i} o={o} n={N} pos={pos} speed={speed} lean={lean} press={press} uid={uid} active={i === active} />
        ))}
        <span className="sr-only" aria-live="polite">{cur.name}: {cur.title}</span>
      </motion.div>
      <div className="relative mt-[2cqw] h-[6cqw] text-center" aria-hidden="true">
        <Swap id={cur.title} className="text-[3.6cqw] font-medium tracking-tight text-mute">{cur.title}</Swap>
      </div>
    </div>
  )
}
