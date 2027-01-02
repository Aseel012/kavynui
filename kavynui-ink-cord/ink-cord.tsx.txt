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
  Box: 'M6 4h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V6q0-2 2-2',
  Arrow: 'M4 20 19 5M7 5h12v12',
  Eraser: 'M10 20H8l-5-5q-1-1 0-2L13 3q1-1 2 0l6 6q1 1 0 2l-9 9zm-3-11 9 8M11 20h10',
  Undo: 'M9 4l-6 6 6 6M4 10h10c9 0 9 10 1 10h-2',
  Redo: 'M15 4l6 6-6 6m5-6H10c-9 0-9 10-1 10h2',
  Clear: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
}
const tools = ['Pen', 'Circle', 'Box', 'Arrow', 'Eraser'] as const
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
  caption?: string
  alternateImage?: string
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
const example: Mark[] = [
  { ink: '#fffdf2', width: 2.4, d: 'M-2 134C22 114 70 152 83 111C90 88 60 88 68 109C78 135 128 115 142 69' },
  { ink: '#fffdf2', width: 2.5, d: 'M126 58L163 37L151 75L141 62L126 58M141 62L162 38M141 61L135 74L145 67' },
  { ink: '#ff5936', width: 3, d: 'M172 49l11 -4M169 31l9 -8M154 28l3 -10' },
]
function shape(tool: Tool, x: number, y: number, a: number, b: number) {
  const dx = a - x,
    dy = b - y,
    start = 'M' + x + ' ' + y
  if (tool === 'Box') return start + 'H' + a + 'V' + b + 'H' + x + 'Z'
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
  undo,
  redo,
  clear,
}: {
  image?: string
  marks: Mark[]
  commit: (next: Mark[]) => void
  ink: string
  width: number
  undo?: () => void
  redo?: () => void
  clear: () => void
}) {
  const [tool, choose] = useState<Tool>('Pen')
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
          <rect width="324" height="216" rx="1" />
        </clipPath>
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
          style={{ cursor: 'crosshair', touchAction: 'none' }}
          onPointerDown={(e) => {
            if (drag.current || e.button !== 0) return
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
      <g transform="translate(341 -9)">
        <rect width="46" height="278" rx="15" fill="#282827" stroke="#ffffff" strokeOpacity=".12" />
        {tools.map((name, i) => (
          <Button
            key={name}
            x={23}
            y={24 + 39 * i}
            label={name}
            pressed={tool === name}
            action={() => choose(name)}
          >
            {tool === name && <rect x="-17" y="-17" width="34" height="34" rx="10" fill="#f45731" />}
            <Icon name={name} />
          </Button>
        ))}
        <path d="M10 199h26" stroke="#ffffff" opacity=".18" />
        <Button x={23} y={219} label="Undo" disabled={!undo} action={() => undo?.()}>
          <Icon name="Undo" />
        </Button>
        <Button x={23} y={256} label="Redo" disabled={!redo} action={() => redo?.()}>
          <Icon name="Redo" />
        </Button>
      </g>
      <g transform="translate(364 308)">
        <rect x="-23" y="-29" width="46" height="58" rx="14" fill="#282827" stroke="#ffffff" strokeOpacity=".12" />
        <Button x={0} y={0} label="Clear" disabled={!marks.length} action={clear}>
          <Icon name="Clear" />
        </Button>
      </g>
    </g>
  )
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
  caption = 'Cappadocia',
  alternateImage,
  className = '',
  onUndo,
}: Props) {
  const [local, setLocal] = useState(6)
  const [paint, setPaint] = useState(colors === palette ? palette[1].value : colors[0]?.value ?? palette[1].value)
  const ink = color ?? paint,
    width = clamp(Math.round(size ?? local), 1, 18)
  const [page, setPage] = useState(0)
  const initialBook = (seed: Mark[]) => ({
    history: [[], ...seed.map((_, i) => seed.slice(0, i + 1))] as Mark[][],
    index: seed.length,
  })
  const [book, setBook] = useState(() => [initialBook(image && alternateImage ? example : []), initialBook(alps)])
  const { history, index } = book[page]
  function update(history: Mark[][], index: number) {
    setBook((old) => old.map((v, i) => (i === page ? { history, index } : v)))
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
  const y = sketch ? 302 : 0,
    height = y + 62,
    total = sketch ? 398 : 344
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
    return box.width ? ((e.clientX - box.left) * total) / box.width : 26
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
 .ink-cord .ic-print{transform-origin:172px 150px;animation:ic-reveal 330ms cubic-bezier(.18,.85,.25,1)}
 @keyframes ic-reveal{from{opacity:0;transform:translate(-9px,6px) rotate(-3deg) scale(.97)}}
 @media(hover:hover){.ink-cord .ic-button[aria-disabled=false]:hover .ic-face{transform:scale(1.09)}}
 }`}</style>
      <svg
        viewBox={'0 0 ' + total + ' ' + height}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        xmlns="http://www.w3.org/2000/svg"
      >
        {sketch && (
          <g>
            <g key={page} className="ic-print">
              <rect x="0" y="13" width="344" height="278" rx="3" fill="#fbf6e8" />
              <text
                x="14"
                y="275"
                fontFamily="Georgia,DejaVu Serif,serif"
                fontStyle="italic"
                fontSize="23"
                letterSpacing="-.85"
                fill="#30291f"
              >
                {page ? 'The Alps' : caption}
              </text>
              {alternateImage && (
                <Button x={295} y={265} w={92} label="Next postcard" action={() => setPage(1 - page)}>
                  <g fill="#3f362b" fontFamily="monospace" fontSize="12" letterSpacing=".8">
                    <text x="-36" y="5">
                      {page ? '02' : '01'} / 02
                    </text>
                  </g>
                  <path
                    d="M23 0h16m-6-6 6 6-6 6"
                    stroke="#e34e22"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                  />
                </Button>
              )}
            </g>
            <g transform="translate(10 22)">
              <Photo
                image={page ? alternateImage : image}
                marks={marks}
                commit={commit}
                ink={ink}
                width={width}
                undo={index || onUndo ? undo : undefined}
                redo={index < history.length - 1 ? () => seek(index + 1) : undefined}
                clear={() => commit([])}
              />
            </g>
            <g pointerEvents="none" transform="translate(120 6) rotate(-3)">
              <path d="M0 0h104l-2 3 3 3-3 3 2 4-2 3 3 4H0l2-3-3-3 2-3-2-3 3-4z" fill="#e3cca0" opacity=".82" />
              {Array.from({ length: 33 }, (_, i) => (
                <path key={i} d={'M' + (i * 3 + 3) + ' 1l-2 18'} stroke="#fff2cc" opacity=".2" strokeWidth=".8" />
              ))}
            </g>
          </g>
        )}
        <g transform={'translate(0 ' + y + ')'}>
          <defs>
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
            rx="14"
            fill="#282827"
            stroke="#ffffff"
            strokeOpacity=".12"
          />
          <path ref={line} d={initial} fill={ink} />
          <g ref={choices} style={{ pointerEvents: active ? 'none' : undefined }} aria-hidden={active}>
            <text x="123" y="35" fill="#ede9df" fontFamily="monospace" fontSize="12">
              {width}px
            </text>
            <path d="M160 15v32" stroke="#fff" opacity=".18" />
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
      </svg>
      <input
        aria-label="Pen width"
        aria-valuetext={width + ' pixels'}
        type="range"
        min="1"
        max="18"
        value={width}
        style={{
          position: 'absolute',
          margin: 0,
          left: 0,
          top: (100 * y) / height + '%',
          height: 6200 / height + '%',
          width: (100 * (active ? 344 : 158)) / total + '%',
          opacity: 0,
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
