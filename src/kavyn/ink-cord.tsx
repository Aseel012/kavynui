'use client'

import { useEffect, useId, useRef, useState, type ReactNode, type PointerEvent } from 'react'

type HSV = { h: number; s: number; v: number }
function toHex({ h, s, v }: HSV) {
  const byte = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return '#' + byte(5) + byte(3) + byte(1)
}
function fromHex(hex: string): HSV {
  let raw = hex.replace(/^#/, '')
  if (raw.length === 3)
    raw = raw
      .split('')
      .map((x) => x + x)
      .join('')
  if (!/^[\da-f]{6}$/i.test(raw)) raw = 'ffdc58'
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16) / 255)
  const v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  const hue = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d
  return { h: (hue * 60 + 360) % 360, s: v ? d / v : 0, v }
}
const spectrum = Array.from({ length: 180 }, (_, i) => {
  const a = (i * Math.PI) / 90
  return { x: 100 + 84 * Math.cos(a), y: 100 + 84 * Math.sin(a), fill: toHex({ h: 2 * i, s: 1, v: 1 }) }
})
function Lens({ ink, onPick }: { ink: string; onPick: (value: string) => void }) {
  const id = useId().replace(/:/g, '')
  const [last, remember] = useState(() => fromHex(ink))
  const hsv = toHex(last) === ink.toLowerCase() ? last : fromHex(ink)
  const { h, s, v } = hsv
  const held = useRef<{ id: number; part: 'hue' | 'shade' } | null>(null)
  function update(next: HSV) {
    remember(next)
    onPick(toHex(next))
  }
  function drag(e: PointerEvent<SVGRectElement>) {
    if (held.current?.id !== e.pointerId) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) * 200) / box.width,
      y = ((e.clientY - box.top) * 200) / box.height
    if (held.current.part === 'hue')
      update({ ...hsv, h: ((Math.atan2(y - 100, x - 100) * 180) / Math.PI + 360) % 360 })
    else update({ ...hsv, s: clamp((x - 50) / 100, 0, 1), v: clamp((150 - y) / 100, 0, 1) })
  }
  function release(e: PointerEvent<SVGRectElement>) {
    if (held.current?.id === e.pointerId) held.current = null
  }
  return (
    <g className="ic-lens">
      <defs>
        <linearGradient id={id + 'w'}>
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id + 'b'} x2="0" y2="1">
          <stop stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="102" r="99" fill="#000" opacity=".2" />
      <circle cx="100" cy="100" r="98" fill="#18191c" stroke="#ffffff" strokeOpacity=".3" />
      {spectrum.map(({ x, y, fill }, i) => (
        <circle key={i} cx={x} cy={y} r="7" fill={fill} />
      ))}
      <g
        transform={
          'translate(' +
          (100 + 84 * Math.cos((h * Math.PI) / 180)) +
          ' ' +
          (100 + 84 * Math.sin((h * Math.PI) / 180)) +
          ')'
        }
      >
        <circle r="9.5" stroke="#161619" strokeWidth="1.5" fill={toHex({ h, s: 1, v: 1 })} />
        <circle r="7.8" fill="none" stroke="#fff" strokeWidth="2.7" />
      </g>
      {['h', 's', 'v'].map((key, i) => (
        <g
          key={key}
          className="ic-slider"
          role="slider"
          tabIndex={0}
          aria-label={['Hue', 'Saturation', 'Brightness'][i]}
          aria-valuemin={0}
          aria-valuemax={i ? 100 : 359}
          aria-valuenow={i ? Math.round((i === 1 ? s : v) * 100) : Math.floor(h)}
          onKeyDown={(e) => {
            const delta = ['ArrowUp', 'ArrowRight'].includes(e.key)
              ? 1
              : ['ArrowDown', 'ArrowLeft'].includes(e.key)
              ? -1
              : 0
            if (!delta && !['Home', 'End'].includes(e.key)) return
            e.preventDefault()
            const max = i ? 100 : 359,
              old = i ? (i === 1 ? s : v) * 100 : h
            const next =
              e.key === 'Home' ? 0 : e.key === 'End' ? max : clamp(old + delta * (e.shiftKey ? 10 : 1), 0, max)
            update({ ...hsv, [key]: next / (i ? 100 : 1) })
          }}
        >
          <rect
            x="50"
            y="50"
            width="100"
            height="100"
            rx="10"
            fill={i ? 'url(#' + id + (i === 1 ? 'w' : 'b') + ')' : toHex({ h, s: 1, v: 1 })}
          />
        </g>
      ))}
      <circle cx={50 + s * 100} cy={150 - v * 100} r="7" fill={toHex(hsv)} stroke="#161619" strokeWidth="4" />
      <circle cx={50 + s * 100} cy={150 - v * 100} r="7" fill="none" stroke="white" strokeWidth="2" />
      <rect
        aria-label="Color wheel"
        x="0"
        y="0"
        width="200"
        height="200"
        rx="99"
        fill="transparent"
        style={{ touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={(e) => {
          if (e.button !== 0 || held.current) return
          const box = e.currentTarget.getBoundingClientRect()
          const x = ((e.clientX - box.left) * 200) / box.width - 100,
            y = ((e.clientY - box.top) * 200) / box.height - 100
          const shade = Math.abs(x) <= 54 && Math.abs(y) <= 54
          if (!shade && Math.hypot(x, y) < 69) return
          held.current = { id: e.pointerId, part: shade ? 'shade' : 'hue' }
          e.currentTarget.setPointerCapture(e.pointerId)
          drag(e)
        }}
        onPointerMove={drag}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onPointerUp={release}
      />
    </g>
  )
}

const icons = {
  Pen: 'M4 20l4.5-1 11-11a2.9 2.9 0 0 0-4-4l-11 11zM13 6.5l4 4M4.5 15l4 4',
  Circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  Done: 'M4 12l5 5L20 6',
  Arrow: 'M3 18Q5 5 20 8M14 2l6 6-7 5',
  Eraser: 'M10 20H8l-5-5q-1-1 0-2L13 3q1-1 2 0l6 6q1 1 0 2l-9 9zm-3-11 9 8M11 20h10',
  Undo: 'M9 4l-6 6 6 6M4 10h10c9 0 9 10 1 10h-2',
  Redo: 'M15 4l6 6-6 6m5-6H10c-9 0-9 10-1 10h2',
  Clear: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
}
const tools = ['Pen', 'Circle', 'Arrow', 'Eraser'] as const
type Tool = (typeof tools)[number]
type Mark = { d: string; ink: string; width: number; erase?: boolean }
type Props = {
  size?: number
  color?: string
  colors?: { label: string; value: string }[]
  onSizeChange?: (n: number) => void
  onColorChange?: (c: string) => void
  swing?: number
  sketch?: boolean
  image?: string
  sample?: boolean
  className?: string
  onUndo?: () => void
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const wave = Array.from({ length: 85 }, (_, i) => {
  const t = i / 84,
    a = t * Math.PI
  return { t, y: -9.1 * Math.sin(a * 3), bow: Math.sin(a), flutter: Math.sin(a * 2) }
})
function ribbon(open: number, bend: number, width: number) {
  const top = [],
    bottom = []
  for (const { t, y, bow, flutter } of wave) {
    const x = 26 + t * (82 + 188 * open)
    const mid = 31 + y * (1 - open) + bend * (bow + 0.31 * flutter)
    const r = (Math.min(12, width) + (1 + 17 * t - Math.min(12, width)) * clamp(open, 0, 1)) / 2
    const slope =
      (-27.3 * Math.PI * Math.cos(3 * Math.PI * t) * (1 - open) +
        bend * Math.PI * (Math.cos(Math.PI * t) + 0.62 * Math.cos(2 * Math.PI * t))) /
      (82 + 188 * open)
    const dy = r / Math.hypot(1, slope),
      dx = slope * dy
    top.push((x + dx).toFixed(2) + ' ' + (mid - dy).toFixed(2))
    bottom.push((x - dx).toFixed(2) + ' ' + (mid + dy).toFixed(2))
  }
  return 'M' + top.join('L') + 'A1 1 0 0 1 ' + bottom.reverse().join('L') + 'A1 1 0 0 1 ' + top[0] + 'Z'
}

function Button({
  x,
  y,
  label,
  children,
  action,
  disabled = false,
  pressed,
  w = 38,
}: {
  x: number
  y: number
  label: string
  children: ReactNode
  action: () => void
  disabled?: boolean
  pressed?: boolean
  w?: number
}) {
  return (
    <g
      transform={'translate(' + x + ' ' + y + ')'}
      role="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      opacity={disabled ? 0.35 : 1}
      onClick={() => !disabled && action()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          action()
        }
      }}
      className="ic-button"
    >
      <title>{label}</title>
      <rect x={-w / 2} y="-20" width={w} height="40" rx="18" fill="transparent" />
      <g className="ic-face" pointerEvents="none">
        {children}
      </g>
    </g>
  )
}
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <path
      transform="translate(-10 -10) scale(.83)"
      d={icons[name]}
      fill="none"
      stroke="#fafafa"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}
const alps: Mark[] = [
  { ink: '#ffdc58', width: 3.5, d: 'M62 118Q93 58 167 115M151 116L167 115L163 99' },
  { ink: '#ffdc58', width: 2.8, d: 'M195 90l-5 -9M204 87l1 -10M212 88l5 -7' },
]
function shape(
  tool: Tool,
  x: number,
  y: number,
  a: number,
  b: number,
  samples: [number, number][],
  width: number
) {
  const dx = a - x,
    dy = b - y,
    start = 'M' + x + ' ' + y
  if (tool === 'Circle') {
    const r = Math.max(0.1, Math.hypot(dx, dy) / 2)
    return start + 'A' + r + ' ' + r + ' 0 1 0 ' + a + ' ' + b + 'A' + r + ' ' + r + ' 0 1 0 ' + x + ' ' + y
  }
  // Fit a quadratic to the drag's midpoint. Ignore small hand tremors.
  const length = Math.hypot(dx, dy) || 1
  const nx = -dy / length,
    ny = dx / length
  let sum = 0,
    weight = 0
  for (const [px, py] of samples) {
    const t = ((px - x) * dx + (py - y) * dy) / (length * length)
    if (t < 0.1 || t > 0.9) continue
    const k = 2 * t * (1 - t)
    sum += k * ((px - x) * nx + (py - y) * ny)
    weight += k * k
  }
  const offset = clamp(weight ? sum / weight : 0, -length * 0.84, length * 0.84)
  const bend = Math.abs(offset) > 7 ? offset : 0
  const cx = (x + a) / 2 + nx * bend,
    cy = (y + b) / 2 + ny * bend
  const theta = Math.atan2(b - cy, a - cx),
    l = Math.min(length * 0.43, Math.max(11, 8 + width * 2.5))
  const tip = (angle: number) => 'l' + -l * Math.cos(theta + angle) + ' ' + -l * Math.sin(theta + angle)
  return start + 'Q' + cx + ' ' + cy + ' ' + a + ' ' + b + tip(0.59) + 'M' + a + ' ' + b + tip(-0.59)
}
function Marks({ marks }: { marks: Mark[] }) {
  const prefix = useId().replace(/:/g, '')
  let layers: ReactNode[] = []
  marks.forEach(({ ink, d, width, erase }, i) => {
    const path = <path key={i} d={d} stroke={erase ? 'black' : ink} strokeWidth={width} />
    if (!erase) {
      layers.push(path)
      return
    }
    const id = prefix + 'mask' + i
    layers = [
      <g key={id}>
        <defs>
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="324" height="216">
            <rect width="324" height="216" fill="white" />
            {path}
          </mask>
        </defs>
        <g mask={'url(#' + id + ')'}>{layers}</g>
      </g>,
    ]
  })
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      {layers}
    </g>
  )
}

function Photo({
  image,
  marks,
  commit,
  ink,
  width,
  editing,
  toggle,
  tool,
}: {
  image?: string
  marks: Mark[]
  commit: (next: Mark[]) => void
  ink: string
  width: number
  editing: boolean
  toggle: () => void
  tool: Tool
}) {
  const [draft, setDraft] = useState<Mark | null>(null)
  const drag = useRef<{
    id: number
    x: number
    y: number
    mark: Mark
    points: [number, number][]
    kind: Tool
  } | null>(null)
  const clip = useId().replace(/:/g, '')
  function position(e: PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    return [(324 * (e.clientX - box.left)) / box.width, (216 * (e.clientY - box.top)) / box.height]
  }
  function draw(e: PointerEvent<SVGRectElement>, end = false) {
    const p = drag.current
    if (!p || p.id !== e.pointerId) return
    const [a, b] = position(e)
    if (p.kind === 'Pen' || p.kind === 'Eraser') {
      p.mark.d += 'Q' + p.x + ' ' + p.y + ' ' + (p.x + a) / 2 + ' ' + (p.y + b) / 2
      p.x = a
      p.y = b
      if (end) p.mark.d += 'L' + a + ' ' + b
    } else {
      if (end && Math.hypot(a - p.x, b - p.y) < 4) {
        cancel(e)
        return
      }
      if (p.kind === 'Arrow') p.points.push([a, b])
      p.mark.d = shape(p.kind, p.x, p.y, a, b, p.points, p.mark.width)
    }
    if (end) {
      commit([...marks, p.mark])
      drag.current = null
      setDraft(null)
    } else setDraft({ ...p.mark })
  }
  function cancel(e: PointerEvent<SVGRectElement>) {
    if (drag.current?.id === e.pointerId) {
      drag.current = null
      setDraft(null)
    }
  }
  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <rect width="324" height="216" rx="17" />
        </clipPath>
      </defs>
      <rect
        x="2"
        y="5"
        width="320"
        height="212"
        rx="17"
        opacity=".32"
        fill="#000"
        filter={'url(#' + clip + 'soft)'}
      />
      <defs>
        <filter id={clip + 'soft'} x="-15%" y="-15%" width="130%" height="135%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <g clipPath={'url(#' + clip + ')'}>
        <rect width="324" height="216" fill="#414045" />
        {image && <image href={image} width="324" height="216" preserveAspectRatio="xMidYMid slice" />}
        <Marks marks={draft ? [...marks, draft] : marks} />
        <rect
          width="324"
          height="216"
          fill="transparent"
          aria-label="Drawing surface"
          style={{
            cursor: editing ? 'crosshair' : 'default',
            touchAction: editing ? 'none' : 'auto',
            pointerEvents: editing ? 'auto' : 'none',
          }}
          onPointerDown={(e) => {
            if (!editing || drag.current || e.button !== 0) return
            const [x, y] = position(e)
            const mark = {
              ink,
              width: tool === 'Eraser' ? Math.max(14, width * 2) : width,
              erase: tool === 'Eraser',
              d: 'M' + x + ' ' + y + 'l.01 0',
            }
            drag.current = { id: e.pointerId, x, y, mark, points: [], kind: tool }
            e.currentTarget.setPointerCapture(e.pointerId)
            setDraft({ ...mark })
          }}
          onPointerMove={(e) => draw(e)}
          onPointerUp={(e) => draw(e, true)}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
        />
      </g>
      <rect
        x=".65"
        y=".65"
        width="322.7"
        height="214.7"
        rx="16.35"
        fill="none"
        pointerEvents="none"
        stroke="#fff"
        strokeOpacity=".32"
        strokeWidth="1.3"
      />
      <Button
        x={297}
        y={27}
        label={editing ? 'Done' : 'Edit photo'}
        pressed={editing}
        action={() => {
          if (!drag.current) toggle()
        }}
      >
        <circle r="18" fill="#101213" opacity=".84" stroke="#fff" strokeOpacity=".32" />
        <g key={String(editing)} className="ic-pencil">
          <Icon name={editing ? 'Done' : 'Pen'} />
        </g>
      </Button>
    </g>
  )
}

// A shared spring keeps the tools inside the same bounds as the moving image.
function useLayoutMotion(editing: boolean, sketch: boolean) {
  const photo = useRef<SVGGElement>(null),
    rail = useRef<SVGGElement>(null),
    tray = useRef<SVGGElement>(null)
  const phase = useRef({ x: 0, v: 0 })
  useEffect(() => {
    if (!sketch) return
    const target = Number(editing),
      s = phase.current,
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0,
      last = performance.now()
    function tick(time: number) {
      let remaining = clamp((time - last) / 1000, 0, 0.05)
      last = time
      while (remaining > 0) {
        const h = Math.min(remaining, 1 / 240)
        s.v += ((target - s.x) * 540 - s.v * 41) * h
        s.x += s.v * h
        remaining -= h
      }
      if (reduce.matches || Math.abs(s.x - target) + Math.abs(s.v) < 0.008) {
        s.x = target
        s.v = 0
      } else frame = requestAnimationFrame(tick)
      const t = clamp(s.x, 0, 1),
        a = clamp((t - 0.42) / 0.58, 0, 1)
      photo.current?.setAttribute(
        'transform',
        'translate(' + (16 - 4 * t) + ' ' + (32.67 - 20.67 * t) + ') scale(' + (388 - 48 * t) / 324 + ')'
      )
      rail.current?.setAttribute('transform', 'translate(' + (360 - 14 * (1 - a)) + ' 12)')
      tray.current?.setAttribute('transform', 'translate(12 ' + (248 - 16 * (1 - a)) + ')')
      for (const group of [rail.current, tray.current]) group?.setAttribute('opacity', String(a))
    }
    tick(last)
    return () => cancelAnimationFrame(frame)
  }, [editing, sketch])
  return { photo, rail, tray }
}

export default function InkCord({
  size,
  color,
  colors,
  onSizeChange,
  onColorChange,
  swing = 0.88,
  sketch = false,
  image,
  sample = false,
  className = '',
  onUndo,
}: Props) {
  const [local, setLocal] = useState(4)
  const [paint, setPaint] = useState(colors?.[0]?.value ?? '#ffdc58')
  const [picking, pick] = useState(false)
  const [typed, typeHex] = useState<string | null>(null)
  const host = useRef<HTMLDivElement>(null)
  function changeInk(value: string) {
    typeHex(null)
    setPaint(value)
    onColorChange?.(value)
  }
  function dismiss() {
    pick(false)
    typeHex(null)
  }
  useEffect(() => {
    if (!picking) return
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node)) dismiss()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [picking])

  const ink = color ?? paint,
    width = clamp(Math.round(size ?? local), 1, 18)
  const [editing, setEditing] = useState(false)
  const [tool, choose] = useState<Tool>('Pen')
  const visible = !sketch || editing
  const layout = useLayoutMotion(editing, sketch)
  const [book, updateBook] = useState(() => ({
    history: sample ? ([[], ...alps.map((_, i) => alps.slice(0, i + 1))] as Mark[][]) : ([[]] as Mark[][]),
    index: sample ? alps.length : 0,
  }))
  const { history, index } = book
  function update(history: Mark[][], index: number) {
    updateBook({ history, index })
  }
  function seek(n: number) {
    update(history, n)
  }
  const marks = history[index]
  function commit(next: Mark[]) {
    update([...history.slice(0, index + 1), next], index + 1)
  }
  function undo() {
    if (index) seek(index - 1)
    onUndo?.()
  }
  const [active, open] = useState(false)
  const [keyboard, keys] = useState(false)

  const line = useRef<SVGPathElement>(null)
  const choices = useRef<SVGGElement>(null)
  const knob = useRef<SVGGElement>(null)
  const [initial] = useState(() => ribbon(0, 0, width))
  const motion = useRef({ open: 0, speed: 0, bend: 0, velocity: 0, target: 0, width })
  const pointer = useRef<{ id: number; x: number; start: number; wasOpen: boolean; moved: boolean } | null>(null)
  const y = sketch ? 248 : 0,
    height = sketch ? 324 : 62,
    total = sketch ? 420 : 344
  const factor = sketch ? 0.89 : 1
  const knobX = 26 + ((width - 1) * 270) / 17
  const shift = !sketch && picking ? 218 : 0
  const hex = toHex(fromHex(ink)).toUpperCase()
  useEffect(() => {
    const s = motion.current
    s.width = width
    line.current?.setAttribute('d', ribbon(s.open, s.bend, width))
  }, [width])
  useEffect(() => {
    const s = motion.current,
      media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const target = Number(active)
    if (target !== s.target) s.velocity = (target ? -164 : 345) * clamp(swing, 0, 1)
    s.target = target
    let frame = 0,
      last = performance.now()
    function paintFrame(now: number) {
      let dt = clamp((now - last) / 1000, 0, 0.05)
      last = now
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240)
        s.speed += ((target - s.open) * 920 - s.speed * (target ? 54 : 42)) * h
        s.open += s.speed * h
        s.velocity += (-580 * s.bend - 15 * s.velocity) * h
        s.bend += s.velocity * h
        dt -= h
      }
      const settled =
        Math.abs(target - s.open) + Math.abs(s.speed) + Math.abs(s.bend) + Math.abs(s.velocity) < 0.025
      if (settled || media.matches || keyboard) Object.assign(s, { open: target, speed: 0, bend: 0, velocity: 0 })
      else frame = requestAnimationFrame(paintFrame)
      line.current?.setAttribute('d', ribbon(s.open, s.bend, s.width))
      choices.current?.setAttribute('opacity', String(clamp(1 - s.open * 4, 0, 1)))
      choices.current?.setAttribute('transform', 'translate(' + s.open * 33 + ' 0)')
      knob.current?.setAttribute('opacity', String(clamp((s.open - 0.78) * 5, 0, 1)))
    }
    paintFrame(last)
    return () => cancelAnimationFrame(frame)
  }, [active, keyboard, swing])
  function change(n: number) {
    const next = clamp(Math.round(n), 1, 18)
    if (next !== width) {
      setLocal(next)
      onSizeChange?.(next)
    }
  }
  function position(e: PointerEvent<HTMLInputElement>) {
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    return box.width ? (((e.clientX - box.left) * total) / box.width - (sketch ? 12 : 0)) / factor : 26
  }
  function move(e: PointerEvent<HTMLInputElement>) {
    const p = pointer.current
    if (!p || p.id !== e.pointerId) return
    const x = position(e)
    if (Math.abs(x - p.x) > 2) p.moved = true
    if (p.wasOpen) change(1 + ((x - 26) * 17) / 270)
    else if (p.moved) change(p.start + ((x - p.x) * 17) / 238)
  }
  function close() {
    pointer.current = null
    open(false)
    keys(false)
  }
  function cancel(e: PointerEvent<HTMLInputElement>) {
    if (pointer.current?.id === e.pointerId) close()
  }
  useEffect(() => {
    for (const group of [layout.rail.current, layout.tray.current]) {
      group?.querySelectorAll('[role=button]').forEach((button) => {
        const hidden = button.closest('[aria-hidden=true]') || button.getAttribute('aria-disabled') === 'true'
        button.setAttribute('tabindex', hidden ? '-1' : '0')
      })
    }
  }, [active, editing, layout.rail, layout.tray, index, history, onUndo])
  return (
    <div
      ref={host}
      className={'ink-cord ' + className}
      style={{
        width: total,
        flexShrink: 0,
        maxWidth: '100%',
        position: 'relative',
        color: 'var(--tx,#adadb2)',
        userSelect: 'none',
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (picking) {
            dismiss()
            host.current?.querySelector<SVGGElement>('.ic-paints [role=button]')?.focus()
            return
          }
          if (!active) {
            setEditing(false)
            e.currentTarget.querySelector<SVGGElement>('.ic-photo [role=button]')?.focus()
          }
          close()
        }
      }}
    >
      <style>{`
 .ink-cord .ic-slider:focus-visible{outline:2px solid white;outline-offset:2px}
 .ink-cord .ic-button{cursor:pointer;outline:none}
 .ink-cord .ic-button[aria-disabled=true]{cursor:default}
 .ink-cord .ic-button:focus-visible>rect{stroke:#fafafa;stroke-width:1.4}
 .ink-cord:has(input:focus-visible) .ic-track{stroke:currentColor;stroke-width:2}
 @media (prefers-reduced-motion:no-preference){
 .ink-cord .ic-face{transition:transform 165ms cubic-bezier(.2,.8,.2,1)}
 .ink-cord .ic-button:active .ic-face{transform:scale(.88)}
 .ink-cord .ic-lens{transform-origin:100px 100px;animation:ic-lens-in 190ms cubic-bezier(.2,.8,.25,1)}
 @keyframes ic-lens-in{from{opacity:0;transform:translateY(7px) scale(.92)}}
 .ink-cord .ic-rail .ic-button>rect{transition:fill 135ms ease}
 .ink-cord .ic-pencil{animation:ic-switch 210ms cubic-bezier(.2,.8,.25,1)}
 @keyframes ic-switch{from{opacity:0;transform:rotate(-25deg) scale(.74)}}
 .ink-cord .ic-selected{transition:transform 260ms cubic-bezier(.2,.95,.25,1.19)}
 .ink-cord .ic-rail .ic-face{transition:transform 210ms cubic-bezier(.2,.85,.25,1.25)}
 @media(hover:hover) and (pointer:fine){
 .ink-cord .ic-button[aria-disabled=false]:hover .ic-face{transform:scale(1.03)}
 .ink-cord .ic-rail .ic-button[aria-disabled=false]:hover .ic-face{transform:none}
 .ink-cord .ic-rail .ic-button[aria-disabled=false]:hover>rect{fill:#ffffff19}
 .ink-cord .ic-photo .ic-button:hover .ic-face{transform:none}
 .ink-cord .ic-paints .ic-button:hover .ic-face{transform:none}
 }
 .ink-cord .ic-button[aria-disabled=false]:active .ic-face{transform:scale(.94)}
 }`}</style>
      <svg
        viewBox={'0 ' + -shift + ' ' + total + ' ' + (height + shift)}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        xmlns="http://www.w3.org/2000/svg"
      >
        {sketch && (
          <>
            <g className="ic-photo" ref={layout.photo} transform="translate(16 32.67) scale(1.19753)">
              <Photo
                image={image}
                marks={marks}
                commit={commit}
                ink={ink}
                width={width}
                editing={editing}
                tool={tool}
                toggle={() => {
                  close()
                  dismiss()
                  setEditing(!editing)
                }}
              />
            </g>
            <g
              className="ic-rail"
              ref={layout.rail}
              transform="translate(360 12)"
              opacity="0"
              aria-hidden={!editing}
              style={{ pointerEvents: editing ? 'auto' : 'none' }}
            >
              <rect
                x=".5"
                y=".5"
                width="47"
                height="225"
                rx="19"
                fill="#222325"
                stroke="#ffffff"
                strokeOpacity=".14"
              />
              <g className="ic-selected" transform={'translate(24 ' + (25 + 43 * tools.indexOf(tool)) + ')'}>
                <rect
                  x="-18"
                  y="-18"
                  width="36"
                  height="36"
                  rx="14"
                  fill="#48494f"
                  stroke="#ffffff"
                  strokeOpacity=".2"
                />
              </g>
              {tools.map((name, i) => (
                <Button
                  x={24}
                  y={25 + 43 * i}
                  key={name}
                  label={name}
                  pressed={tool === name}
                  action={() => {
                    dismiss()
                    choose(name)
                  }}
                >
                  <Icon name={name} />
                  {tool === name && (
                    <circle cx="0" cy="13" r="1.55" fill={ink} stroke="#fff" strokeOpacity=".4" strokeWidth=".6" />
                  )}
                </Button>
              ))}
              <path d="M11 177H37" stroke="white" opacity=".15" />
              <Button x={24} y={201} label="Clear" disabled={!marks.length} action={() => commit([])}>
                <Icon name="Clear" />
              </Button>
            </g>
          </>
        )}
        <g
          ref={layout.tray}
          transform={sketch ? 'translate(12 248)' : undefined}
          opacity={sketch ? 0 : 1}
          aria-hidden={!visible}
          style={{ pointerEvents: visible ? 'auto' : 'none' }}
        >
          {sketch && (
            <g transform="translate(314 0)">
              <rect
                x=".5"
                y="2.5"
                width="81"
                height="54"
                rx="18"
                fill="#222325"
                stroke="#fff"
                strokeOpacity=".14"
              />
              <Button x={21} y={30} label="Undo" disabled={!index && !onUndo} action={undo}>
                <Icon name="Undo" />
              </Button>
              <Button
                x={61}
                y={30}
                label="Redo"
                disabled={index === history.length - 1}
                action={() => seek(index + 1)}
              >
                <Icon name="Redo" />
              </Button>
            </g>
          )}
          <g transform={sketch ? 'translate(0 2) scale(.89)' : undefined}>
            <rect
              className="ic-track"
              y="2"
              width="344"
              height="58"
              rx="19"
              fill="#222325"
              stroke="#ffffff"
              strokeOpacity=".12"
            />
            <path ref={line} d={initial} fill={ink} />
            <g
              className="ic-paints"
              ref={choices}
              style={{ pointerEvents: active ? 'none' : undefined }}
              aria-hidden={active}
            >
              <text x="123" y="35" fill="#ede9df" fontFamily="monospace" fontSize="12">
                {width}px
              </text>
              <path d="M160 15v32" stroke="#fff" opacity=".18" />
              <Button
                x={sketch ? 249 : 232}
                y={31}
                w={sketch ? 162 : 130}
                label="Ink color"
                pressed={picking}
                action={() => {
                  if (picking) dismiss()
                  else {
                    close()
                    pick(true)
                  }
                }}
              >
                <g transform={sketch ? 'translate(-69 0)' : 'translate(-59 0)'}>
                  <rect x="0" y="-13" width="26" height="26" rx="9" stroke="#fff" strokeOpacity=".38" fill={ink} />
                  <text x="37" y="4.7" fontSize="13.5" fontFamily="monospace" fill="#fafafa" letterSpacing=".6">
                    {hex}
                  </text>
                  <path
                    transform={'translate(' + (sketch ? 127 : 111) + ' 0) rotate(' + (picking ? 180 : 0) + ')'}
                    d="M-4 1.5L0 -2.5L4 1.5"
                    fill="none"
                    stroke="#cdced2"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </Button>
              {!sketch && (
                <Button x={322} y={31} label="Undo" disabled={!onUndo} action={undo}>
                  <Icon name="Undo" />
                </Button>
              )}
            </g>
            <g ref={knob} opacity="0" pointerEvents="none">
              {Array.from({ length: 18 }, (_, i) => (
                <path
                  key={i}
                  stroke="#eee9dc"
                  opacity=".62"
                  d={'M' + (26 + (i * 270) / 17) + ' 8v' + (i % 4 === 0 ? 7 : 4)}
                />
              ))}
              <rect x={knobX - 5} y="16" width="10" height="30" rx="4" fill="#fff8e4" stroke="#222" />
              <path d={'M' + knobX + ' 24v14'} stroke="#454137" strokeWidth="2" strokeLinecap="round" />
              <text x="320" y="51" textAnchor="middle" fontSize="10" fontFamily="monospace" fill="#fff">
                {width}px
              </text>
            </g>
          </g>
        </g>
        {picking && visible && (
          <>
            <rect
              x={sketch ? 12 : 0}
              y={sketch ? 12 : -218}
              width={sketch ? 340 : 344}
              height={sketch ? 227 : 218}
              rx="18"
              fill="#000"
              fillOpacity=".12"
              onClick={dismiss}
            />
            <g transform={sketch ? 'translate(26 25)' : 'translate(72 -209)'}>
              <Lens ink={ink} onPick={changeInk} />
            </g>
          </>
        )}
      </svg>
      {picking && visible && (
        <input
          aria-label="Hex color"
          value={typed ?? hex}
          spellCheck={false}
          style={{
            position: 'absolute',
            boxSizing: 'border-box',
            left: (100 * ((sketch ? 12 : 0) + factor * (sketch ? 211 : 204))) / total + '%',
            top: (100 * (shift + y + (sketch ? 2 : 0) + factor * 15)) / (height + shift) + '%',
            width: (100 * factor * 77) / total + '%',
            height: (100 * factor * 32) / (height + shift) + '%',
            background: '#222325',
            color: 'white',
            font: '12px monospace',
            textAlign: 'center',
            border: 0,
            padding: 0,
            borderRadius: 5,
          }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value.trim()
            typeHex(v)
            if (/^#?[0-9a-f]{6}$/i.test(v)) {
              const c = '#' + v.replace('#', '').toLowerCase()
              setPaint(c)
              onColorChange?.(c)
            }
          }}
          onBlur={() => typeHex(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              dismiss()
              host.current?.querySelector<SVGGElement>('.ic-paints [role=button]')?.focus()
            }
          }}
        />
      )}
      <input
        disabled={!visible}
        aria-label="Pen width"
        aria-valuetext={width + ' pixels'}
        type="range"
        min="1"
        max="18"
        value={width}
        style={{
          position: 'absolute',
          margin: 0,
          left: sketch ? 1200 / total + '%' : 0,
          top: (100 * (shift + y)) / (height + shift) + '%',
          height: (6200 * factor) / (height + shift) + '%',
          width: (100 * factor * (active ? 344 : 158)) / total + '%',
          opacity: 0,
          pointerEvents: visible ? 'auto' : 'none',
          cursor: 'ew-resize',
          touchAction: 'none',
        }}
        onPointerDown={(e) => {
          e.preventDefault()
          if (e.button !== 0 || pointer.current) return
          pointer.current = { id: e.pointerId, x: position(e), start: width, wasOpen: active, moved: false }
          e.currentTarget.focus({ preventScroll: true })
          e.currentTarget.setPointerCapture(e.pointerId)
          dismiss()
          keys(false)
          open(true)

          if (active) move(e)
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          const p = pointer.current
          if (!p || p.id !== e.pointerId) return
          move(e)
          pointer.current = null
          if (p.wasOpen || p.moved) close()
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onFocus={() => {
          if (!pointer.current) {
            dismiss()
            keys(true)
            open(true)
          }
        }}
        onKeyDown={(e) => {
          if (!['Escape', 'Tab'].includes(e.key)) {
            keys(true)
            open(true)
          }
        }}
        onBlur={close}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </div>
  )
}
