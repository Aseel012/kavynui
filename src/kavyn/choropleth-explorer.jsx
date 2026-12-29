'use client'

import { useState, useId, useRef, useMemo } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import countries from './choropleth-europe.js'

const sources = [
  {
    id: 'wind',
    label: 'Wind',
    icon: 'M3 8h11a3 3 0 1 0-3-3M2 12h17a2 2 0 1 1-2 2M5 16h7a3 3 0 1 1-3 3',
    palette: ['#c7e8de', '#8cd6bd', '#44bb98', '#159478', '#086355', '#053f39'],
  },
  {
    id: 'solar',
    label: 'Solar',
    icon: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    palette: ['#ffebbc', '#ffd275', '#ffac3d', '#ef7e26', '#ca501d', '#8f3216'],
  },
  {
    id: 'hydro',
    label: 'Hydro',
    icon: 'M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0c0-4-5-8-7-12ZM9 14q0 3 3 3',
    palette: ['#d4e6ff', '#a6caff', '#729ffa', '#4a76dd', '#304cb2', '#202f74'],
  },
]
// Illustrative electricity shares in percentage points. Supply data for production.
const sample = Object.fromEntries(
  countries.map(({ id }, i) => {
    const wind =
      { DK: 39.6, IE: 27.1, GB: 25.7, DE: 23.4, ES: 24, PT: 21.8, NL: 27.1 }[
        id
      ] ?? 4 + ((i * 13) % 17)
    const solar =
      { ES: 27, PT: 22, GR: 29, IT: 21, NL: 18 }[id] ?? 4 + ((i * 17) % 12)
    const hydro =
      { NO: 74, AT: 52, CH: 48, AL: 65, SE: 40 }[id] ?? 1 + ((i * 7) % 20)
    return [id, { wind, solar, hydro: Math.min(hydro, 97 - wind - solar) }]
  }),
)
const floors = [0, 5, 10, 15, 25, 40]
const fmt = (v) => (v == null ? '—' : v.toFixed(1) + '%')
const world = '0 0 640 594'
function camera([x, y, r, b]) {
  const width = Math.max(100, (r - x) * 1.52, (b - y) * 1.65),
    height = (width * 594) / 640
  return [(x + r - width) / 2, (y + b - height) / 2, width, height].join(' ')
}
function Icon({ d }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

function Flip({ children }) {
  const reduced = useReducedMotion()
  if (reduced) return <span>{children}</span>
  return (
    <span className="ea-flip">
      <span aria-hidden="true">{children}</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={children}
          initial={{ rotateX: -82, y: '55%', opacity: 0 }}
          animate={{ rotateX: 0, y: '0%', opacity: 1 }}
          exit={{ rotateX: 82, y: '-55%', opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 0.78, 0.23, 1] }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * @typedef {{wind?: number, solar?: number, hydro?: number}} EnergyShares
 * @param {{data?: Record<string, EnergyShares | EnergyShares[]>, title?: string, month?: number, compact?: boolean, onSelect?: (code: string | null) => void, className?: string}} props
 */
export default function ChoroplethExplorer({
  data = sample,
  title = 'Energy atlas',
  month = 5,
  compact = false,
  onSelect,
  className = '',
}) {
  const [source, setSource] = useState(sources[0])
  const [selected, select] = useState(null),
    [hover, point] = useState(null),
    [range, filter] = useState(null),
    [query, search] = useState('')
  const reduced = useReducedMotion(),
    group = useId(),
    list = useRef(null),
    tip = useRef(null)
  const { rows, index } = useMemo(() => {
    const rows = countries
      .map((c) => ({
        ...c,
        v: (Array.isArray(data[c.id]) ? data[c.id][month] : data[c.id])?.[
          source.id
        ],
      }))
      .filter((c) => Number.isFinite(c.v) && c.v >= 0 && c.v <= 100)
      .sort((a, b) => b.v - a.v || a.name.localeCompare(b.name))
      .map((c, i) => ({
        ...c,
        rank: i + 1,
        band: floors.findLastIndex((x) => c.v >= x),
      }))
    return { rows, index: new Map(rows.map((c) => [c.id, c])) }
  }, [data, month, source])
  const chosen = index.get(selected),
    hot = index.get(hover),
    current = hot ?? chosen
  const shown = rows.filter(
    (c) =>
      (range == null || c.band === range) &&
      (c.name + ' ' + c.id).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const value =
    current?.v ??
    (rows.length ? rows.reduce((a, b) => a + b.v, 0) / rows.length : null)
  const spring = reduced
    ? { duration: 0 }
    : { type: 'spring', stiffness: 195, damping: 28 }
  function open(id) {
    const next = id === selected ? null : id
    select(next)
    point(null)
    filter(null)
    onSelect?.(next)
    if (tip.current) tip.current.hidden = true
  }
  function move(e) {
    const el = tip.current,
      box = e.currentTarget,
      rect = box.getBoundingClientRect()
    if (!el || el.hidden) return
    const x = ((e.clientX - rect.left) * box.clientWidth) / rect.width,
      y = ((e.clientY - rect.top) * box.clientHeight) / rect.height
    el.style.left =
      Math.max(4, Math.min(x + 10, box.clientWidth - el.offsetWidth - 4)) + 'px'
    el.style.top =
      (y > el.offsetHeight + 12 ? y - el.offsetHeight - 8 : y + 10) + 'px'
  }
  return (
    <div
      className={'kv-energy ' + className}
      data-compact={compact}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          open(null)
          search('')
        }
      }}
    >
      <style>{styles}</style>
      <section aria-label={title}>
        <header>
          <h3>{title}</h3>
          <div className="ea-tabs" role="radiogroup" aria-label="Energy source">
            {sources.map((s) => (
              <label key={s.id}>
                <input
                  type="radio"
                  name={group}
                  checked={source.id === s.id}
                  onChange={() => {
                    setSource(s)
                    point(null)
                    if (list.current) list.current.scrollTop = 0
                  }}
                />
                {source === s && (
                  <motion.i layoutId={group + '-source'} transition={spring} />
                )}
                <Icon d={s.icon} />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </header>
        <div className="ea-grid">
          <div className="ea-stage">
            <div className="ea-readout">
              <div>
                {selected && (
                  <button
                    type="button"
                    onClick={() => open(null)}
                    aria-label="Reset map"
                  >
                    <Icon d="M20 12H4m6-6-6 6 6 6" />
                  </button>
                )}
                <Flip>{current?.name ?? 'Country average'}</Flip>
              </div>
              <strong>
                <Flip>{fmt(value)}</Flip>
              </strong>
              <small>
                <Flip>{source.label}</Flip> share
              </small>
            </div>
            <div className="ea-north" aria-hidden="true">
              N
              <svg width="16" height="23" viewBox="0 0 16 23">
                <path
                  d="M8 1 1 21 8 17 15 21Z"
                  fill="none"
                  stroke="currentColor"
                />
                <path d="M8 1 1 21 8 17Z" fill="currentColor" />
              </svg>
            </div>
            <div
              className="ea-map"
              onPointerMove={move}
              onPointerLeave={() => {
                point(null)
                tip.current.hidden = true
              }}
            >
              <motion.svg
                role="img"
                aria-label={
                  'Europe, ' +
                  source.label +
                  ' share' +
                  '. Select a country in the rankings.'
                }
                viewBox={world}
                initial={false}
                animate={{ viewBox: chosen ? camera(chosen.box) : world }}
                transition={spring}
                onClick={(e) => {
                  if (e.target === e.currentTarget && selected) open(null)
                }}
              >
                {countries.map((c) => {
                  const row = index.get(c.id)
                  const dim =
                    (chosen && c.id !== chosen.id && c.id !== hover) ||
                    (range != null && row?.band !== range)
                  return (
                    <path
                      key={c.id}
                      data-country={c.id}
                      d={c.d}
                      vectorEffect="non-scaling-stroke"
                      stroke="var(--sea)"
                      strokeWidth=".85"
                      opacity={dim ? 0.18 : 1}
                      fill={row ? source.palette[row.band] : 'var(--rule)'}
                      style={{
                        cursor: row ? 'pointer' : 'default',
                        transitionDelay: reduced
                          ? '0ms'
                          : Math.round(c.box[0] * 0.15) + 'ms,0ms',
                      }}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'touch') return
                        point(row?.id ?? null)
                        tip.current.hidden = !row
                        move(e)
                      }}
                      onPointerLeave={() => {
                        point(null)
                        tip.current.hidden = true
                      }}
                      onClick={() => row && open(c.id)}
                    />
                  )
                })}
                {current && (
                  <path
                    d={current.d}
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth="1.7"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )}
              </motion.svg>
              <div ref={tip} hidden className="ea-tip" aria-hidden="true">
                {hot?.name} · {fmt(hot?.v)} <span>#{hot?.rank}</span>
              </div>
            </div>
            {!compact && (
              <div
                className="ea-scale"
                role="group"
                aria-label="Filter by percentage of electricity generated"
              >
                {floors.map((n, i) => {
                  const label =
                    i === 5
                      ? '40% and above'
                      : n + '% to under ' + floors[i + 1] + '%'
                  return (
                    <button
                      key={n}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={range === i}
                      onClick={() => {
                        filter(range === i ? null : i)
                        list.current.scrollTop = 0
                      }}
                      style={{
                        opacity: range == null || range === i ? 1 : 0.42,
                      }}
                    >
                      <i style={{ background: source.palette[i] }} />
                      {n}
                      {i === 5 ? '+' : ''}%
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          {!compact && (
            <aside>
              <div className="ea-heading">
                Countries <span>{shown.length}</span>
              </div>
              <label className="ea-search">
                <Icon d="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6" />
                <input
                  type="search"
                  placeholder="Find a country"
                  aria-label="Find a country"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    list.current.scrollTop = 0
                  }}
                />
              </label>
              <motion.ol layoutScroll ref={list} aria-label="Country rankings">
                {shown.map((r, i) => (
                  <motion.li
                    layout={reduced ? false : 'position'}
                    transition={spring}
                    key={r.id}
                  >
                    <button
                      type="button"
                      aria-pressed={selected === r.id}
                      data-hot={r.id === hover}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') point(r.id)
                      }}
                      onPointerLeave={() => point(null)}
                      onFocus={() => point(r.id)}
                      onBlur={() => point(null)}
                      onClick={() => open(r.id)}
                      onKeyDown={(e) => {
                        const step = {
                          ArrowDown: i + 1,
                          ArrowUp: i - 1,
                          Home: 0,
                          End: shown.length - 1,
                        }[e.key]
                        if (step != null) {
                          e.preventDefault()
                          list.current.children[step]?.firstElementChild.focus()
                        }
                      }}
                    >
                      <span>{String(r.rank).padStart(2, '0')}</span>
                      <span>{r.name}</span>
                      <b>
                        <Flip>{fmt(r.v)}</Flip>
                      </b>
                      <i>
                        <motion.i
                          initial={false}
                          animate={{
                            width: (100 * r.v) / (rows[0].v || 1) + '%',
                            backgroundColor: source.palette[r.band],
                          }}
                          transition={
                            reduced ? { duration: 0 } : { duration: 0.4 }
                          }
                        />
                      </i>
                    </button>
                  </motion.li>
                ))}
                {!shown.length && (
                  <li className="ea-empty">No matching countries</li>
                )}
              </motion.ol>
            </aside>
          )}
        </div>
      </section>
    </div>
  )
}
const styles = `
.kv-energy{container:atlas / inline-size;width:100%;max-width:814px;--paper:var(--bg,#fff);--ink:var(--tx,#182220);--sub:var(--mute,#65716d);--rule:color-mix(in srgb,var(--ink) 11%,var(--paper));--sea:color-mix(in srgb,var(--ink) 4%,var(--paper));font:450 13px/1.4 'Inter Variable',Inter,system-ui,sans-serif;letter-spacing:-.018em;color:var(--ink);font-variant-numeric:tabular-nums}
.kv-energy *{box-sizing:border-box}
.kv-energy>section{border-radius:23px;box-shadow:0 1px 2px #0000000c,0 8px 18px -8px #1329211a,0 26px 58px -23px #142b242e;border:1px solid var(--rule);background:var(--paper);padding:18px}
.kv-energy :is(button,input){font:inherit;border:0;color:inherit;padding:0;background:none;letter-spacing:inherit;min-width:0}
.kv-energy button{cursor:pointer}
.kv-energy :is(button:focus-visible,.ea-tabs label:has(:focus-visible),.ea-search:focus-within){outline:2px solid var(--ink);outline-offset:-2px}
.kv-energy header,.ea-tabs,.ea-tabs label,.ea-search,.ea-heading,.ea-readout>div{display:flex;align-items:center}
.kv-energy header{justify-content:space-between;gap:12px;padding:2px 4px 17px}
.kv-energy h3{margin:0;font-weight:620;font-size:21px;letter-spacing:-.045em;line-height:1.22}
.ea-north{font:500 10px/1.6 'Geist Mono Variable',monospace;text-transform:uppercase;color:var(--sub);letter-spacing:.08em}

.ea-tabs{border-radius:13px;padding:3px;background:var(--sea);border:1px solid var(--rule)}
.ea-tabs label{isolation:isolate;position:relative;justify-content:center;gap:6px;flex:1;padding:8px 14px;font-size:12px;font-weight:540;cursor:pointer;border-radius:10px;color:var(--sub)}
.ea-tabs label:has(:checked){color:var(--ink)}
.ea-tabs input,.ea-tabs i{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit}
.ea-tabs input{opacity:0;cursor:pointer;margin:0}
.ea-tabs i{z-index:-1;background:var(--paper);box-shadow:0 1px 4px #0002,0 0 0 1px #00000005}
.ea-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(222px,31%);gap:18px}
.ea-stage{position:relative;isolation:isolate;border-radius:15px;overflow:hidden;background:radial-gradient(circle,var(--rule) .75px,transparent .95px) center/13px 13px,var(--sea);box-shadow:inset 0 0 0 1px var(--rule)}
.ea-map{position:relative}
.ea-map>svg{display:block;width:100%;aspect-ratio:640/594;overflow:hidden}
.ea-map path[data-country]{transition:fill .36s ease,opacity .18s}
.ea-tip{position:absolute;z-index:4;pointer-events:none;font-size:12px;font-weight:550;background:#17211f;color:white;padding:7px 10px;border-radius:9px;box-shadow:0 3px 10px #0002}
.ea-tip span{opacity:.68;margin-left:5px}
.ea-readout,.ea-north{position:absolute;z-index:2;top:17px;pointer-events:none}
.ea-readout{left:17px;line-height:1.2;letter-spacing:-.02em}
.ea-readout>div{font-size:12px;gap:5px;font-weight:560}
.ea-readout button{pointer-events:auto!important;background:var(--paper)!important;border-radius:6px!important;padding:3px!important}
.ea-readout strong{display:block;font-weight:590;letter-spacing:-.06em;font-size:clamp(26px,5cqw,42px);margin:4px 0 2px}
.ea-readout small{color:var(--sub);font-size:12px}
.ea-north{right:18px;display:grid;justify-items:center;gap:2px}
.ea-flip{display:inline-grid;vertical-align:bottom;perspective:360px;overflow:hidden;white-space:nowrap;padding-inline:1px}
.ea-flip>span:first-child{visibility:hidden;grid-area:1/1}
.ea-flip>span+span{position:absolute;inset:0;backface-visibility:hidden}
.ea-scale{display:flex;gap:3px;padding:3px 16px 10px}
.ea-scale button{flex:1;color:var(--sub);font-size:10px;transition:opacity .2s}
.ea-scale i{display:block;height:7px;border-radius:2px;margin:6px 0;transition:background .3s,transform .2s}
.ea-scale button:is(:hover,[aria-pressed=true]) i{transform:scaleY(1.55)}
.kv-energy aside{display:flex;flex-direction:column;min-width:0}
.ea-heading{font-weight:600;font-size:15px;gap:7px;padding:4px 0 11px}
.ea-heading span{color:var(--sub);font-size:11px;border-radius:6px;background:var(--sea);padding:2px 6px}
.ea-search{gap:7px;padding:8px 10px;border:1px solid var(--rule);border-radius:10px;color:var(--sub);font-size:12px}
.ea-search input{flex:1;outline:none;color:var(--ink)}
.ea-search input::placeholder{color:var(--sub)}
.kv-energy ol{flex:1 1 0;height:0;min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--rule) transparent;list-style:none;padding:0 5px 0 0;margin:9px 0 0;overscroll-behavior:contain}
.kv-energy li button{display:grid;grid-template-columns:22px 1fr auto;gap:6px;align-items:center;text-align:left;font-size:12px;padding:9px 7px;width:100%;border-radius:8px;transition:background .2s}
.kv-energy li button:is([aria-pressed=true],[data-hot=true]){background:var(--sea)}
.kv-energy li button>span:first-child{color:var(--sub);font:11px monospace}
.kv-energy b{font-weight:570}
.kv-energy li i{grid-column:2/-1;display:block;height:4px;border-radius:4px;background:var(--sea)}
.ea-empty{padding:20px 0;color:var(--sub)}
@container atlas (max-width:675px){.ea-grid{grid-template-columns:1fr}.kv-energy aside{height:272px}.kv-energy>section{padding:12px}.ea-readout{left:12px;top:14px}.ea-north{right:12px;top:12px}}
@container atlas (max-width:510px){.kv-energy header{display:grid;grid-template-columns:100%;padding:2px 0 12px}.ea-tabs label{padding:7px 4px}.ea-readout>div,.ea-readout small{font-size:10px}.ea-map{padding-top:22px}.ea-north{top:10px}.ea-scale{padding:4px 9px 8px}.ea-readout strong{font-size:24px}.ea-readout{left:10px;top:10px}}
.kv-energy[data-compact=true] .ea-grid{display:block}
.kv-energy[data-compact=true]>section{padding:10px;border-radius:16px}
.kv-energy[data-compact=true] header{display:flex;gap:5px;padding:0 2px 9px}
.kv-energy[data-compact=true] h3{font-size:15px}
.kv-energy[data-compact=true] .ea-map{width:74%;margin-left:auto;padding:0}
.kv-energy[data-compact=true] .ea-tabs label{padding:5px 7px;font-size:11px}
.kv-energy[data-compact=true] :is(.ea-north,.ea-tabs svg){display:none}
@container atlas (max-width:305px){.kv-energy[data-compact=true] .ea-tabs span{display:none}.kv-energy[data-compact=true] .ea-tabs svg{display:block}.ea-readout strong{font-size:20px}}
@media(prefers-reduced-motion:reduce){.kv-energy *{transition:none!important}}
`
