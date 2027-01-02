'use client'

import { useEffect, useId, useRef, useState, type ReactNode, type PointerEvent } from 'react'

const palette = [
  { label: 'Chalk', value: '#fffaf0' },
  { label: 'Coral', value: '#ff5936' },
  { label: 'Saffron', value: '#ffbf31' },
  { label: 'Iris', value: '#a787fa' },
  { label: 'Jade', value: '#26ac84' },
]
const icons = {
  Pen: 'M4 20l4.5-1 11-11a2.9 2.9 0 0 0-4-4l-11 11zM13 6.5l4 4M4.5 15l4 4',
  Circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  Done: 'M4 12l5 5L20 6',
  Arrow: 'M4 20 19 5M7 5h12v12',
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
  colors?: typeof palette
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
  { ink: '#ff5936', width: 4.6, d: 'M241 89C206 81 162 104 164 137C166 190 281 174 277 128C274 91 221 80 194 99' },
  { ink: '#fffdf2', width: 2.8, d: 'M96 77Q139 67 159 107M145 103L160 109L160 94' },
  {
    ink: '#fffdf2',
    width: 2.6,
    d: 'M47 48L45 69C49 56 57 52 54 66M59 62C70 60 65 51 60 58Q54 72 68 62M71 54L70 63Q72 55 78 53M81 58C92 53 84 48 81 55Q77 67 89 58M96 41L93 53M92 58L92 59',
  },
]
function shape(tool: Tool, x: number, y: number, a: number, b: number) {
  const dx = a - x,
    dy = b - y,
    start = 'M' + x + ' ' + y
  if (tool === 'Circle') {
    const r = Math.max(0.1, Math.hypot(dx, dy) / 2)
    return start + 'A' + r + ' ' + r + ' 0 1 0 ' + a + ' ' + b + 'A' + r + ' ' + r + ' 0 1 0 ' + x + ' ' + y
  }
  const theta = Math.atan2(dy, dx),
    l = Math.min(17, Math.hypot(dx, dy) * 0.4)
  const tip = (offset: number) => 'l' + -l * Math.cos(theta + offset) + ' ' + -l * Math.sin(theta + offset)
  return start + 'L' + a + ' ' + b + tip(0.55) + 'M' + a + ' ' + b + tip(-0.55)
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
  const drag = useRef<{ id: number; x: number; y: number; mark: Mark } | null>(null)
  const clip = useId().replace(/:/g, '')
  function position(e: PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    return [(324 * (e.clientX - box.left)) / box.width, (216 * (e.clientY - box.top)) / box.height]
  }
  function draw(e: PointerEvent<SVGRectElement>, end = false) {
    const p = drag.current
    if (!p || p.id !== e.pointerId) return
    const [a, b] = position(e)
    if (tool === 'Pen' || tool === 'Eraser') {
      p.mark.d += 'Q' + p.x + ' ' + p.y + ' ' + (p.x + a) / 2 + ' ' + (p.y + b) / 2
      p.x = a
      p.y = b
      if (end) p.mark.d += 'L' + a + ' ' + b
    } else p.mark.d = shape(tool, p.x, p.y, a, b)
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
            drag.current = { id: e.pointerId, x, y, mark }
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
  colors = palette,
  onSizeChange,
  onColorChange,
  swing = 0.88,
  sketch = false,
  image,
  sample = false,
  className = '',
  onUndo,
}: Props) {
  const [local, setLocal] = useState(6)
  const [paint, setPaint] = useState(colors === palette ? palette[1].value : colors[0]?.value ?? palette[1].value)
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
  const grain = useId().replace(/:/g, '')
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
  })
  return (
    <div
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
          if (!active) {
            setEditing(false)
            e.currentTarget.querySelector<SVGGElement>('.ic-photo [role=button]')?.focus()
          }
          close()
        }
      }}
    >
      <style>{`
 .ink-cord .ic-button{cursor:pointer;outline:none}
 .ink-cord .ic-button[aria-disabled=true]{cursor:default}
 .ink-cord .ic-button:focus-visible>rect{stroke:#fafafa;stroke-width:1.4}
 .ink-cord:has(input:focus-visible) .ic-track{stroke:currentColor;stroke-width:2}
 @media (prefers-reduced-motion:no-preference){
 .ink-cord .ic-face{transition:transform 165ms cubic-bezier(.2,.8,.2,1)}
 .ink-cord .ic-button:active .ic-face{transform:scale(.88)}
 .ink-cord .ic-marker{transition:transform 280ms cubic-bezier(.25,1.6,.4,1)}
 .ink-cord .ic-pencil{animation:ic-switch 210ms cubic-bezier(.2,.8,.25,1)}
 @keyframes ic-switch{from{opacity:0;transform:rotate(-25deg) scale(.74)}}
 .ink-cord .ic-selected{transition:transform 260ms cubic-bezier(.2,.95,.25,1.19)}
 .ink-cord .ic-rail .ic-face{transition:transform 210ms cubic-bezier(.2,.85,.25,1.25)}
 @media(hover:hover) and (pointer:fine){
 .ink-cord .ic-button[aria-disabled=false]:hover .ic-face{transform:scale(1.07)}
 .ink-cord .ic-rail .ic-button[aria-disabled=false]:hover .ic-face{transform:translateX(-2px) scale(1.15)}
 .ink-cord .ic-rail .ic-button:hover>rect{fill:#ffffff15}
 .ink-cord .ic-photo .ic-button:hover .ic-face{transform:rotate(-8deg) scale(1.05)}
 .ink-cord .ic-paints .ic-button:hover .ic-face{transform:translateY(-3px)}
 }
 .ink-cord .ic-button[aria-disabled=false]:active .ic-face{transform:scale(.9)}
 }`}</style>
      <svg
        viewBox={'0 0 ' + total + ' ' + height}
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
                <rect x="-18" y="-18" width="36" height="36" rx="14" fill="#f25432" />
              </g>
              {tools.map((name, i) => (
                <Button
                  x={24}
                  y={25 + 43 * i}
                  key={name}
                  label={name}
                  pressed={tool === name}
                  action={() => choose(name)}
                >
                  <Icon name={name} />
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
            <defs>
              <clipPath id={grain + 'mask'}>
                <rect x="1" y="3" width="342" height="56" rx="18" />
              </clipPath>
              <linearGradient id={grain}>
                <stop stopColor="#000" stopOpacity=".23" />
                <stop offset=".24" stopColor="white" stopOpacity=".24" />
                <stop offset=".45" stopColor="#fff" stopOpacity="0" />
                <stop offset="1" stopColor="#000" stopOpacity=".29" />
              </linearGradient>
            </defs>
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
              <g clipPath={'url(#' + grain + 'mask)'}>
                {colors.slice(0, 5).map((c, i) => {
                  const dx = (sketch ? 169 : 136) / Math.min(5, colors.length)
                  const selected = ink === c.value
                  return (
                    <Button
                      key={c.value}
                      x={167 + dx * (i + 0.5)}
                      y={33}
                      w={dx}
                      label={c.label}
                      pressed={selected}
                      action={() => {
                        setPaint(c.value)
                        onColorChange?.(c.value)
                      }}
                    >
                      <g className="ic-marker" transform={selected ? 'translate(0 -9)' : 'translate(0 0)'}>
                        <path d="M-5 -5v-5l10 -5v10Z" fill={c.value} />
                        <rect x="-7.5" y="-6" width="15" height="9" rx="2" fill="#aaa79d" />
                        <rect x="-10" y="0" width="20" height={selected ? 36 : 27} rx="3" fill={c.value} />
                        <rect
                          x="-10"
                          y="0"
                          width="20"
                          height={selected ? 36 : 27}
                          rx="3"
                          fill={'url(#' + grain + ')'}
                        />
                        <path d="M-9 4h18" stroke="#181610" opacity=".3" />
                        {selected && (
                          <path
                            d="M-4 17l3 3 5-6"
                            stroke="#1f1d19"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                          />
                        )}
                      </g>
                    </Button>
                  )
                })}
              </g>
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
      </svg>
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
          top: (100 * y) / height + '%',
          height: (6200 * factor) / height + '%',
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
