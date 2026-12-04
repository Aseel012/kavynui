'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'

// Company card: a business card you can restyle. Hover it and it tilts, with a glow, grain, brighter mandala and
// dust revealed under the pointer. The settings button opens a panel: pick a gradient and a motif, or press
// Customize to edit the name and the email, then Save. Controls use theme classes; the card is always a coloured
// surface and its text colour follows the gradient. Drawing happens in a 425 x 243 box that scales with the card.
//
// Fonts need no setup: Figtree (text) and Newsreader (name) are embedded below as small Latin subsets (SIL OFL)
// and loaded through an inline @font-face (the site CSP allows data: fonts and inline styles). Without them
// the card falls back to Inter / system sans and Georgia.

const W = 425, H = 243
const SANS = "'KavynCard Figtree', 'Figtree Variable', 'Inter Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
const SERIF = "'KavynCard Newsreader', 'Newsreader Variable', ui-serif, Georgia, 'Times New Roman', serif"

const DARK = { name: '#ffffff', soft: 'rgb(195,197,211)', mid: 'rgb(220,222,232)', dust: '#ffffff', accent: '#f5b8d0', hi: 0.18, ring: 0.06, pill: 'rgba(255,255,255,.07)', pillRing: 'rgba(255,255,255,.3)' }
const LIGHT = { name: 'rgb(31,31,31)', soft: 'rgb(74,75,87)', mid: 'rgb(61,61,61)', dust: 'rgb(61,75,184)', accent: 'rgb(213,101,15)', hi: 0.6, ring: 0.3, pill: 'rgba(0,0,0,.05)', pillRing: 'rgba(0,0,0,.25)' }

const GRADIENTS = [
  { id: 'dusk', name: 'Dusk', t: DARK, bg: 'radial-gradient(55% 75% at 105% 105%, rgba(243,136,88,.85), rgba(230,101,27,.35) 35%, transparent 70%), radial-gradient(70% 90% at 85% 70%, rgba(167,192,241,.55), transparent 65%), linear-gradient(115deg, #14142b 0%, #1e2033 30%, #2f2f8f 62%, #556adc 100%)' },
  { id: 'night', name: 'Night', t: DARK, bg: 'radial-gradient(60% 90% at 50% 100%, rgb(61,50,171), transparent 70%), linear-gradient(rgb(20,20,43), rgb(30,32,51))' },
  { id: 'twilight', name: 'Twilight', t: DARK, bg: 'linear-gradient(rgb(19,18,30) 0%, rgb(165,187,252) 116.55%)' },
  { id: 'spectrum', name: 'Spectrum', t: DARK, bg: 'linear-gradient(rgb(28,31,74) 0%, rgb(61,75,184) 30%, rgb(167,192,241) 55%, rgb(249,187,158) 75%, rgb(243,136,88) 90%, rgb(230,101,27) 100%)' },
  { id: 'periwinkle', name: 'Periwinkle', t: LIGHT, bg: 'linear-gradient(rgb(232,239,252) 0%, rgb(210,223,249) 40%, rgb(253,220,206) 80%, rgb(249,187,158) 100%)' },
  { id: 'sky', name: 'Sky', t: LIGHT, bg: 'linear-gradient(rgb(244,247,255) 0%, rgb(190,210,255) 100%)' },
  { id: 'cream', name: 'Cream', t: LIGHT, bg: 'linear-gradient(rgb(242,209,183) 0%, rgb(249,231,187) 100%)' },
  { id: 'sage', name: 'Sage', t: LIGHT, bg: 'linear-gradient(rgb(220,234,206) 0%, rgb(202,206,197) 100%)' },
]

// Petal mandala: n circles of radius r whose centres sit on a ring of radius d around (cx, cy), plus a small hub.
const petals = (n, r, d, cx, cy, hub) => (
  <>
    {Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return <circle key={i} cx={cx + Math.cos(a) * d} cy={cy + Math.sin(a) * d} r={r} />
    })}
    {hub ? <circle cx={cx} cy={cy} r={hub} /> : null}
  </>
)
const ring = (n, rx, ry, cx, cy) =>
  Array.from({ length: n }, (_, i) => (
    <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${(i * 180) / n} ${cx} ${cy})`} />
  ))

const MOTIFS = [
  { id: 'mandala', vb: '26 -32 200 200', name: 'Mandala', draw: () => petals(12, 50, 50, 126, 68, 27) },
  { id: 'mandala-rising', vb: '22 60 380 380', name: 'Mandala rising', draw: () => petals(14, 95, 95, 212, 250, 40) },
  { id: 'mandala-corner', vb: '206 -54 248 248', name: 'Mandala corner', draw: () => petals(12, 62, 62, 330, 70, 30) },
  { id: 'gateway', vb: '42 -110 340 353', name: 'Concentric gateway', draw: () => [1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${212 - i * 34} 243V${200 - i * 28}a${i * 34} ${i * 34} 0 0 1 ${i * 68} 0V243`} />) },
  { id: 'arch', vb: '150 58 124 185', name: 'Gateway arch', draw: () => (<><path d="M150 243V120a62 62 0 0 1 124 0V243" /><path d="M175 243V125a37 37 0 0 1 74 0V243" /></>) },
  { id: 'glow', vb: '92 68 240 175', name: 'Gateway glow', glow: true, draw: () => <path d="M150 243V130a62 62 0 0 1 124 0V243" /> },
  { id: 'medallion', vb: '142 51 140 140', name: 'Gateway medallion', draw: () => (<><circle cx="212" cy="121" r="70" />{ring(12, 60, 24, 212, 121)}</>) },
  { id: 'none', name: 'No motif', draw: () => null },
]

// Dust: fixed pseudo-random specks (same on server and client). 75% are 1.25px, 25% are 2px, 16% take the accent colour.
const SPECKS = (() => {
  let x = 7
  const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 70 }, () => ({ l: rnd() * 100, t: rnd() * 100, o: 0.35 + rnd() * 0.65, s: rnd() < 0.25 ? 2 : 1.25, a: rnd() < 0.16 }))
})()
const spot = 'radial-gradient(30% 52% at var(--px) var(--py), #000 0%, rgba(0,0,0,0.55) 45%, transparent 100%)'
const clamp01 = (v) => Math.min(1, Math.max(0, v))
const SPRING = { type: 'spring', stiffness: 380, damping: 32 }
const LABEL = { type: 'spring', stiffness: 520, damping: 36 }

// Sound: tiny UI sounds embedded as data (no network). Click 003 by Kenney via soundcn, CC0. To add the hover sound later,
// paste its data URI into SOUNDS.hover and nothing else needs to change. Sounds only play after a user gesture,
// never under prefers-reduced-motion, and can be turned off with the `sound={false}` prop.
const SOUNDS = { get click() { return CLICK_URI }, hover: null }
const VOLUME = { click: 0.9, hover: 0.5 }
const sx = { ctx: null, buf: {}, unlocked: false }
const playSound = (name) => {
  if (typeof window === 'undefined' || !SOUNDS[name]) return
  if (name !== 'click' && !sx.unlocked) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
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

const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')
const pick = (v, list, fallback) => {
  const i = typeof v === 'number' ? v : list.findIndex((x) => x.id === v)
  return Number.isInteger(i) && i >= 0 && i < list.length ? i : fallback
}
const splitMail = (v) => {
  const s = text(v, 80), at = s.lastIndexOf('@')
  return at > 0 ? [s.slice(0, at), s.slice(at)] : [s, '']
}

// A button label that slides up and blurs out while the next one slides in from below.
function Label({ children }) {
  return (
    <span className="relative inline-block">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={children}
          className="inline-block"
          initial={{ y: 16, opacity: 0, filter: 'blur(2px)' }}
          animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
          exit={{ y: -16, opacity: 0, filter: 'blur(2px)' }}
          transition={LABEL}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

// Text that turns into an input when editing. A hidden mirror gives the input its width; a soft pill sits behind it.
function Edit({ editing, value, onChange, label, max, pill, suffix, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (editing && ref.current) { ref.current.focus({ preventScroll: true }); const n = ref.current.value.length; ref.current.setSelectionRange(n, n) }
  }, [editing])
  if (!editing) return children
  return (
    <span className="relative inline-flex items-baseline">
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-[0.9cqw] -inset-y-[0.15cqw] rounded-[1.1cqw]"
        style={{ background: pill.pill, boxShadow: `inset 0 0 0 .5px ${pill.pillRing}` }}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={SPRING}
      />
      <span className="relative inline-grid min-w-[2ch]">
        <span aria-hidden="true" className="invisible whitespace-pre [grid-area:1/1]">{value || ' '}</span>
        <input
          ref={ref}
          aria-label={label}
          value={value}
          size={1}
          maxLength={max}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          className="m-0 w-full min-w-0 border-0 bg-transparent p-0 text-inherit outline-none [font:inherit] [grid-area:1/1] [letter-spacing:inherit]"
          style={{ caretColor: 'currentColor' }}
        />
      </span>
      {suffix ? <span className="relative">{suffix}</span> : null}
    </span>
  )
}

/**
 * @param {{ brand?: any, tagline?: any, city?: any, name?: any, role?: any, site?: any, email?: any, gradient?: any, motif?: any, onSave?: any, sound?: any, className?: any }} props
 */
export default function CompanyCard({
  brand = 'kavyn',
  tagline = 'Components you copy and own',
  city = 'Nagpur',
  name = 'Aseel',
  role = 'Founder',
  site = 'kavynui.com',
  email = 'hello@kavynui.com',
  gradient = 'dusk',
  motif = 'mandala',
  onSave = undefined,
  sound = true,
  className = '',
}) {
  // Props are untrusted: bad ids fall back to the first option, text is capped.
  const [g, setG] = useState(() => pick(gradient, GRADIENTS, 0))
  const [m, setM] = useState(() => pick(motif, MOTIFS, 0))
  const [nm, setNm] = useState(() => text(name, 30))
  const [local, setLocal] = useState(() => splitMail(email)[0])
  const domain = splitMail(email)[1]
  // closed -> panel (gradients and motifs) -> name -> email -> closed
  const [mode, setMode] = useState('closed')
  const uid = useId()
  const cardRef = useRef(null)
  const gearRef = useRef(null)
  const wasOpen = useRef(false)
  const panelId = `${uid}-panel`

  const grad = GRADIENTS[g]
  const mot = MOTIFS[m]
  const t = grad.t
  const open = mode !== 'closed'
  const url = text(site, 40)
  const href = /^[\w.-]+\.[a-z]{2,}$/i.test(url) ? `${'https:'}//${url}` : undefined
  const mail = `${local}${domain}`

  useEffect(() => {
    if (open) { wasOpen.current = true; return }
    if (wasOpen.current) { wasOpen.current = false; const id = requestAnimationFrame(() => gearRef.current?.focus({ preventScroll: true })); return () => cancelAnimationFrame(id) }
  }, [open])

  // Pointer follows a spring-like ease. Everything is written to CSS variables (no React re-render).
  const cur = useRef({ px: 50, py: 50, rx: 0, ry: 0, hv: 0 })
  const tgt = useRef({ px: 50, py: 50, rx: 0, ry: 0, hv: 0 })
  const raf = useRef(0)
  const paint = () => {
    const el = cardRef.current
    if (!el) return
    const c = cur.current, tg = tgt.current
    let moving = false
    for (const k of ['px', 'py', 'rx', 'ry', 'hv']) {
      const d = tg[k] - c[k]
      if (Math.abs(d) > 0.002) { c[k] += d * 0.16; moving = true } else c[k] = tg[k]
    }
    el.style.setProperty('--px', `${c.px}%`)
    el.style.setProperty('--py', `${c.py}%`)
    el.style.setProperty('--hv', String(c.hv))
    el.style.transform = `rotateX(${c.rx}deg) rotateY(${c.ry}deg)`
    raf.current = moving ? requestAnimationFrame(paint) : 0
  }
  const kick = () => { if (!raf.current) raf.current = requestAnimationFrame(paint) }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const tilt = (e) => {
    const el = cardRef.current
    if (!el || e.pointerType === 'touch') return
    const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const r = el.getBoundingClientRect()
    const x = clamp01((e.clientX - r.left) / r.width)
    const y = clamp01((e.clientY - r.top) / r.height)
    const tg = tgt.current
    tg.px = x * 100; tg.py = y * 100; tg.hv = 1
    tg.ry = calm ? 0 : (x - 0.5) * 14
    tg.rx = calm ? 0 : -(y - 0.5) * 12
    if (calm) { cur.current.px = tg.px; cur.current.py = tg.py }
    kick()
  }
  const untilt = () => { const tg = tgt.current; tg.hv = 0; tg.rx = 0; tg.ry = 0; kick() }

  const save = () => {
    setMode('closed')
    if (typeof onSave === 'function') onSave({ name: nm, email: mail, gradient: grad.id, motif: mot.id })
  }
  const press = () => { sx.unlocked = true; if (sound !== false) playSound('click') }
  const hover = () => { if (sound !== false) playSound('hover') }
  const primary = () => { press(); go() }
  const go = () => (mode === 'panel' ? save() : mode === 'name' ? setMode('email') : save())
  const secondary = () => { press(); back() }
  const back = () => setMode(mode === 'panel' ? 'name' : mode === 'name' ? 'panel' : 'name')
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); if (mode === 'email') setMode('name'); else if (mode === 'name') setMode('panel'); else if (mode === 'panel') setMode('closed') }
    else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); primary() }
  }
  const spotlight = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--sx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--sy', `${e.clientY - r.top}px`)
  }

  const ringCls = 'outline-none focus-visible:ring-2 focus-visible:ring-[#556adc] focus-visible:ring-offset-2 focus-visible:ring-offset-bg'
  const labels = mode === 'panel' ? ['Customize', 'Save'] : mode === 'name' ? ['Back', 'Next'] : ['Back', 'Save']
  const enter = (delay) => ({ initial: { y: 13, opacity: 0 }, animate: { y: 0, opacity: 1 }, exit: { y: 8, opacity: 0, transition: { duration: 0.15 } }, transition: { ...SPRING, delay } })
  const swatchOn = mode === 'panel'

  return (
    <MotionConfig reducedMotion="user">
      <CardFonts />
      <div className={`relative mx-auto w-full max-w-[520px] px-4 py-24 ${className}`} onKeyDown={onKey} onPointerDownCapture={() => { sx.unlocked = true }}>
        <AnimatePresence>
          {!open && (
            <motion.button
              ref={gearRef}
              type="button"
              aria-label="Customise card"
              aria-expanded={false}
              aria-controls={panelId}
              onClick={() => setMode('panel')}
              initial={{ scale: 0.6, rotate: 30, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0.6, rotate: 30, opacity: 0 }}
              transition={SPRING}
              whileTap={{ scale: 0.94 }}
              className={`absolute right-2 top-2 z-20 grid size-10 place-items-center rounded-full border border-line bg-panel text-tx shadow-[inset_0_1px_0_rgba(255,255,255,.6)] ${ringCls}`}
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                <circle cx="15" cy="7" r="2" />
                <circle cx="9" cy="17" r="2" />
              </svg>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.div className="relative mx-auto w-full max-w-[425px]" animate={{ y: open ? -88 : 0 }} transition={SPRING}>
          <div className="w-full [perspective:1200px]">
            <div
              ref={cardRef}
              onPointerMove={tilt}
              onPointerLeave={untilt}
              className="relative aspect-[1.75/1] w-full select-none overflow-hidden rounded-[24px] [container-type:inline-size] [transform-style:preserve-3d]"
              style={{ '--px': '50%', '--py': '50%', '--hv': 0, color: t.name, boxShadow: '0 24px 40px -12px rgba(20,20,43,0.35), 0 0 40px rgba(0,0,0,0.06)', WebkitFontSmoothing: 'antialiased' }}
            >
              <AnimatePresence initial={false}>
                <motion.div key={grad.id} aria-hidden="true" className="absolute inset-0" style={{ background: grad.bg }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} />
              </AnimatePresence>
              {/* soft colour glow that follows the pointer */}
              <div aria-hidden="true" className="pointer-events-none absolute aspect-[1.3/1] w-[78%] -translate-x-1/2 -translate-y-1/2 mix-blend-screen blur-[22px]"
                style={{ left: 'var(--px)', top: 'var(--py)', opacity: 'var(--hv)', background: 'radial-gradient(28% 34% at 50% 52%, rgba(96,170,150,.32) 0%, transparent 100%), radial-gradient(42% 48% at 54% 46%, rgba(110,140,210,.26) 0%, transparent 100%), radial-gradient(34% 40% at 30% 62%, rgba(150,105,70,.30) 0%, transparent 100%), radial-gradient(30% 36% at 66% 30%, rgba(170,100,130,.18) 0%, transparent 100%)' }} />
              {/* film grain, only under the pointer */}
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full mix-blend-overlay" style={{ opacity: 'calc(var(--hv) * 0.35)', WebkitMaskImage: spot, maskImage: spot }}>
                <filter id={`${uid}-n`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.4 -0.2" /></filter>
                <rect width="100%" height="100%" filter={`url(#${uid}-n)`} />
              </svg>
              {/* motif and dust cross-fade with a small scale when the gradient or motif changes */}
              <AnimatePresence initial={false}>
                <motion.div
                  key={`${g}-${m}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.02 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                >
                  <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
                    {mot.glow && (
                      <>
                        <defs>
                          <radialGradient id={`${uid}-glow`}>
                            <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
                            <stop offset="1" stopColor="#fff" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <circle cx="212" cy="200" r="120" fill={`url(#${uid}-glow)`} />
                      </>
                    )}
                    <g fill="none" stroke={t.name} strokeWidth="0.8" opacity="0.16">{mot.draw()}</g>
                  </svg>
                  <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" style={{ opacity: 'var(--hv)', WebkitMaskImage: spot, maskImage: spot }}>
                    <g fill="none" stroke={t.name} strokeWidth="0.9" opacity="0.5">{mot.draw()}</g>
                  </svg>
                  <div className="absolute inset-0" style={{ opacity: 'var(--hv)', WebkitMaskImage: spot, maskImage: spot }}>
                    {SPECKS.map((p, i) => (
                      <span key={i} className="absolute rounded-full" style={{ left: `${p.l}%`, top: `${p.t}%`, width: p.s, height: p.s, background: p.a ? t.accent : t.dust, opacity: p.o }} />
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
              {/* thin rainbow rim that brightens on hover */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[24px] p-px" style={{ opacity: 'calc(0.25 + var(--hv) * 0.35)', background: 'conic-gradient(from 200deg, #a7c0f1, #78dcbe, #f9bb9e, #e6651b, #8f7ae6, #a7c0f1)', WebkitMask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)', mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }} />
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[24px]" style={{ boxShadow: `inset 0 1px 0 rgba(255,255,255,${t.hi}), inset 0 0 0 1px rgba(255,255,255,${t.ring})` }} />

              <div className="relative z-10 isolate flex h-full flex-col justify-between" style={{ padding: '7cqw', fontFamily: SANS, fontWeight: 425 }}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col" style={{ gap: '1.6cqw' }}>
                    <div role="img" aria-label={text(brand, 20)} style={{ height: '3.4cqw', fontSize: '5.2cqw', lineHeight: '3.4cqw', fontWeight: 600, letterSpacing: '-0.04em', whiteSpace: 'nowrap' }}>{text(brand, 20)}</div>
                    <p className="m-0 leading-tight transition-colors duration-300" style={{ fontSize: '2.7cqw', color: t.soft }}>{text(tagline, 40)}</p>
                  </div>
                  <p className="m-0 leading-tight transition-colors duration-300" style={{ fontSize: '2.5cqw', color: t.mid }}>{text(city, 24)}</p>
                </div>

                <div className="flex items-end justify-between gap-4">
                  <div className="flex min-w-0 flex-col items-start" style={{ gap: '0.8cqw' }}>
                    <span className="max-w-full transition-colors duration-300" style={{ fontFamily: SERIF, fontSize: '4.6cqw', fontWeight: 525, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                      <Edit editing={mode === 'name'} value={nm} onChange={(v) => setNm(v.slice(0, 30))} label="Name" max={30} pill={t}>
                        <span className="block truncate">{nm}</span>
                      </Edit>
                    </span>
                    <p className="m-0 truncate leading-tight transition-colors duration-300" style={{ fontSize: '2.6cqw', color: t.soft }}>{text(role, 30)}</p>
                  </div>
                  <div className="flex min-w-0 flex-col items-end text-right leading-tight transition-colors duration-300" style={{ gap: '0.6cqw', fontSize: '2.5cqw', color: t.mid }}>
                    {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="max-w-full truncate hover:underline" style={{ color: 'inherit' }}>{url}</a> : <span>{url}</span>}
                    <Edit editing={mode === 'email'} value={local} onChange={(v) => setLocal(v.replace(/[^\w.+-]/g, '').slice(0, 30))} label="Email name" max={30} pill={t} suffix={domain}>
                      {mail ? <a href={`mailto:${mail}`} className="max-w-full truncate hover:underline" style={{ color: 'inherit' }}>{mail}</a> : null}
                    </Edit>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <AnimatePresence>
            {open && (
              <div id={panelId} className="absolute left-1/2 top-[calc(100%+28px)] flex w-[min(326px,100%)] -translate-x-1/2 flex-col items-stretch">
                <div className="flex gap-2.5">
                  <motion.button
                    {...enter(0)}
                    type="button"
                    onClick={secondary}
                    onPointerEnter={hover}
                    whileTap={{ scale: 0.98 }}
                    className={`h-11 flex-1 overflow-hidden rounded-full border border-line bg-panel text-sm text-tx shadow-[inset_0_1px_0_rgba(255,255,255,.6)] ${ringCls}`}
                    style={{ fontWeight: 525 }}
                  >
                    <Label>{labels[0]}</Label>
                  </motion.button>
                  <motion.button
                    {...enter(0.08)}
                    type="button"
                    onClick={primary}
                    onPointerEnter={hover}
                    onPointerMove={spotlight}
                    whileTap={{ scale: 0.98 }}
                    className={`group relative h-11 flex-1 overflow-hidden rounded-full bg-tx text-sm text-bg shadow-[inset_0_1px_0_rgba(255,255,255,.4)] ${ringCls}`}
                    style={{ fontWeight: 525 }}
                  >
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: 'radial-gradient(120px 80px at var(--sx, 50%) var(--sy, 50%), color-mix(in srgb, currentColor 30%, transparent), transparent 70%)' }} />
                    <Label>{labels[1]}</Label>
                  </motion.button>
                </div>
                <motion.div
                  className="-m-1 overflow-hidden p-1"
                  initial={false}
                  animate={{ height: swatchOn ? 'auto' : 0, marginTop: swatchOn ? 16 : -4 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 32 }}
                  inert={!swatchOn}
                >
                  <div className="flex flex-col gap-5">
                    {[
                      { label: 'Card gradient', items: GRADIENTS, cur: g, set: setG, off: 0 },
                      { label: 'Card motif', items: MOTIFS, cur: m, set: setM, off: 8 },
                    ].map((grp) => (
                      <div key={grp.label} role="group" aria-label={grp.label} className="grid grid-cols-8 gap-[min(10px,2.4cqw)] [container-type:inline-size]">
                        {grp.items.map((x, i) => (
                          <motion.button
                            key={x.id}
                            type="button"
                            aria-label={x.name}
                            title={x.name}
                            aria-pressed={i === grp.cur}
                            onClick={() => grp.set(i)}
                            initial={{ y: 10, scale: 0.4, opacity: 0 }}
                            animate={swatchOn ? { y: 0, scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 420, damping: 20, delay: 0.3 + (grp.off + i) * 0.03 } } : { y: 10, scale: 0.4, opacity: 0, transition: { duration: 0.15 } }}
                            className={`relative aspect-square w-full max-w-8 justify-self-center rounded-full ${ringCls}`}
                          >
                            {(() => {
                              const on = i === grp.cur
                              const bg = grp.off ? GRADIENTS[0].bg : x.bg
                              // Each motif is shown fitted whole, centred, in a 22px box (like the original's swatch icons).
                              const art = grp.off ? (
                                x.id === 'none' ? (
                                  <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[1.5px] w-[70%] -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-white" style={{ opacity: 0.7 }} />
                                ) : (
                                  <svg viewBox={x.vb} preserveAspectRatio="xMidYMid meet" className="absolute inset-[5px] size-[calc(100%-10px)] overflow-visible [&_*]:[vector-effect:non-scaling-stroke]" style={{ opacity: 0.85 }} aria-hidden="true">
                                                                        <g fill="none" stroke="#fff" strokeWidth="0.8">{x.draw()}</g>
                                  </svg>
                                )
                              ) : null
                              // Selected: the ring is a real transparent gap (cut with a mask), so it shows whatever surface
                              // the swatch sits on. Outer band r 13-16, gap r 11-13, inner disc r 0-11 (of a 16px radius).
                              const outer = on ? 'radial-gradient(closest-side, transparent 80.6%, #000 81.3%)' : undefined
                              const inner = 'radial-gradient(closest-side, #000 68.2%, transparent 68.9%)'
                              return (
                                <>
                                  <span className="absolute inset-0 overflow-hidden rounded-full" style={{ background: bg, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)', WebkitMaskImage: outer, maskImage: outer }}>
                                    {on ? null : art}
                                  </span>
                                  {on ? (
                                    <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: bg, WebkitMaskImage: inner, maskImage: inner }} initial={{ scale: 1.2, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING}>
                                      {art}
                                    </motion.span>
                                  ) : null}
                                </>
                              )
                            })()}
                          </motion.button>
                        ))}
                      </div>
                    ))}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  )
}

const CLICK_URI = 'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYyLjMuMTAwAAAAAAAAAAAAAAD/+1DAAAAAAAAAAAAAAAAAAAAAAABJbmZvAAAADwAAAAIAAAJxAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr//////////////////////////////////////////////////////////////////wAAAABMYXZjNjIuMTEAAAAAAAAAAAAAAAAkBYYAAAAAAAACcU7MYgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//tQxAAACghZUlTHgAGDlWufHzAAAVWgJg3EszX3mlF95pSk7enve+GBDEMNMg4R8BLACwAsA7BVjjOhDEMQxWKx5EcJwfB/KBiU8/wI7QH+BHaA/ynv6PB8/LgQEMgD78CHO/oGiAIBAQBAYFAA1hDi4z22DmJ7Et+PSEd1f8Y4PmLI5uDYKAWyCmBlSZJ3gAmD0RBEUDS/HKFzC5iZIr/5FTIvE0Yl3/8ipkXi8Yl0u/xEFQVER7/WCoiCoKiL/4VBURPOqgAQuacbblgZh//7UsQEg8aUBv9cMIAgAAA0gAAABIKqErhFDZUNQ7PRK4S8s8r1HiuGlHuSnenrcW9yvO/PcFflep5XqPKfrO9NTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
const FONT_CSS = `@font-face{font-family:'KavynCard Figtree';font-style:normal;font-weight:400 650;font-display:swap;src:url(data:font/woff2;base64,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) format('woff2')}@font-face{font-family:'KavynCard Newsreader';font-style:normal;font-weight:400 650;font-display:swap;src:url(data:font/woff2;base64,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) format('woff2')}`

// Adds the card's fonts to the page once, without injecting raw HTML.
function CardFonts() {
  useEffect(() => {
    if (document.getElementById('kc-card-fonts')) return
    const el = document.createElement('style')
    el.id = 'kc-card-fonts'
    el.textContent = FONT_CSS
    document.head.appendChild(el)
  }, [])
  return null
}
