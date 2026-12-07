'use client'

import { useEffect, useRef, useState } from 'react'

// Plush animated bot avatars drawn on a plain 2D canvas: eighteen shapes with living faces that look
// around, hop while they work and doze between tasks. No WebGL and no animation library — one canvas
// per bot, a small rig that cross-animates state changes, squash-and-stretch jumps, and a faux-fur
// shading pass. Eyes follow a nearby pointer and a click makes the bot hop and turn round.
// Respects prefers-reduced-motion (still pose) and pauses offscreen.

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)

// deterministic per-bot randomness (seed offsets so a row does not blink in unison)
const mulberry = (s) => () => {
  s |= 0; s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ---------- colour ----------
const rgb = (hex) => {
  const h = hex.replace('#', '')
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const luma = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255
const shadeC = (c, amt) => mix(c, amt > 0 ? [255, 255, 255] : [10, 10, 16], Math.abs(amt))
const saturate = (c, f) => {
  const l = luma(c) * 255
  return c.map((v) => clamp(l + (v - l) * f, 0, 255))
}

// ---------- shapes (centred on 0,0, ~64 unit box) ----------
const samplePolar = (r, n = 96) => {
  const pts = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU
    const rr = r(t)
    pts.push({ x: Math.cos(t - Math.PI / 2) * rr, y: Math.sin(t - Math.PI / 2) * rr })
  }
  return pts
}
const smoothPts = (pts, passes = 6) => {
  let p = pts
  for (let k = 0; k < passes; k++) {
    p = p.map((q, i) => {
      const a = p[(i - 1 + p.length) % p.length]
      const b = p[(i + 1) % p.length]
      return { x: (a.x + 2 * q.x + b.x) / 4, y: (a.y + 2 * q.y + b.y) / 4 }
    })
  }
  return p
}
const superRadius = (a, b, p) => (t) => {
  const d = Math.pow(Math.abs(Math.cos(t - Math.PI / 2) / a) ** p + Math.abs(Math.sin(t - Math.PI / 2) / b) ** p, 1 / p)
  return 1 / d
}
const withNormals = (pts) => pts.map((p, i) => {
  const a = pts[(i - 1 + pts.length) % pts.length]
  const b = pts[(i + 1) % pts.length]
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l = Math.hypot(dx, dy) || 1
  return { ...p, nx: dy / l, ny: -dx / l }
})

const SHAPES = {
  clover: () => smoothPts(samplePolar((t) => 24.5 + 5.5 * Math.cos(4 * t)), 2),
  flower: () => smoothPts(samplePolar((t) => 23.5 + 6.5 * Math.cos(6 * t)), 2),
  square: () => samplePolar(superRadius(28, 28, 4)),
  ghost: () => {
    const pts = []
    const R = 26
    for (let i = 0; i <= 40; i++) { // dome, left over the top to the right
      const a = Math.PI + (i / 40) * Math.PI
      pts.push({ x: Math.cos(a) * R, y: -4 + Math.sin(a) * R })
    }
    for (let i = 1; i <= 8; i++) pts.push({ x: R, y: -4 + (i / 8) * 24 }) // right side down
    const bump = (2 * R) / 3 / 2
    for (let w = 0; w < 3; w++) { // scalloped bottom, right to left
      for (let i = 1; i <= 10; i++) {
        const a = (i / 10) * Math.PI
        pts.push({ x: R - (w * 2 + 1) * bump + Math.cos(a) * bump, y: 20 - Math.sin(a) * 7 })
      }
    }
    for (let i = 1; i < 8; i++) pts.push({ x: -R, y: 20 - (i / 8) * 24 }) // left side up
    return smoothPts(pts, 3)
  },
  star: () => smoothPts(samplePolar((t) => 22.5 + 8 * Math.cos(5 * t)), 3),
}

const FACES = {
  ghost: { x: 0, y: -6, gap: 12 }, star: { x: 0, y: 3, gap: 11 },
}
const COLORS = {
  clover: ['#2f9df0', 1.2, 1.59], flower: ['#3ecf5e', 1, 1.5], star: ['#ffd21f', 1.1, 1.84],
  ghost: ['#f2f3f5', 1, 1.1], square: ['#e24ba4', 1, 1.5],
}
const TYPES = Object.keys(SHAPES)

// The default export is the bot living where it belongs: a chat row. The user message lands,
// the bot switches to working while the reply streams in, settles back to idle, and dozes off
// between exchanges. BotAvatar (named export) is the bare avatar.

// view: 120x120 box, body centre (60, 72), ground line y = 102
const VB = 120
const CX = 60
const CY = 72
const GROUND = 102

const tracePath = (ctx, pts) => {
  const n = pts.length
  ctx.beginPath()
  ctx.moveTo((pts[0].x + pts[n - 1].x) / 2, (pts[0].y + pts[n - 1].y) / 2)
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2)
  }
  ctx.closePath()
}

export function BotAvatar({
  type = 'clover',
  path,
  face = 'eyes',
  state = 'default',
  size = 64,
  color,
  brightness,
  saturation,
  ink,
  speed = 1,
  paused = false,
  seed = 0,
  shading = 'fabric',
  shadow,
  highlight,
  light,
  rim,
  hat = 'none',
  glasses = 'none',
  headphones = false,
  bowTie = false,
  accessoryColor = '#2c2c30',
  turn = 1,
  interactive = true,
  jumpHeight = 26,
  jumpTime = 0.68,
  jumpStretch = 1,
  jumpSquash = 1.15,
  jumpEvery = 8,
  jumpSpin = 1,
  jumpLean = 6,
  theme = 'auto',
  label,
  className,
  style,
}) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const S = typeof size === 'number' ? size : parseFloat(size) || 64
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = S * dpr
    canvas.height = S * dpr
    canvas.style.width = typeof size === 'number' ? `${size}px` : size
    canvas.style.height = typeof size === 'number' ? `${size}px` : size

    const st = {
      look: { x: 0, y: 0 }, lookT: { x: 0, y: 0 }, pointer: null, jump: null,
      blink: 0, nextBlink: 2, nextJump: 0.3, nextWander: 1.5, laugh: 0,
      lid: 0, pitch: 0,
    }
    const rnd = mulberry(((seed * 1e4) | 0) + Math.max(TYPES.indexOf(type), 0) * 131 + 7)

    const resolveTheme = () => {
      if (theme !== 'auto') return theme
      let el = canvas
      while (el) {
        const dt = el.dataset?.theme
        if (dt === 'dark' || dt === 'light') return dt
        if (el.classList?.contains('dark')) return 'dark'
        if (el.classList?.contains('light')) return 'light'
        el = el.parentElement
      }
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
    }

    // body colour ramp
    const [baseHex, bB, sB] = COLORS[type] || COLORS.blob
    const bodyHex = color || baseHex
    const bright = clamp(brightness ?? bB, 0.5, 1.5)
    const sat = clamp(saturation ?? sB, 0.5, 2.5)
    const base = shadeC(saturate(rgb(bodyHex), sat), (bright - 1) * 0.8)
    const inkC = ink ? rgb(ink) : luma(base) > 0.52 ? [38, 34, 43] : [245, 243, 238]

    const mode = shading === true ? 'crisp' : shading === false ? 'flat' : shading
    const lightDeg = light ?? (mode === 'fabric' ? 295 : 300)
    const shadowI = shadow ?? (mode === 'fabric' ? 1.15 : 0.35)
    const hiI = highlight ?? (mode === 'fabric' ? 1.45 : 1.3)
    const rimI = rim ?? (mode === 'fabric' ? 0.6 : 0.5)
    const la = (lightDeg * Math.PI) / 180
    const LV = { x: Math.sin(la), y: -Math.cos(la) }

    const hiC = shadeC(base, clamp(0.3 * hiI, 0, 0.7))
    const loC = shadeC(base, -clamp(0.38 * shadowI, 0, 0.8))
    const rimC = shadeC(base, 0.75)

    const shapePts = path ? null : withNormals((SHAPES[type] || SHAPES.blob)())
    const topY = shapePts ? Math.min(...shapePts.map((p) => p.y)) : -26
    const customPath = path ? new Path2D(path) : null
    // custom path helper: draws `path` (100x100 box centred on 50,50) into body space
    const withCustom = (fn) => {
      ctx.save()
      ctx.scale(0.64, 0.64)
      ctx.translate(-50, -50)
      fn(customPath)
      ctx.restore()
    }
    const withShape = (fn) => {
      if (customPath) withCustom(fn)
      else { tracePath(ctx, shapePts); fn() }
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(canvas)

    const onMove = (e) => {
      if (!interactive) return
      const r = canvas.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const d = Math.hypot(dx, dy)
      st.pointer = d < 170 ? { x: clamp((dx / 170) * 6, -4.5, 4.5), y: clamp((dy / 170) * 5, -3.5, 4) } : null
    }
    const onLeave = () => { st.pointer = null }
    const onDown = () => {
      if (!interactive || paused || reduced || state === 'sleeping') return
      if (!st.jump) st.jump = { t: 0, spin: jumpSpin, h: jumpHeight, jt: jumpTime }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('pointerdown', onDown)

    const draw = (pose) => {
      const k = S / VB
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, S, S)
      ctx.scale(k, k)

      // ground shadow
      const dark = resolveTheme() !== 'light'
      const hFrac = clamp(pose.h / Math.max(jumpHeight, 1), 0, 1)
      ctx.save()
      ctx.translate(CX, GROUND)
      ctx.scale(24 * (1 - 0.45 * hFrac) * pose.scaleX, 5.5 * (1 - 0.35 * hFrac))
      ctx.fillStyle = dark ? `rgba(0,0,0,${0.34 * (1 - 0.5 * hFrac)})` : `rgba(15,23,42,${0.16 * (1 - 0.5 * hFrac)})`
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, TAU)
      ctx.fill()
      ctx.restore()

      const bodyTransform = () => {
        ctx.translate(CX, GROUND)
        ctx.scale(pose.scaleX, pose.scaleY)
        ctx.translate(0, -(GROUND - CY) - pose.h)
        ctx.rotate(pose.roll)
        ctx.scale(pose.turnSX, 1)
      }

      // ---- body ----
      ctx.save()
      bodyTransform()
      withShape((p) => {
        const g = ctx.createRadialGradient(LV.x * 18, LV.y * 18 - 4, 4, 0, 0, 52)
        g.addColorStop(0, css(hiC))
        g.addColorStop(0.55, css(base))
        g.addColorStop(1, css(loC))
        ctx.fillStyle = g
        ctx.fill(p)
      })
      // bottom depth
      withShape((p) => {
        ctx.save()
        ctx.clip(p)
        const dg = ctx.createLinearGradient(0, -30, 0, 34)
        dg.addColorStop(0, 'rgba(0,0,0,0)')
        dg.addColorStop(1, css(loC, clamp(0.5 * shadowI, 0, 0.7)))
        ctx.fillStyle = dg
        ctx.fillRect(-60, -60, 120, 120)

        if (mode === 'plastic') {
          const hs = ctx.createRadialGradient(LV.x * 13, LV.y * 13 - 3, 0.5, LV.x * 13, LV.y * 13 - 3, 9)
          hs.addColorStop(0, 'rgba(255,255,255,0.95)')
          hs.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = hs
          ctx.fillRect(-40, -40, 80, 80)
          ctx.save()
          ctx.rotate(-0.5)
          ctx.fillStyle = 'rgba(255,255,255,0.16)'
          ctx.beginPath()
          ctx.roundRect(-14, -26, 7, 24, 3.5)
          ctx.roundRect(-4, -30, 3.4, 28, 1.7)
          ctx.fill()
          ctx.restore()
        } else if (mode === 'smooth') {
          const sg = ctx.createRadialGradient(LV.x * 14, LV.y * 14 - 4, 2, LV.x * 14, LV.y * 14 - 4, 26)
          sg.addColorStop(0, `rgba(255,255,255,${clamp(0.3 * hiI, 0, 0.6)})`)
          sg.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = sg
          ctx.fillRect(-40, -40, 80, 80)
        }
        ctx.restore()
      })

      if (mode === 'fabric' && shapePts) {
        // fuzz haze past the silhouette
        ctx.save()
        tracePath(ctx, shapePts)
        ctx.strokeStyle = css(hiC, 0.16)
        ctx.lineWidth = 5
        ctx.shadowColor = css(hiC, 0.5)
        ctx.shadowBlur = 7
        ctx.stroke()
        ctx.restore()
        // combed hairs along the silhouette
        shapePts.forEach((p, i) => {
          const h1 = mulberry(i * 17 + 3)()
          const h2 = mulberry(i * 31 + 11)()
          if (i % 2 === 0) {
            const len = 1.3 + h1 * 1.9
            const curlA = (h2 - 0.5) * 1.2 + (p.ny < 0 ? 0.35 : -0.15)
            const ca = Math.cos(curlA)
            const sa = Math.sin(curlA)
            ctx.strokeStyle = css(shadeC(base, 0.25 + h2 * 0.25), 0.34)
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + (p.nx * ca - p.ny * sa) * len, p.y + (p.nx * sa + p.ny * ca) * len)
            ctx.stroke()
          }
          if (i % 9 === 0) {
            const len = 2.8 + h1 * 1.8
            ctx.strokeStyle = css(hiC, 0.3)
            ctx.lineWidth = 1.2
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + p.nx * len, p.y + p.ny * len)
            ctx.stroke()
          }
        })
        // back light rim away from the key light
        ctx.save()
        tracePath(ctx, shapePts)
        ctx.clip()
        ctx.translate(-LV.x * 3, -LV.y * 3)
        tracePath(ctx, shapePts)
        ctx.strokeStyle = css(rimC, clamp(0.5 * rimI, 0, 1))
        ctx.lineWidth = 3.2
        ctx.shadowColor = css(rimC, 0.8)
        ctx.shadowBlur = 6
        ctx.stroke()
        ctx.restore()
      } else if (mode === 'plastic' && shapePts) {
        ctx.save()
        ctx.translate(-LV.x * 1.6, -LV.y * 1.6)
        tracePath(ctx, shapePts)
        ctx.strokeStyle = css(rimC, clamp(0.6 * rimI, 0, 1))
        ctx.lineWidth = 2
        ctx.shadowColor = css(rimC, 0.9)
        ctx.shadowBlur = 4
        ctx.stroke()
        ctx.restore()
      } else if (mode === 'crisp' && shapePts) {
        ctx.save()
        ctx.translate(LV.x * 1.6, LV.y * 1.6)
        tracePath(ctx, shapePts)
        ctx.strokeStyle = css(rimC, clamp(0.95 * rimI, 0, 1))
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore() // body transform

      // ---- face + accessories (body space, no turn squash on positions beyond look) ----
      ctx.save()
      ctx.translate(CX, GROUND)
      ctx.scale(pose.scaleX, pose.scaleY)
      ctx.translate(0, -(GROUND - CY) - pose.h)
      ctx.rotate(pose.roll)

      const F = FACES[type] || { x: 0, y: 2, gap: 11 }
      const eyeR = F.r || 4.2
      const fx = F.x + pose.lookX + pose.faceSX
      const fy = F.y + pose.lookY + pose.pitch * 9

      const open = 1 - pose.lid
      ;[-1, 1].forEach((s) => {
        const ex = fx + (s * F.gap) / 2
        if (open > 0.12) {
          ctx.save()
          ctx.translate(ex, fy)
          ctx.scale(pose.faceW, Math.max(open, 0.08))
          ctx.fillStyle = css(inkC)
          ctx.beginPath()
          ctx.arc(0, 0, eyeR, 0, TAU)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,0.9)'
          ctx.beginPath()
          ctx.arc(-eyeR * 0.3, -eyeR * 0.34, eyeR * 0.3, 0, TAU)
          ctx.fill()
          ctx.restore()
        } else {
          ctx.strokeStyle = css(inkC, 0.85)
          ctx.lineWidth = 1.6
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.arc(ex, fy - 1, eyeR * 0.8, 0.15 * Math.PI, 0.85 * Math.PI)
          ctx.stroke()
        }
      })

      if (face === 'mouth') {
        const my = fy + eyeR + 6.5
        if (pose.laugh > 0.05) {
          ctx.fillStyle = css(inkC, 0.9)
          ctx.beginPath()
          ctx.ellipse(fx, my + 1, 4.4, 1 + 3.4 * pose.laugh, 0, 0, TAU)
          ctx.fill()
        } else {
          ctx.strokeStyle = css(inkC, 0.8)
          ctx.lineWidth = 1.5
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.arc(fx, my - 1.2, 3.2, 0.2 * Math.PI, 0.8 * Math.PI)
          ctx.stroke()
        }
      }

      const accLo = shadeC(rgb(accessoryColor), -0.35)
      const accHi = shadeC(rgb(accessoryColor), 0.3)
      if (hat === 'beret') {
        ctx.save()
        ctx.translate(-2, topY - 3)
        ctx.rotate(-0.16)
        const bg = ctx.createLinearGradient(0, -8, 0, 5)
        bg.addColorStop(0, css(accHi))
        bg.addColorStop(1, css(accLo))
        ctx.fillStyle = bg
        ctx.beginPath()
        ctx.ellipse(0, 0, 19, 8.5, 0, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = css(accLo)
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(0, -8)
        ctx.lineTo(1.5, -11)
        ctx.stroke()
        ctx.restore()
      } else if (hat === 'beanie') {
        ctx.save()
        ctx.translate(0, topY + 1)
        const bg = ctx.createLinearGradient(0, -14, 0, 4)
        bg.addColorStop(0, css(accHi))
        bg.addColorStop(1, css(accLo))
        ctx.fillStyle = bg
        ctx.beginPath()
        ctx.arc(0, 0, 21, Math.PI, 0)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = css(accLo)
        ctx.beginPath()
        ctx.roundRect(-21, -2.5, 42, 6, 3)
        ctx.fill()
        ctx.fillStyle = css(accHi)
        ctx.beginPath()
        ctx.arc(0, -21, 4, 0, TAU)
        ctx.fill()
        ctx.restore()
      } else if (hat === 'party') {
        ctx.save()
        ctx.translate(2, topY - 1)
        ctx.rotate(0.14)
        ctx.fillStyle = css(accHi)
        ctx.beginPath()
        ctx.moveTo(-9, 0)
        ctx.lineTo(0, -24)
        ctx.lineTo(9, 0)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = css(accLo)
        ctx.fillRect(-6.4, -8.5, 12.8, 3)
        ctx.fillRect(-3.6, -16, 7.2, 3)
        ctx.fillStyle = '#ffd21f'
        ctx.beginPath()
        ctx.arc(0, -25, 3, 0, TAU)
        ctx.fill()
        ctx.restore()
      } else if (hat === 'crown') {
        ctx.save()
        ctx.translate(0, topY - 1)
        const cg = ctx.createLinearGradient(0, -14, 0, 2)
        cg.addColorStop(0, '#ffe08a')
        cg.addColorStop(1, '#d99a17')
        ctx.fillStyle = cg
        ctx.beginPath()
        ctx.moveTo(-13, 0)
        ctx.lineTo(-13, -8)
        ctx.lineTo(-7.5, -3.5)
        ctx.lineTo(-4, -11)
        ctx.lineTo(0, -4)
        ctx.lineTo(4, -11)
        ctx.lineTo(7.5, -3.5)
        ctx.lineTo(13, -8)
        ctx.lineTo(13, 0)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      if (glasses !== 'none') {
        const gr = eyeR + 3.6
        ctx.strokeStyle = css(inkC, 0.95)
        ctx.lineWidth = 1.7
        ctx.fillStyle = css(inkC, 0.9)
        ;[-1, 1].forEach((s) => {
          const gx = fx + (s * F.gap) / 2
          ctx.beginPath()
          if (glasses === 'round') ctx.arc(gx, fy, gr, 0, TAU)
          else if (glasses === 'square') ctx.roundRect(gx - gr, fy - gr * 0.82, gr * 2, gr * 1.64, 2.5)
          else ctx.roundRect(gx - gr, fy - gr * 0.7, gr * 2, gr * 1.4, 3)
          if (glasses === 'shades') ctx.fill()
          else ctx.stroke()
        })
        ctx.beginPath()
        ctx.moveTo(fx - F.gap / 2 + gr * 0.8, fy - 1)
        ctx.quadraticCurveTo(fx, fy - 3, fx + F.gap / 2 - gr * 0.8, fy - 1)
        ctx.stroke()
      }
      if (headphones) {
        ctx.save()
        ctx.strokeStyle = css(accLo)
        ctx.lineWidth = 4.5
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.arc(0, 2, 27.5, Math.PI * 1.06, Math.PI * 1.94)
        ctx.stroke()
        ;[-1, 1].forEach((s) => {
          ctx.fillStyle = css(rgb(accessoryColor))
          ctx.beginPath()
          ctx.roundRect(s * 27 - 4.5, -2, 9, 14, 4)
          ctx.fill()
          ctx.fillStyle = css(accHi)
          ctx.beginPath()
          ctx.roundRect(s * 27 - 4.5 + (s < 0 ? 1.5 : 0), -2, 3, 14, 1.5)
          ctx.fill()
        })
        ctx.restore()
      }
      if (bowTie) {
        const by = fy + eyeR + 12
        ctx.fillStyle = css(accLo)
        ;[-1, 1].forEach((s) => {
          ctx.beginPath()
          ctx.moveTo(fx, by)
          ctx.lineTo(fx + s * 8.5, by - 4.5)
          ctx.lineTo(fx + s * 8.5, by + 4.5)
          ctx.closePath()
          ctx.fill()
        })
        ctx.fillStyle = css(accHi)
        ctx.beginPath()
        ctx.roundRect(fx - 2.4, by - 2.6, 4.8, 5.2, 1.6)
        ctx.fill()
      }
      ctx.restore()
    }

    let raf = 0
    let last = performance.now()
    const frame = (now) => {
      const dt = clamp((now - last) / 1000, 0, 0.05) * speed
      last = now

      const sleeping = state === 'sleeping'
      const working = state === 'working'
      const thinking = state === 'thinking'
      const notified = state === 'notified'

      st.nextBlink -= dt
      if (st.nextBlink <= 0 && !sleeping) {
        st.blink = 0.13
        st.nextBlink = 2.2 + rnd() * 2.6
      }
      if (st.blink > 0) st.blink -= dt
      const blinkLid = st.blink > 0 ? 1 : 0

      st.nextWander -= dt
      if (st.nextWander <= 0) {
        st.lookT = { x: (rnd() - 0.5) * 7 * turn, y: (rnd() - 0.5) * 3.5 }
        st.nextWander = 1.4 + rnd() * 2
      }
      if (notified) st.lookT = { x: -2, y: -3.4 } // gaze up at the new message
      if (st.pointer) st.lookT = st.pointer
      st.look.x = lerp(st.look.x, st.lookT.x, 1 - Math.exp(-dt * 7))
      st.look.y = lerp(st.look.y, st.lookT.y, 1 - Math.exp(-dt * 7))

      st.nextJump -= dt
      const every = thinking ? 0.55 : notified ? 0.75 : jumpEvery
      if (st.nextJump <= 0 && every > 0 && !sleeping && !working && !st.jump && !paused && !reduced) {
        const big = thinking && rnd() < 0.3
        st.jump = { t: 0, spin: big ? jumpSpin : thinking || notified ? 0 : jumpSpin, h: thinking ? jumpHeight * (big ? 1 : 0.85) : notified ? jumpHeight * 0.72 : jumpHeight, jt: thinking || notified ? jumpTime * 0.62 : jumpTime }
        if (big) st.laugh = 0.8
        st.nextJump = every * (0.8 + rnd() * 0.5)
      }
      if (st.laugh > 0) st.laugh -= dt

      let h = 0
      let sy = 1
      let roll = 0
      let spinA = 0
      if (st.jump) {
        const j = st.jump
        j.t += dt
        const crouch = 0.14
        const air = j.jt
        const land = 0.37
        const total = crouch + air + land
        const p = j.t
        if (p >= total) st.jump = null
        else if (p < crouch) sy = lerp(1, 1 / jumpSquash, smooth(p / crouch))
        else if (p < crouch + air) {
          const q = (p - crouch) / air
          h = j.h * 4 * q * (1 - q)
          sy = 1 + 0.13 * jumpStretch * Math.sin(Math.PI * q)
          spinA = q * TAU * j.spin
          roll = Math.sin(q * Math.PI) * ((jumpLean * Math.PI) / 180) * (j.spin ? 1 : 0.4)
        } else {
          const q = (p - crouch - air) / land
          sy = q < 0.3 ? lerp(1, 1 / jumpSquash, smooth(q / 0.3)) : lerp(1 / jumpSquash, 1, smooth((q - 0.3) / 0.7))
        }
      }
      if (sleeping) sy *= 1 + 0.028 * Math.sin((now / 1000) * 1.9)
      if (working) sy *= 1 + 0.05 * Math.sin((now / 1000) * 4.6) // gentle bob while answering
      const sx = 1 + (1 - sy) * 0.85

      const targetLid = sleeping ? 1 : blinkLid
      const targetPitch = sleeping ? 0.42 : 0
      st.lid = lerp(st.lid, targetLid, 1 - Math.exp(-dt * 10))
      st.pitch = lerp(st.pitch, targetPitch, 1 - Math.exp(-dt * 5))

      if (visible) {
        draw({
          h,
          scaleX: sx,
          scaleY: sy,
          roll,
          turnSX: 1 - 0.22 * (1 - Math.cos(st.look.x * 0.06 * turn)),
          lookX: st.look.x,
          lookY: st.look.y + (sleeping ? 2 : 0),
          faceSX: Math.sin(spinA) * 11,
          faceW: spinA ? Math.max(Math.abs(Math.cos(spinA)), 0.15) : 1,
          pitch: st.pitch,
          lid: st.lid,
          laugh: clamp(st.laugh * 2, 0, 1),
        })
      }
      if (!paused && !reduced) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointerdown', onDown)
    }
  }, [type, path, face, state, size, color, brightness, saturation, ink, speed, paused, seed, shading, shadow, highlight, light, rim, hat, glasses, headphones, bowTie, accessoryColor, turn, interactive, jumpHeight, jumpTime, jumpStretch, jumpSquash, jumpEvery, jumpSpin, jumpLean, theme])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label || `${type} bot${state !== 'default' ? `, ${state}` : ''}`}
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
    />
  )
}

// ---------- chat demo: the bot doing its job ----------
// The default export is the use case: a plain chat thread where the user message lands as a
// right-aligned bubble, the bot beside the reply switches to working while the answer streams in,
// settles back to idle, and dozes between exchanges. Type, state, size, shading, hat, glasses and
// width are plain props, so the site's Customize panel (and your own code) drives them — nothing
// is baked into the preview. BotAvatar (named export) is the bare avatar with the full prop set.

const DEMO_MESSAGES = [
  { user: 'Can you summarise the thread with Acme?', reply: 'They only sign annual, Dana approves, and pricing is the same as last quarter. I answered without waiting on you.' },
  { user: 'Draft the launch post for Friday', reply: 'Done, the short version is in the doc and I kept your headline. Posting waits for your ok.' },
]

export default function BotAvatars({
  type = 'clover',
  state = 'auto',
  size = 64,
  shading = 'fabric',
  hat = 'none',
  glasses = 'none',
  width = 480,
  theme = 'auto',
  paused = false,
  interactive = true,
  messages = DEMO_MESSAGES,
  className,
  style,
}) {
  const msgs = messages?.length ? messages : DEMO_MESSAGES

  // chat flow: the user message types out (bot perks up), bot thinks, then works while the reply
  // streams, idles, and dozes between rounds. Each phase has its own motion.
  const [step, setStep] = useState(0) // 0 user typing, 1 thinking, 2 reply, 3 idle, 4 sleep
  const [msgIdx, setMsgIdx] = useState(0)
  const [shown, setShown] = useState(0)
  const [uShown, setUShown] = useState(0)
  useEffect(() => {
    const msg = msgs[msgIdx]
    let t
    if (paused) return undefined
    if (step === 0) {
      if (uShown < msg.user.length) t = setTimeout(() => setUShown((s) => s + 2), 40)
      else t = setTimeout(() => setStep(1), 500)
    } else if (step === 1) t = setTimeout(() => { setStep(2); setShown(0) }, 2200)
    else if (step === 2) {
      const wc = msg.reply.split(' ').length
      if (shown < wc) t = setTimeout(() => setShown((s) => s + 1), 140)
      else t = setTimeout(() => setStep(3), 400)
    } else if (step === 3) {
      t = setTimeout(() => {
        if (msgIdx + 1 < msgs.length) { setMsgIdx((i) => i + 1); setStep(0); setUShown(0) }
        else setStep(4)
      }, 2200)
    } else t = setTimeout(() => { setMsgIdx(0); setStep(0); setUShown(0) }, 3400)
    return () => clearTimeout(t)
  }, [step, shown, uShown, msgIdx, msgs, paused])

  const botState = state !== 'auto' ? state
    : step === 0 ? 'notified' : step === 1 ? 'thinking' : step === 2 ? 'working' : step === 4 ? 'sleeping' : 'default'
  const msg = msgs[msgIdx]

  return (
    <div className={`flex flex-col gap-3 ${className || ''}`} style={{ width, maxWidth: '100%', ...style }}>
      <div className="max-w-[75%] self-end rounded-2xl rounded-br-md bg-panel2 px-3.5 py-2 text-sm text-tx">
        {msg.user.slice(0, uShown)}
        {step === 0 && uShown < msg.user.length && <span className="animate-pulse text-mute">▍</span>}
      </div>
      <div className="flex items-start gap-3">
        <BotAvatar
          type={type} state={botState} size={size} shading={shading} hat={hat} glasses={glasses}
          face="mouth" theme={theme} paused={paused} interactive={interactive} className="mt-1 shrink-0"
        />
        <div className="max-w-[75%] pt-1 text-sm leading-relaxed text-tx">
          <style>{`@keyframes kv-bot-word{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}`}</style>
          {step === 0 ? null : step === 1 ? <span className="text-mute">Thinking…</span>
            : msg.reply.split(' ').slice(0, shown).map((w, i) => (
              // each word fades in as it streams, like the reference demo
              <span key={`${msgIdx}-${i}`} style={{ animation: 'kv-bot-word .3s ease-out both' }}>{i === 0 ? w : ` ${w}`}</span>
            ))}
        </div>
      </div>
    </div>
  )
}
