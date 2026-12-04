import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Demo } from './Preview'
import { familyById } from '@/lib/catalog'

// Hover Preview: point at any component in the catalog list and a small card with its live demo floats out
// beside the list. It slides from row to row on a spring, crossfades the demo, and only ever mounts ONE demo
// (so a heavy shader never stacks up). Mouse and keyboard focus both open it. Touch and small screens skip it.

const W = 304
const H = 196
const OPEN_DELAY = 140

const canHover = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (min-width: 1024px)').matches

/** Returns bind(item) to spread on each list row, hide() to call on navigation/scroll, and the card element to render once. */
export function useHoverPreview() {
  const [st, setSt] = useState(null)
  const timer = useRef(0)
  const isOpen = useRef(false)

  const hide = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { isOpen.current = false; setSt(null) }, 70)
  }, [])
  const hideNow = useCallback(() => { clearTimeout(timer.current); isOpen.current = false; setSt(null) }, [])

  const show = useCallback((item, el) => {
    if (!canHover()) return
    clearTimeout(timer.current)
    const go = () => {
      const r = el.getBoundingClientRect()
      const edge = el.closest('aside')?.getBoundingClientRect().right ?? r.right
      isOpen.current = true
      setSt({ item, row: r, edge })
    }
    if (isOpen.current) go()
    else timer.current = setTimeout(go, OPEN_DELAY)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!st) return
    const k = (e) => e.key === 'Escape' && hideNow()
    window.addEventListener('keydown', k)
    window.addEventListener('resize', hideNow)
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('resize', hideNow) }
  }, [st, hideNow])

  const bind = (item) => ({
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') show(item, e.currentTarget) },
    onPointerLeave: hide,
    onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) show(item, e.currentTarget) },
    onBlur: hide,
    onPointerDown: hideNow,
  })

  const card = typeof document === 'undefined' ? null : createPortal(<HoverCard st={st} />, document.body)
  return { bind, hide: hideNow, card }
}

function HoverCard({ st }) {
  const reduce = useReducedMotion()
  const last = useRef({ x: 0, y: 0 })
  let x = last.current.x, y = last.current.y, arrow = H / 2
  if (st) {
    const mid = st.row.top + st.row.height / 2
    x = Math.round(st.edge + 12)
    y = Math.round(Math.min(Math.max(mid - H / 2, 64), window.innerHeight - H - 14))
    arrow = Math.min(Math.max(mid - y, 22), H - 22)
    last.current = { x, y }
  }
  const spring = reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 }
  return (
    <AnimatePresence>
      {st && (
        <motion.div
          key="hover-card"
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[60]"
          style={{ width: W, height: H }}
          initial={{ opacity: 0, x: x - 10, y, scale: reduce ? 1 : 0.94 }}
          animate={{ opacity: 1, x, y, scale: 1 }}
          exit={{ opacity: 0, scale: reduce ? 1 : 0.96, transition: { duration: 0.1 } }}
          transition={{ x: spring, y: spring, scale: spring, opacity: { duration: 0.12 } }}
        >
          <motion.span className="absolute -left-[5px] size-2.5 rotate-45 border-b border-l border-line2 bg-bg" animate={{ top: arrow - 5 }} transition={spring} />
          <div className="relative h-full w-full overflow-hidden rounded-2xl border border-line2 bg-bg shadow-[0_24px_60px_-16px_rgba(0,0,0,.6)]">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div key={st.item.slug} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.16 }}>
                <Demo item={st.item} mode={st.item.family === 'blocks' ? 'thumb' : 'frame'} />
              </motion.div>
            </AnimatePresence>
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-bg via-bg/80 to-transparent px-3.5 pb-2.5 pt-10">
              <span className="truncate text-[13px] font-medium text-tx">{st.item.name}</span>
              <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-faint">{familyById[st.item.family]?.name}</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
