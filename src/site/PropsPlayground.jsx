// Live controls for a component's props, read from its own source (parseProps).
// Numbers, booleans, text and colours get a control; functions, arrays, children and style are left alone.
// The preview re-renders with the values, and usageCode() prints the same props so what you copy is what you saw.

const SKIP = new Set(['className', 'style', 'children', 'id', 'allowSoftware'])
const MAX_TEXT = 80

const unquote = (s) => {
  const t = String(s).trim()
  if (!/^(['"`]).*\1$/s.test(t)) return t
  const body = t.slice(1, -1)
  // Defaults are written by hand in the source; anything with interpolation or escapes is not a plain value.
  return /\$\{|\\/.test(body) ? null : body
}
const isColour = (p, value) => /colou?r|^from$|^to$|tint|ink/i.test(p.name) || /^#[0-9a-f]{3,8}$/i.test(value || '')

// Per-component control tweaks, keyed by slug then prop name: a short hint under the label, a unit,
// a fixed list of options (renders a select instead of a text box) and a sensible min/max/max length.
const TWEAKS = {
  'dial-counter': {
    defaultValue: { hint: 'Where the dial starts', min: -1000, max: 1000, step: 1 },
    min: { hint: 'Lowest value the dial can reach', min: -1000, max: 1000, step: 1 },
    max: { hint: 'Highest value the dial can reach', min: -1000, max: 100000, step: 1 },
    step: { hint: 'How much one notch changes the value', min: 1, max: 100, step: 1 },
    speed: { hint: 'Pixels you drag per notch (lower = faster)', unit: 'px', min: 1, max: 40, step: 1 },
    label: { hint: 'Name read out by screen readers', max: 40 },
    prefix: { hint: 'Before the number, like $', max: 4 },
    suffix: { hint: 'After the number, like % or k', max: 4 },
  },
  'interactive-area-chart': {
    defaultRange: { options: ['7D', '30D', '1Y'], hint: 'Which tab is selected first' },
    title: { hint: 'Small label above the number', max: 40 },
    prefix: { hint: 'Put before the number, like $', max: 6 },
    suffix: { hint: 'Put after the number, like % or k', max: 6 },
    height: { hint: 'Height of the chart area', unit: 'px', min: 120, max: 600, step: 10 },
    duration: { hint: 'Line animation when you switch tabs (0 = off)', unit: 'ms', min: 0, max: 2000, step: 50 },
  },
}

TWEAKS['pricing-lift'] = {
  featured: { hint: 'Which card is lifted and tinted', min: 0, max: 3, step: 1 },
  badge: { hint: 'Pill on the featured card', max: 24 },
  currency: { hint: 'Symbol or code before the price, like $, ₹ or USD. Digits are ignored.', max: 6, strip: /[\d\s]/g, snap: '$' },
  motion: { hint: 'Card lift, chevron and the mount stagger' },
  __usage: { comment: 'currency is a symbol or code only, like $, ₹ or USD, never the amount' },
}

TWEAKS['before-after-blade'] = {
  scene: { options: ['europe', 'asia', 'americas'], hint: 'Which pair of photos' },
  before: { hint: 'Photo on the left, a path like /compare/day.jpg (empty = the scene)', max: 120 },
  after: { hint: 'Photo on the right (empty = the scene)', max: 120 },
  beforeLabel: { hint: 'Chip on the left photo', max: 16 },
  afterLabel: { hint: 'Chip on the right photo', max: 16 },
  initial: { hint: 'Where the edge starts', unit: '%', min: 0, max: 100, step: 1 },
  rounded: { hint: 'Corner radius', unit: 'px', min: 0, max: 48, step: 1 },
  bend: { hint: 'How far the edge bends while you drag', unit: '%', min: 0, max: 40, step: 1 },
  drift: { hint: 'How far the photo slides with the drag', unit: 'px', min: 0, max: 30, step: 1 },
  blur: { hint: 'Motion blur on the photo the edge moves into', unit: 'px', min: 0, max: 16, step: 0.5 },
  aberration: { hint: 'Red and blue colour split while moving', unit: 'px', min: 0, max: 10, step: 0.5 },
  density: { hint: 'How many dots spray off the edge', min: 0, max: 12, step: 1 },
  __looks: [
    { name: 'Default', values: {} },
    { name: 'Smooth', values: { bend: 8, blur: 2, aberration: 0, drift: 4, dots: false } },
    { name: 'Wild', values: { bend: 32, blur: 12, aberration: 7, drift: 24, density: 10 } },
    { name: 'Clean', values: { bend: 0, blur: 0, aberration: 0, drift: 0, dots: false } },
    { name: 'Sharp', values: { rounded: 0 } },
    { name: 'Asia', values: { scene: 'asia' } },
    { name: 'Americas', values: { scene: 'americas' } },
  ],
}

TWEAKS['bot-avatars'] = {
  type: { options: ['clover', 'flower', 'star', 'ghost', 'square'], hint: 'Bot body shape' },
  state: { options: ['auto', 'default', 'working', 'sleeping'], hint: 'Auto follows the chat flow' },
  size: { options: [32, 64, 96], hint: 'Bot size', unit: 'px' },
  shading: { options: ['fabric', 'plastic', 'crisp', 'smooth', 'flat'], hint: 'How the body is shaded' },
  hat: { options: ['none', 'beret', 'beanie', 'party', 'crown'], hint: 'Hat on the bot' },
  glasses: { options: ['none', 'round', 'square', 'shades'], hint: 'Glasses on the bot' },
  width: { hint: 'Width of the chat card', unit: 'px', min: 280, max: 720, step: 10 },
  theme: { options: ['auto', 'light', 'dark'], hint: 'Force a theme inside the card' },
  __looks: [
    { name: 'Default', values: {} },
    { name: 'Clover', values: { type: 'clover' } },
    { name: 'Flower', values: { type: 'flower' } },
    { name: 'Star', values: { type: 'star' } },
    { name: 'Ghost', values: { type: 'ghost' } },
    { name: 'Square', values: { type: 'square' } },
  ],
}

const DITHER_CONTROLS = {
  pattern: { options: ['waves', 'ripples', 'plasma', 'terrain', 'grid', 'rain', 'vortex', 'orbs'], hint: 'What moves' },
  dither: { options: ['bayer8', 'bayer4', 'halftone', 'lines', 'noise', 'grain'], hint: 'How it turns into pixels' },
  cursor: { options: ['none', 'glow', 'ripple', 'push'], hint: 'What the pointer does to it' },
  pixel: { hint: 'Size of one dither pixel', unit: 'px', min: 1, max: 12, step: 1 },
  levels: { hint: '2 = pure one-bit, more = posterised', min: 2, max: 6, step: 1 },
  contrast: { hint: 'How hard the light and dark separate', min: 0.6, max: 2.6, step: 0.05 },
  speed: { hint: 'How fast it moves', min: 0, max: 3, step: 0.05 },
  intensity: { hint: 'Strength of the colour', min: 0, max: 2, step: 0.05 },
  scale: { hint: 'Zoom of the pattern', min: 0.4, max: 2.5, step: 0.05 },
}
// Ready-made looks: one click sets several controls at once (the "variations" row above the controls).
const LOOKS = [
  { name: 'Mono', values: {} },
  { name: 'Violet', values: { color: '#7c5cff', levels: 2, dither: 'bayer8' } },
  { name: 'Ember', values: { color: '#ff6b3d', levels: 4, dither: 'bayer4' } },
  { name: 'Mint', values: { color: '#2bd4a0', levels: 2, dither: 'noise', pixel: 3 } },
  { name: 'Ocean', values: { color: '#4da3ff', levels: 3, dither: 'halftone', pixel: 4 } },
  { name: 'Rose', values: { color: '#ff4d8d', levels: 2, dither: 'lines' } },
  { name: 'Chunky', values: { pixel: 8, levels: 3, dither: 'bayer4', contrast: 1.6 } },
  { name: 'Fine', values: { pixel: 2, levels: 2, dither: 'bayer8', contrast: 1.3 } },
  { name: 'Posterised', values: { levels: 5, dither: 'bayer4', pixel: 4 } },
]
for (const slug of ['dither-field', 'dither-waves', 'dither-ripples', 'dither-plasma', 'dither-terrain', 'dither-grid', 'dither-rain', 'dither-vortex', 'dither-orbs']) {
  TWEAKS[slug] = { ...DITHER_CONTROLS, __looks: LOOKS }
}

/** Ready-made looks declared for a component (empty when it has none). */
export const looksFor = (slug) => TWEAKS[slug]?.__looks || []

/** Turns parseProps() output into editable controls with a parsed default. */
export function controlsFor(props, slug) {
  const tw = TWEAKS[slug] || {}
  return props.flatMap((p) => {
    if (SKIP.has(p.name) || /^on[A-Z]/.test(p.name)) return []
    const t = tw[p.name]
    if (t) {
      const d = p.type === 'string' ? unquote(p.default) : Number(p.default)
      if (d === null || (p.type === 'number' && !Number.isFinite(d))) return []
      const base = { ...p, initial: d, hint: t.hint, unit: t.unit, strip: t.strip, snap: t.snap }
      if (t.options) return [{ ...base, kind: 'select', options: t.options }]
      if (p.type === 'number') return [{ ...base, kind: 'number', min: t.min, max: t.max, step: t.step || 1 }]
      return [{ ...base, kind: 'text', max: t.max || MAX_TEXT }]
    }
    if (p.type === 'boolean') return [{ ...p, kind: 'boolean', initial: p.default === 'true' }]
    if (p.type === 'number') {
      const d = Number(p.default)
      if (!Number.isFinite(d)) return []
      // A range that suits the default: fractions get 0..2, counts get 0..4x (at least 10).
      const frac = !Number.isInteger(d) || (d > 0 && d <= 2)
      const max = frac ? Math.max(2, d * 2) : Math.max(10, Math.ceil(Math.abs(d) * 4))
      const min = d < 0 ? -max : 0
      return [{ ...p, kind: 'number', initial: d, min, max, step: frac ? 0.05 : 1 }]
    }
    if (p.type === 'string') {
      const d = unquote(p.default)
      if (d === null || d.length > MAX_TEXT) return []
      // Room to try real values without breaking the layout: a 1-character default like '$' gets 8, a label gets ~4x its length.
      const max = Math.min(MAX_TEXT, Math.max(8, d.length * 4))
      return [{ ...p, kind: isColour(p, d) ? 'colour' : 'text', initial: d, max }]
    }
    return []
  })
}

/** Only the values that differ from the defaults, ready to spread onto the component. */
export function changed(controls, values) {
  const out = {}
  for (const c of controls) if (c.name in values && values[c.name] !== c.initial) out[c.name] = values[c.name]
  return out
}

const attr = (name, v) => (typeof v === 'string' ? `${name}=${JSON.stringify(v)}` : typeof v === 'boolean' && v ? name : `${name}={${String(v)}}`)

/** <Export prop={value} /> for the usage block, with only changed props. */
export function usageCode(item, props, slug = item.slug) {
  const parts = Object.entries(props).map(([k, v]) => attr(k, v))
  const tag = parts.length === 0 ? `<${item.export} />`
    : parts.join(' ').length < 50 ? `<${item.export} ${parts.join(' ')} />`
      : `<${item.export}\n      ${parts.join('\n      ')}\n    />`
  const note = TWEAKS[slug]?.__usage?.comment
  return `import ${item.export} from '@/components/kavyn/${item.slug}'\n\nexport default function Page() {\n  return (\n${note ? `    // ${note}\n` : ''}    ${tag}\n  )\n}`
}

const SWATCHES = ['#ff5ea8', '#ff6b3d', '#ffb020', '#2bd4a0', '#4da3ff', '#7c5cff', '#f4f4f6', '#17171c']
const label = (name) => name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
const Hint = ({ c }) => (c.hint ? <p className="mt-1 text-[11px] leading-snug text-faint">{c.hint}</p> : null)
const round = (n) => Math.round(n * 1000) / 1000

export default function PropsPlayground({ controls, values, onChange, onReset, looks = [] }) {
  if (!controls.length) return null
  const lookOn = (l) => Object.keys(l.values).length === 0
    ? !controls.some((c) => c.name in values && values[c.name] !== c.initial)
    : Object.entries(l.values).every(([k, v]) => (k in values ? values[k] : controls.find((c) => c.name === k)?.initial) === v)
  const set = (name, v) => onChange({ ...values, [name]: v })
  const dirty = controls.some((c) => c.name in values && values[c.name] !== c.initial)
  return (
    <div className="mt-3 rounded-[22px] border border-line bg-panel/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium text-tx">Customize</h2>
        <button type="button" onClick={onReset} disabled={!dirty} className="h-7 rounded-full px-3 text-xs text-mute hover:text-tx disabled:opacity-40">Reset</button>
      </div>
      {looks.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Variations">
          {looks.map((l) => (
            <button key={l.name} type="button" aria-pressed={lookOn(l)}
              onClick={() => (Object.keys(l.values).length ? onChange({ ...values, ...l.values }) : onReset())}
              className={`h-7 rounded-full px-3 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-tx ${lookOn(l) ? 'bg-tx text-bg' : 'bg-panel2 text-mute hover:text-tx'}`}>{l.name}</button>
          ))}
        </div>
      )}
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {controls.map((c) => {
          const v = c.name in values ? values[c.name] : c.initial
          const id = `pp-${c.name}`
          if (c.kind === 'boolean') return (
            <label key={c.name} htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 text-[13px] text-mute">
              <span>{label(c.name)}</span>
              <input id={id} type="checkbox" role="switch" checked={!!v} onChange={(e) => set(c.name, e.target.checked)} className="peer sr-only" />
              <span aria-hidden="true" className={`relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-tx ${v ? 'bg-tx' : 'bg-line2'}`}>
                <span className={`absolute top-0.5 size-4 rounded-full bg-bg transition-transform ${v ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </span>
            </label>
          )
          if (c.kind === 'number') return (
            <div key={c.name} className="text-[13px] text-mute">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor={id}>{label(c.name)}{c.unit ? ` (${c.unit})` : ''}</label>
                <input type="number" aria-label={`${label(c.name)} value`} value={v} step={c.step} min={c.min} max={c.max}
                  onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set(c.name, round(Math.min(c.max, Math.max(c.min, n)))) }}
                  className="h-7 w-20 rounded-md bg-panel2 px-2 text-right font-mono text-xs text-tx outline-none focus-visible:ring-2 focus-visible:ring-tx" />
              </div>
              <input id={id} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => set(c.name, round(Number(e.target.value)))} className="w-full accent-[var(--tx)]" />
              <Hint c={c} />
            </div>
          )
          if (c.kind === 'select') return (
            <div key={c.name} className="text-[13px] text-mute">
              <label htmlFor={id} className="mb-1.5 block">{label(c.name)}</label>
              {c.options.length <= 4 ? (
                <div id={id} role="radiogroup" className="flex gap-1 rounded-lg bg-panel2 p-0.5">
                  {c.options.map((o) => (
                    <button key={o} type="button" role="radio" aria-checked={v === o} onClick={() => set(c.name, o)}
                      className={`h-7 flex-1 rounded-md px-1 text-[12px] capitalize transition-colors focus-visible:ring-2 focus-visible:ring-tx ${v === o ? 'bg-tx text-bg' : 'text-mute hover:text-tx'}`}>{o}</button>
                  ))}
                </div>
              ) : (
                <select id={id} value={v} onChange={(e) => set(c.name, e.target.value)}
                  className="h-8 w-full rounded-lg bg-panel2 px-2 text-[13px] capitalize text-tx outline-none focus-visible:ring-2 focus-visible:ring-tx">
                  {c.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              )}
              <Hint c={c} />
            </div>
          )
          if (c.kind === 'colour') return (
            <div key={c.name} className="text-[13px] text-mute">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor={id}>{label(c.name)}</label>
                <span className="flex items-center gap-2">
                  {!v && <span className="text-xs text-faint">theme</span>}
                  {v && v !== c.initial && <button type="button" onClick={() => set(c.name, c.initial)} className="text-xs text-faint hover:text-tx" aria-label={`Reset ${label(c.name)}`}>Reset</button>}
                  <input id={id} type="color" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888'} onChange={(e) => set(c.name, e.target.value)} className="h-7 w-9 cursor-pointer rounded-md border border-line bg-transparent" />
                </span>
              </div>
              <div className="flex gap-1.5" role="group" aria-label={`${label(c.name)} swatches`}>
                {SWATCHES.map((hex) => (
                  <button key={hex} type="button" aria-label={hex} aria-pressed={v === hex} onClick={() => set(c.name, hex)}
                    style={{ background: hex }}
                    className={`size-6 rounded-full border border-line2 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-tx ${v === hex ? 'ring-2 ring-tx ring-offset-2 ring-offset-bg' : ''}`} />
                ))}
              </div>
            </div>
          )
          return (
            <div key={c.name} className="text-[13px] text-mute">
              <label htmlFor={id} className="mb-1.5 block">{label(c.name)}</label>
              <input id={id} type="text" value={v} maxLength={c.max} onChange={(e) => {
                let next = c.strip ? e.target.value.replace(c.strip, '') : e.target.value
                next = next.slice(0, c.max)
                // An emptied field snaps back straight away, and the snapped value is selected so typing replaces it.
                if (!next && c.snap) {
                  set(c.name, c.snap)
                  requestAnimationFrame(() => document.getElementById(id)?.select())
                  return
                }
                set(c.name, next)
              }}
                className="h-8 w-full rounded-lg bg-panel2 px-2.5 text-[13px] text-tx outline-none focus-visible:ring-2 focus-visible:ring-tx" />
              <Hint c={c} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
