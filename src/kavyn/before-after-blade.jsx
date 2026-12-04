'use client'

import { useCallback, useEffect, useId, useRef } from 'react'
import { useAnimationFrame, useMotionValue, useReducedMotion, useSpring, useVelocity } from 'motion/react'

// Before / After Blade: drag the edge between two photos. The edge bends toward your pointer, the photo it is
// moving into smears sideways with a colour split, and dots spray off it. Every effect is a prop, and it all
// switches off for reduced motion. Written for KavynUI; photos are NASA public domain (see public/compare/CREDITS.txt).

const SCENES = {
  europe: { before: '/compare/europe-day.jpg', after: '/compare/europe-night.jpg', beforeLabel: 'Day', afterLabel: 'Night', alt: 'Europe and North Africa from orbit' },
  asia: { before: '/compare/asia-day.jpg', after: '/compare/asia-night.jpg', beforeLabel: 'Day', afterLabel: 'Night', alt: 'India and East Asia from orbit' },
  americas: { before: '/compare/americas-day.jpg', after: '/compare/americas-night.jpg', beforeLabel: 'Day', afterLabel: 'Night', alt: 'The Americas from orbit' },
}

const N = 30
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export default function BeforeAfterBlade({ scene = 'europe', before = '', after = '', beforeLabel = '', afterLabel = '', initial = 50, rounded = 24, bend = 18, drift = 10, blur = 6, aberration = 3, dots = true, density = 4, className = '' }) {
  const S = SCENES[scene] || SCENES.europe
  const src = { before: before || S.before, after: after || S.after, bl: beforeLabel || S.beforeLabel, al: afterLabel || S.afterLabel }
  const reduce = useReducedMotion()
  const fid = useId().replace(/[^a-z0-9]/gi, '')
  const box = useRef(null), beforeEl = useRef(null), beforeIn = useRef(null), afterIn = useRef(null)
  const line = useRef(null), grip = useRef(null), canvas = useRef(null), labelB = useRef(null), labelA = useRef(null)
  const blurEl = useRef(null), offR = useRef(null), offB = useRef(null)
  const drag = useRef(false)
  const live = useRef({ bend: 0, grab: 1, last: '', filt: 'none', parts: [], w: 0, h: 0, dpr: 1 })

  const start = clamp(Number(initial) || 50, 0, 100)
  const target = useMotionValue(start)
  const p = useSpring(target, { stiffness: 240, damping: 30, mass: 0.8 })
  const vel = useVelocity(p)
  const pyT = useMotionValue(0.5)
  const py = useSpring(pyT, { stiffness: 190, damping: 26 })

  const moveTo = useCallback((clientX, clientY) => {
    const r = box.current?.getBoundingClientRect()
    if (!r || !r.width) return
    if (clientX != null) target.set(clamp(((clientX - r.left) / r.width) * 100, 0, 100))
    if (clientY != null) pyT.set(clamp((clientY - r.top) / r.height, 0.12, 0.88))
  }, [target, pyT])

  // Keep the dot canvas sharp at the real size of the box.
  useEffect(() => {
    const el = box.current, cv = canvas.current
    if (!el || !cv || typeof ResizeObserver === 'undefined') return
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = el.clientWidth, h = el.clientHeight
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      Object.assign(live.current, { w, h, dpr })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useAnimationFrame((_, deltaMs) => {
    const L = live.current
    const dt = Math.min(0.05, (deltaMs || 16) / 1000)
    const pos = reduce ? target.get() : p.get()
    const v = reduce ? 0 : vel.get() // percent of width per second
    const cy = py.get()
    // Bend follows how fast you are dragging, then settles back to a straight edge.
    const wantBend = clamp(v / 170, -1, 1) * bend
    L.bend += (wantBend - L.bend) * (1 - Math.exp(-dt * 13))
    const b = reduce ? 0 : L.bend
    const pts = []
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const g = Math.exp(-((t - cy) ** 2) / (2 * 0.2 * 0.2))
      pts.push([clamp(pos + b * g, -30, 130), t * 100])
    }
    const poly = `polygon(0 0,${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')},0 100%)`
    // Nothing moved: skip the DOM writes.
    const speed = Math.abs(v)
    const dir = v >= 0 ? 1 : -1
    const k = reduce ? 0 : clamp(speed / 200, 0, 1)
    if (poly !== L.last || k > 0.01 || L.parts.length) {
      L.last = poly
      if (beforeEl.current) beforeEl.current.style.clipPath = poly
      if (line.current) line.current.setAttribute('points', pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '))
      const edge = pts[Math.round(cy * N)] || pts[N >> 1]
      L.grab += ((drag.current ? 1.12 : 1) - L.grab) * (1 - Math.exp(-dt * 16))
      if (grip.current) {
        grip.current.style.left = `${edge[0]}%`
        grip.current.style.top = `${cy * 100}%`
        grip.current.style.transform = `translate(-50%,-50%) scale(${L.grab.toFixed(3)})`
      }
      if (labelB.current) labelB.current.style.opacity = String(clamp((pos - 10) / 14, 0, 1))
      if (labelA.current) labelA.current.style.opacity = String(clamp((90 - pos) / 14, 0, 1))
      if (box.current) box.current.setAttribute('aria-valuenow', String(Math.round(pos)))

      // The photo the edge is moving into: blur along the motion, split red and blue, slide a little.
      const filt = k > 0.02 && (blur > 0 || aberration > 0) ? `url(#${fid})` : 'none'
      if (filt !== 'none') {
        blurEl.current?.setAttribute('stdDeviation', `${(blur * k).toFixed(2)} 0`)
        offR.current?.setAttribute('dx', (aberration * k).toFixed(2))
        offB.current?.setAttribute('dx', (-aberration * k).toFixed(2))
      }
      const slide = (dir * drift * k).toFixed(2)
      const hit = dir > 0 ? afterIn.current : beforeIn.current
      const other = dir > 0 ? beforeIn.current : afterIn.current
      if (hit) { hit.style.filter = filt; hit.style.transform = `translate3d(${slide}px,0,0)` }
      if (other) { other.style.filter = 'none'; other.style.transform = `translate3d(${(-dir * drift * k * 0.35).toFixed(2)}px,0,0)` }
      L.filt = filt
    }

    // Dots off the edge.
    const cv = canvas.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    if (dots && !reduce && k > 0.04) {
      const n = Math.min(6, Math.round(k * density * dt * 60 * 0.5 + Math.random()))
      for (let i = 0; i < n && L.parts.length < 160; i++) {
        const t = clamp(cy + (Math.random() - 0.5) * 0.7, 0.02, 0.98)
        const e = pts[Math.round(t * N)]
        L.parts.push({ x: (e[0] / 100) * L.w, y: (e[1] / 100) * L.h, vx: -dir * (40 + Math.random() * 150), vy: (Math.random() - 0.5) * 90, life: 0, max: 0.45 + Math.random() * 0.6, r: 0.8 + Math.random() * 1.8 })
      }
    }
    if (!L.parts.length) { if (L.dirty) { ctx.clearRect(0, 0, cv.width, cv.height); L.dirty = false } return }
    L.dirty = true
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0)
    ctx.clearRect(0, 0, L.w, L.h)
    L.parts = L.parts.filter((q) => (q.life += dt) < q.max)
    for (const q of L.parts) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - dt * 2.2; q.vy *= 1 - dt * 2.2
      ctx.globalAlpha = (1 - q.life / q.max) * 0.9
      ctx.fillStyle = '#fff'
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.2832); ctx.fill()
    }
    ctx.globalAlpha = 1
  })

  const onKey = (e) => {
    const step = e.shiftKey ? 10 : 3
    const cur = target.get()
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') target.set(clamp(cur - step, 0, 100))
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') target.set(clamp(cur + step, 0, 100))
    else if (e.key === 'Home') target.set(0)
    else if (e.key === 'End') target.set(100)
    else return
    e.preventDefault()
  }

  const initPoly = `polygon(0 0,${start}% 0,${start}% 100%,0 100%)`
  const img = 'pointer-events-none absolute left-[-4%] top-[-4%] h-[108%] w-[108%] max-w-none select-none object-cover will-change-transform'
  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Before and after comparison"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(start)}
      aria-valuetext={`${src.bl} to ${src.al}`}
      onKeyDown={onKey}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); moveTo(e.clientX, e.clientY) }}
      onPointerMove={(e) => { if (drag.current) moveTo(e.clientX, e.clientY); else pyT.set(clamp((e.clientY - box.current.getBoundingClientRect().top) / box.current.clientHeight, 0.12, 0.88)) }}
      onPointerUp={() => { drag.current = false }}
      onPointerCancel={() => { drag.current = false }}
      style={{ borderRadius: rounded, touchAction: 'pan-y', cursor: 'ew-resize' }}
      className={`relative aspect-[4/3] w-full max-w-[440px] select-none overflow-hidden border border-line bg-panel outline-none focus-visible:ring-2 focus-visible:ring-tx ${className}`}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <filter id={fid} x="-8%" y="0" width="116%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur ref={blurEl} in="SourceGraphic" stdDeviation="0 0" result="b" />
            <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset ref={offR} in="r" dx="0" result="ro" />
            <feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="bl" />
            <feOffset ref={offB} in="bl" dx="0" result="blo" />
            <feBlend in="ro" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="blo" mode="screen" />
          </filter>
        </defs>
      </svg>

      <div className="absolute inset-0 overflow-hidden"><div ref={afterIn} className="absolute inset-0"><img src={src.after} alt={`${S.alt}, ${src.al}`} draggable={false} decoding="async" className={img} /></div></div>
      <div ref={beforeEl} className="absolute inset-0 overflow-hidden" style={{ clipPath: initPoly }}>
        <div ref={beforeIn} className="absolute inset-0"><img src={src.before} alt={`${S.alt}, ${src.bl}`} draggable={false} decoding="async" className={img} /></div>
      </div>

      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 5px rgba(255,255,255,.55))' }}>
        <polyline ref={line} points={`${start},0 ${start},100`} fill="none" stroke="#fff" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />

      <div ref={grip} className="pointer-events-none absolute grid size-10 place-items-center rounded-full bg-white/95 text-black shadow-[0_6px_22px_rgba(0,0,0,.45)]" style={{ left: `${start}%`, top: '50%', transform: 'translate(-50%,-50%)' }}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 7-5 5 5 5M15 7l5 5-5 5" /></svg>
      </div>
      <span ref={labelB} className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">{src.bl}</span>
      <span ref={labelA} className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">{src.al}</span>
    </div>
  )
}
