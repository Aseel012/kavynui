'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'

export interface GooeySearchProps {
  /** Things the search can find. */
  items?: string[]
  /** Called when a result is chosen. */
  onSelect?: (item: string) => void
  /** Placeholder shown in the open field. */
  placeholder?: string
  /** Most results shown at once. */
  limit?: number
  /** Opens and closes by itself on a loop (for small previews). Any interaction stops it. */
  autoDemo?: boolean
  className?: string
}

const ITEMS = ['Pricing', 'Changelog', 'Documentation', 'Components', 'Templates', 'Status page', 'Contact support']
const ROW = 40
const BAR = 48

// A header search that starts as a round button. Opened, it stretches into a field and the results
// pour out of it as one blob (an SVG goo filter merges the shapes; the text sits above, unfiltered).
// Escape closes it, arrow keys move through the results and Enter picks one. With reduced motion
// it opens instantly, without the blob.
export default function GooeySearch({ items = ITEMS, onSelect, placeholder = 'Search the site', limit = 5, autoDemo = false, className = '' }: GooeySearchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const fid = `goo-${uid.replace(/[^a-zA-Z0-9]/g, '')}`
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [picked, setPicked] = useState('')
  const pool = useMemo(() => (Array.isArray(items) ? items.filter((s) => typeof s === 'string' && s) : []), [items])
  const cap = Math.max(1, Math.min(8, Math.round(limit)))
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    return pool.filter((s) => !t || s.toLowerCase().includes(t)).slice(0, cap)
  }, [pool, q, cap])
  const rows = open ? Math.max(results.length, 1) : 0
  const panel = rows ? rows * ROW + 20 : 0

  const touched = useRef(false)
  useEffect(() => {
    if (!autoDemo || reduced) return
    const t = setInterval(() => { if (!touched.current) setOpen((o) => !o) }, 2600)
    const first = setTimeout(() => { if (!touched.current) setOpen(true) }, 700)
    return () => { clearInterval(t); clearTimeout(first) }
  }, [autoDemo, reduced])
  useEffect(() => { if (open && !autoDemo) input.current?.focus() }, [open, autoDemo])
  useEffect(() => { setActive(0) }, [q])

  const close = () => { setOpen(false); setQ('') }
  const choose = (s: string) => { setPicked(s); onSelect?.(s); close() }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); choose(results[active]) }
  }
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 320, damping: 30, mass: 0.8 }

  return (
    <div className={`grid h-full min-h-72 w-full grid-cols-[minmax(0,1fr)] place-items-start bg-bg px-4 pt-10 ${className}`}>
      <div className="relative w-full max-w-[420px] justify-self-center" style={{ height: BAR }} onKeyDown={key}>
        <svg aria-hidden width="0" height="0" className="absolute">
          <defs>
            <filter id={fid}>
              <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="b" />
              <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" />
            </filter>
          </defs>
        </svg>

        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ filter: reduced ? undefined : `url(#${fid})` }}>
          <motion.div
            initial={false}
            animate={{ width: open ? '100%' : BAR }}
            transition={spring}
            className="absolute right-0 top-0 rounded-full bg-panel2"
            style={{ height: BAR }}
          />
          <motion.div
            initial={false}
            animate={{ height: panel, opacity: open ? 1 : 0 }}
            transition={spring}
            className="absolute inset-x-0 rounded-3xl bg-panel2"
            style={{ top: BAR - 14 }}
          />
        </div>

        <div className="relative flex items-center" style={{ height: BAR }}>
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            aria-label="Search"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${fid}-list`}
            aria-activedescendant={open && results[active] ? `${fid}-${active}` : undefined}
            tabIndex={open ? 0 : -1}
            style={{ borderRadius: 9999 }}
            className={`h-full min-w-0 flex-1 bg-transparent pl-5 pr-14 text-sm text-tx placeholder:text-mute ${open ? '' : 'pointer-events-none opacity-0'}`}
          />
          <button
            type="button"
            aria-label={open ? 'Close search' : 'Open search'}
            aria-expanded={open}
            onClick={() => { touched.current = true; open ? close() : setOpen(true) }}
            className="absolute right-0 top-0 grid place-items-center rounded-full text-tx"
            style={{ width: BAR, height: BAR, borderRadius: 9999 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>}
            </svg>
          </button>
        </div>

        <ul
          id={`${fid}-list`}
          role="listbox"
          aria-label="Results"
          className={`relative px-2 ${open ? '' : 'pointer-events-none invisible'}`}
          style={{ marginTop: 2 }}
        >
          {results.length === 0 && open && <li className="px-4 text-sm text-mute" style={{ height: ROW, lineHeight: `${ROW}px` }}>No matches</li>}
          {results.map((s, i) => (
            <li
              key={s}
              id={`${fid}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(s)}
              className={`cursor-pointer rounded-xl px-4 text-sm transition-colors ${i === active ? 'bg-bg/60 text-tx' : 'text-mute'}`}
              style={{ height: ROW, lineHeight: `${ROW}px` }}
            >
              {s}
            </li>
          ))}
        </ul>
      </div>
      <p className="sr-only" aria-live="polite">{picked ? `Selected ${picked}` : ''}</p>
    </div>
  )
}
