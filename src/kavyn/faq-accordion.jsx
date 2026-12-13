'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

const GROUPS = [
  {
    title: 'Pricing',
    items: [
      {
        q: 'Is there a free tier?',
        a: 'Yes. Hobby projects run free with generous limits. You only pay when you add a team.',
      },
      {
        q: 'Can I change plans at any time?',
        a: 'Yes. Upgrades apply at once and downgrades take effect at the end of the billing month.',
      },
      {
        q: 'Do you offer refunds?',
        a: 'Write to us within 14 days of a charge and we refund it in full.',
      },
    ],
  },
  {
    title: 'Platform',
    items: [
      {
        q: 'Where does my code run?',
        a: 'In every edge location we have. Requests go to the nearest one.',
      },
      {
        q: 'Can I use my own domain?',
        a: 'Point a CNAME at us and SSL is issued in about a minute.',
      },
      {
        q: 'How do rollbacks work?',
        a: 'Every deploy is kept. Pick one and it goes live instantly.',
      },
    ],
  },
  {
    title: 'Account',
    items: [
      {
        q: 'How many people can I invite?',
        a: 'As many as your plan allows, and you can remove anyone at any time.',
      },
      {
        q: 'How do I reach support?',
        a: 'Email us and a person replies within one business day.',
      },
      {
        q: 'What happens if I cancel?',
        a: 'Your sites stay online until the end of the period you already paid for.',
      },
    ],
  },
]

const LINE_VARS = {
  '--faq-line': 'color-mix(in oklab, var(--tx) 20%, transparent)',
  '--faq-bg': 'var(--bg)',
  '--faq-h': '1px',
  '--faq-w': '5px',
  '--faq-fade': '90%',
  '--faq-offset': '100px',
}

const DASH_H =
  'linear-gradient(to right, var(--faq-line), var(--faq-line) 50%, transparent 0, transparent)'
const DASH_V =
  'linear-gradient(to bottom, var(--faq-line), var(--faq-line) 50%, transparent 0, transparent)'
const MASK =
  'linear-gradient(to left, var(--faq-bg) var(--faq-fade), transparent), linear-gradient(to right, var(--faq-bg) var(--faq-fade), transparent), linear-gradient(black, black)'

// Four 5px dashes along the open card's edge, each fading out toward both ends.
function DashedLines() {
  const base = {
    position: 'absolute',
    maskImage: MASK,
    WebkitMaskImage: MASK,
    maskComposite: 'exclude',
    WebkitMaskComposite: 'xor',
    zIndex: 30,
  }
  const horizontal = {
    ...base,
    left: 'calc(var(--faq-offset) / 2 * -1)',
    width: 'calc(100% + var(--faq-offset))',
    height: 'var(--faq-h)',
    backgroundImage: DASH_H,
    backgroundSize: 'var(--faq-w) var(--faq-h)',
  }
  const vertical = {
    ...base,
    top: 'calc(var(--faq-offset) / 2 * -1)',
    height: 'calc(100% + var(--faq-offset))',
    width: 'var(--faq-h)',
    backgroundImage: DASH_V,
    backgroundSize: 'var(--faq-h) var(--faq-w)',
  }
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0" style={LINE_VARS}>
      <div style={{ ...horizontal, top: '-2px' }} />
      <div style={{ ...horizontal, bottom: '-2px' }} />
      <div style={{ ...vertical, left: '-2px' }} />
      <div style={{ ...vertical, right: '-2px', left: 'auto' }} />
    </div>
  )
}

function Plus({ open }) {
  return (
    <span className={`ml-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-45' : ''}`}>
      <svg
        className="size-5 text-mute"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </span>
  )
}

export default function FaqAccordion({
  groups = GROUPS,
  title = 'Frequently Asked Questions',
  subtitle = 'Everything you need to know before you ship.',
  className = '',
}) {
  const [open, setOpen] = useState('0-0')
  const root = useRef(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    function onPointerDown(e) {
      if (root.current && !root.current.contains(e.target)) setOpen(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  return (
    <>
      <section
        ref={root}
        className={`mx-auto w-full max-w-4xl overflow-hidden px-4 py-20 md:px-8 md:py-32 ${className}`}
      >
        <h2
          className="mx-auto max-w-5xl text-center text-3xl font-medium tracking-tight md:text-4xl md:leading-tight"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, color-mix(in oklab, var(--tx) 72%, transparent), var(--tx) 55%, var(--tx))',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          {title}
        </h2>
        {subtitle ? (
          <p className="mx-auto mt-4 max-w-2xl text-center text-sm font-normal text-mute md:text-base">
            {subtitle}
          </p>
        ) : null}

        <div className="relative mt-16 flex w-full flex-col gap-12 px-4 md:px-8">
          {groups.map((group, gi) => (
            <div key={group.title}>
              <h3 className="mb-6 text-lg font-medium text-tx">{group.title}</h3>
              <div className="flex flex-col gap-3">
                {group.items.map((item, ii) => {
                  const id = `${gi}-${ii}`
                  const isOpen = open === id
                  return (
                    <div
                      key={item.q}
                      className={`relative rounded-lg transition-all duration-200 ${
                        isOpen
                          ? 'kavyn-faq-open shadow-sm ring-1 ring-line2 shadow-black/10'
                          : 'hover:bg-panel'
                      }`}
                    >
                      {isOpen ? <DashedLines /> : null}
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : id)}
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${id}`}
                        className="flex w-full items-center justify-between px-4 py-4 text-left"
                      >
                        <span className="text-sm font-medium text-tx md:text-base">{item.q}</span>
                        <Plus open={isOpen} />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen ? (
                          <motion.div
                            key="panel"
                            id={`faq-panel-${id}`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={
                              reduce ? { duration: 0 } : { duration: 0.15, ease: 'easeInOut' }
                            }
                            className="relative overflow-hidden"
                          >
                            <p className="max-w-[90%] px-4 pb-4 text-sm text-mute">{item.a}</p>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      <style>{`.kavyn-faq-open{background:var(--panel)}.light .kavyn-faq-open{background:var(--bg)}`}</style>
    </>
  )
}
