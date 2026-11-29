'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'

const LIMIT = 999999999999 // hard ceiling (12 digits) whatever min/max are passed
const text = (x, n) => (x == null ? '' : String(x).slice(0, n))
const num = (x, fallback) => { const n = Number(x); return Number.isFinite(n) ? n : fallback }
const EASE = [0.22, 1, 0.36, 1] // one easing for every digit
const DURATION = 0.7 // seconds

// Each column is exactly one line tall (1em, line-height 1) and clips everything else,
// so a digit can never spill outside the figure.
function Digit({ d, reduce }) {
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] shrink-0 overflow-hidden leading-none" aria-hidden="true">
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={{ y: '0em' }}
        animate={{ y: `${-d}em` }}
        transition={reduce ? { duration: 0 } : { duration: DURATION, ease: EASE }}
      >
        {Array.from({ length: 10 }, (_, n) => <span key={n} className="block h-[1em] leading-none">{n}</span>)}
      </motion.span>
    </span>
  )
}

/**
 * Rolling odometer number. It only moves when value changes, or once when it first scrolls into view.
 * - value: the number to show. Bad input (NaN, text) becomes min.
 * - min / max: the value is clamped between them (hard limit +/- 999,999,999,999).
 * - decimals: digits after the point, 0 to 4.
 * @param {{ value?: any, min?: any, max?: any, prefix?: any, suffix?: any, label?: any, decimals?: any }} props
 */
export default function OdometerFigures({ value = 48210, min = 0, max = 999999999, prefix = '$', suffix = '', label = 'Revenue today', decimals = 0 }) {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' })
  const dec = Math.min(4, Math.max(0, Math.round(num(decimals, 0))))
  let lo = Math.min(LIMIT, Math.max(-LIMIT, num(min, 0)))
  let hi = Math.min(LIMIT, Math.max(-LIMIT, num(max, LIMIT)))
  if (lo > hi) [lo, hi] = [hi, lo]
  const target = Math.min(hi, Math.max(lo, num(value, lo)))
  // Rests at min until it scrolls into view, then rolls to the value once.
  const [shown, setShown] = useState(lo)
  useEffect(() => { setShown(inView ? target : Math.min(hi, Math.max(lo, 0))) }, [inView, target, lo, hi])

  const pre = text(prefix, 4)
  const suf = text(suffix, 4)
  const title = text(label, 40)
  const neg = shown < 0
  const s = Math.abs(shown).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  const size = s.length + pre.length + suf.length + (neg ? 1 : 0)
  // Font shrinks with length, and never wider than the box it sits in (cqw = % of this component's width).
  const px = size <= 9 ? 48 : size <= 13 ? 36 : size <= 18 ? 30 : 24
  const fit = `min(${px}px, ${(100 / (size * 0.64 + 0.2)).toFixed(2)}cqw)`
  const final = `${target < 0 ? '-' : ''}${pre}${Math.abs(target).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}${suf}`

  return (
    <div ref={ref} style={{ containerType: 'inline-size' }} className="flex w-full min-w-0 max-w-full flex-col items-start gap-2">
      {title && <span className="max-w-full truncate text-xs uppercase tracking-widest text-faint">{title}</span>}
      <div role="img" aria-label={`${title ? `${title}: ` : ''}${final}`} style={{ fontSize: fit }} className="flex max-w-full items-end overflow-hidden font-mono font-medium leading-none tracking-tight text-tx tabular-nums">
        {neg && <span aria-hidden="true" className="mr-0.5 inline-block h-[1em] leading-none text-mute">-</span>}
        {pre && <span aria-hidden="true" className="mr-1 inline-block h-[1em] shrink-0 leading-none text-mute">{pre}</span>}
        {s.split('').map((c, i) => (/\d/.test(c)
          ? <Digit key={`d${s.length - i}`} d={+c} reduce={reduce} />
          : <span key={`p${s.length - i}`} aria-hidden="true" className="inline-block h-[1em] w-[0.3em] shrink-0 text-center leading-none text-faint">{c}</span>))}
        {suf && <span aria-hidden="true" className="ml-1 inline-block h-[1em] shrink-0 leading-none text-mute">{suf}</span>}
      </div>
    </div>
  )
}
