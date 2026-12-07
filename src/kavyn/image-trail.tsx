'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

export interface ImageTrailProps {
  /** Image URLs for the trail. Leave empty to use built-in tinted cards (no network requests). */
  images?: string[]
  /** Headline behind the trail. */
  heading?: string
  /** Width of each card in px. */
  size?: number
  /** Pointer distance in px between two new cards. */
  distance?: number
  /** Most cards alive at once. */
  max?: number
  /** How long a card stays before it fades out, in ms. */
  life?: number
  className?: string
}

interface Card { id: number; x: number; y: number; n: number; tilt: number }

// A hero whose cursor leaves a short trail of cards that pop in, tilt and fade away.
// Built for a portfolio or studio landing page. Touch drags leave a trail too, and with reduced
// motion the trail is replaced by a still headline.
export default function ImageTrail({ images = [], heading = 'Selected work', size = 132, distance = 90, max = 8, life = 900, className = '' }: ImageTrailProps) {
  const reduced = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const count = useRef(0)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const [cards, setCards] = useState<Card[]>([])
  const list = Array.isArray(images) ? images.filter((s) => typeof s === 'string' && s) : []
  const limit = Math.max(2, Math.min(24, Math.round(max)))
  const gap = Math.max(24, distance)

  useEffect(() => {
    const live = timers.current
    return () => { live.forEach(clearTimeout); live.clear() }
  }, [])

  const spawn = useCallback((x: number, y: number) => {
    const id = count.current++
    const card: Card = { id, x, y, n: id, tilt: ((id * 37) % 17) - 8 }
    setCards((c) => [...c.slice(-(limit - 1)), card])
    const t = setTimeout(() => {
      timers.current.delete(t)
      setCards((c) => c.filter((k) => k.id !== id))
    }, Math.max(300, life))
    timers.current.add(t)
  }, [limit, life])

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || !box.current) return
    const r = box.current.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const p = last.current
    if (p && Math.hypot(x - p.x, y - p.y) < gap) return
    last.current = { x, y }
    spawn(x, y)
  }

  return (
    <div
      ref={box}
      onPointerMove={move}
      onPointerLeave={() => { last.current = null }}
      style={{ containerType: 'inline-size' }}
      className={`relative grid h-full min-h-72 w-full touch-pan-y place-items-center overflow-hidden bg-bg ${className}`}
    >
      <h2 className="pointer-events-none relative z-0 select-none px-6 text-center text-[clamp(1.5rem,13cqw,5.5rem)] font-semibold leading-[1.05] tracking-tight text-balance text-tx">
        {heading}
      </h2>
      {!reduced && (
        <p className="pointer-events-none absolute bottom-4 z-0 text-xs text-mute">Move your cursor</p>
      )}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
        <AnimatePresence>
          {cards.map((c) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, scale: 0.6, rotate: c.tilt * 2 }}
              animate={{ opacity: 1, scale: 1, rotate: c.tilt }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.3 } }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              style={{ left: c.x - size / 2, top: c.y - (size * 1.25) / 2, width: size, height: size * 1.25 }}
              className="absolute overflow-hidden rounded-xl border border-line bg-panel2 shadow-lg"
            >
              {list.length ? (
                <img src={list[c.n % list.length]} alt="" draggable={false} className="h-full w-full object-cover" />
              ) : (
                <div
                  className="flex h-full w-full items-end p-3 text-xs font-medium text-tx"
                  style={{ background: `linear-gradient(${150 + (c.n % 6) * 40}deg, color-mix(in oklab, var(--tx) ${10 + (c.n % 4) * 6}%, var(--panel)), var(--panel2))` }}
                >
                  {String((c.n % 99) + 1).padStart(2, '0')}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
