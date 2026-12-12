'use client'

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import DitherWash from './dither-wash'

/* ── types ───────────────────────────────────────────────────────────────── */

export type PlanPrice =
  | { kind: 'amount'; amount: number; period: string }
  | { kind: 'contact' }

export type PlanFeature = { label: string; tag?: string }
export type PlanCta = { label: string; variant?: 'solid' | 'outline' }

export type Plan = {
  id: string
  name: string
  price: PlanPrice
  cta: PlanCta
  features: readonly PlanFeature[]
  description?: string
  divider?: string
}

export type PricingLiftProps = {
  plans?: readonly Plan[]
  featured?: number
  badge?: string
  currency?: string
  motion?: boolean
  onChoose?: (plan: Plan, index: number) => void
  className?: string
  children?: ReactNode
}

export type PricingCardProps = { plan: Plan; index: number }

/* ── price ───────────────────────────────────────────────────────────────── */

export const amount = (value: number, period = 'month'): PlanPrice => ({ kind: 'amount', amount: value, period })
export const contact = (): PlanPrice => ({ kind: 'contact' })

const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
// A cent price always shows two decimals, so 0.5 reads as money and not as a half.
const cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** The only place a price becomes text. A contact plan has no number to print, so it cannot render 0. */
export function priceLabel(price: PlanPrice, currency: string): string | null {
  if (price.kind === 'contact') return null
  const n = Number(price.amount)
  if (!Number.isFinite(n)) return null
  return `${currency}${Number.isInteger(n) ? money.format(n) : cents.format(n)}`
}

/** A currency is a prefix, never an amount: digits and spaces are dropped and an empty value falls back to $. */
const symbol = (v: string) => String(v ?? '').replace(/[\d\s]/g, '').slice(0, 6) || '$'


/* ── icons ───────────────────────────────────────────────────────────────── */

const Check = () => (
  <span aria-hidden="true" className="mt-[0.18em] grid size-[1.15em] shrink-0 place-items-center rounded-full bg-line2 text-tx">
    <svg viewBox="0 0 24 24" className="size-[0.7em]" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    </svg>
  </span>
)
const Sparkle = () => (
  <svg viewBox="0 0 24 24" className="size-[0.9em]" fill="currentColor" aria-hidden="true">
    <path d="M12 2.5l1.6 5.2 5.2 1.6-5.2 1.6L12 16.1l-1.6-5.2L5.2 9.3l5.2-1.6L12 2.5Z" />
    <path d="M18.6 14.6l.8 2.5 2.5.8-2.5.8-.8 2.5-.8-2.5-2.5-.8 2.5-.8.8-2.5Z" opacity=".7" />
  </svg>
)
const Chevron = () => (
  <svg viewBox="0 0 24 24" className="pl-chev size-[1em]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 5.5 15.5 12 9 18.5" />
  </svg>
)

/* ── context ─────────────────────────────────────────────────────────────── */

type RootContext = {
  featured: number
  badge: string
  currency: string
  motion: boolean
  count: number
  names: readonly string[]
  onChoose?: (plan: Plan, index: number) => void
}

const RootCtx = createContext<RootContext | null>(null)

function useRoot(): RootContext {
  const ctx = useContext(RootCtx)
  if (!ctx) throw new Error('PricingLift.Card has to be rendered inside PricingLift')
  return ctx
}

/* ── defaults ────────────────────────────────────────────────────────────── */

const DEFAULT_PLANS: readonly Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'Free for good. No card, no trial clock.',
    price: amount(0, 'forever'),
    cta: { label: 'Start free', variant: 'outline' },
    features: [
      { label: '3 projects' },
      { label: 'Every component in the library' },
      { label: 'Community support' },
      { label: 'Updates as they ship' },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'For work you invoice.',
    price: amount(19, 'month'),
    cta: { label: 'Get Pro' },
    features: [
      { label: 'Unlimited projects' },
      { label: 'New components on release day' },
      { label: 'Figma files for every block' },
      { label: 'Licence covers client work' },
      { label: 'Email support, one business day' },
    ],
  },
  {
    id: 'team',
    name: 'Team',
    description: 'One shared library instead of three forks.',
    price: amount(49, 'month'),
    cta: { label: 'Start with Team', variant: 'outline' },
    features: [
      { label: 'Everything in Pro' },
      { label: '10 seats, more any time' },
      { label: 'Shared tokens and components' },
      { label: 'Reviewer access without a seat' },
      { label: 'Onboarding call with us' },
    ],
  },
]

/* ── styles ──────────────────────────────────────────────────────────────── */

// Behaviour only: the hover cascade, the front-of-row stacking and the shadow fade. Layout, type, colour and spacing
// are Tailwind classes on the elements, and every size there is calc()d from --pl-scale, so one token drives the card.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap');
.pl-root{font-family:'Figtree',ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;container:pl / inline-size}
/* The grid answers to the space this section is given, not the window, so it reads the same inside a docs
   preview frame and at full page width. Every track has a 220px floor, so a card can never be squeezed
   below a readable width. The thresholds are the content width the tracks need, so a card stacks
   into one column before it would ever be squeezed. */
.pl-grid{display:grid;grid-template-columns:minmax(220px,1fr);gap:1rem}
@container pl (min-width:480px){
  .pl-grid[data-cols="2"]{grid-template-columns:repeat(2,minmax(220px,1fr))}
}
@container pl (min-width:730px){
  .pl-grid[data-cols="3"]{grid-template-columns:minmax(220px,1fr) minmax(246px,1.12fr) minmax(220px,1fr)}
}
@container pl (min-width:860px){
  .pl-grid[data-cols="4"]{grid-template-columns:repeat(4,minmax(200px,1fr))}
}
.pl-card{position:relative;contain:layout paint;isolation:isolate;display:flex;flex-direction:column;min-width:0;--pl-scale:1;
  --pl-dot:color-mix(in oklab,var(--tx) 52%,var(--panel));--dither-wash-opacity:.6;
  padding:calc(1.35rem*var(--pl-scale)) calc(1.25rem*var(--pl-scale)) calc(1.6rem*var(--pl-scale));
  transform:translate3d(0,var(--pl-lift,0px),0) scale(var(--pl-hover,1));transform-origin:center center;z-index:0;
  transition:transform .22s cubic-bezier(.22,.72,.24,1),border-color .22s ease,background-color .22s ease}
.light .pl-card{--pl-dot:color-mix(in oklab,var(--tx) 34%,var(--panel));--dither-wash-opacity:.32}
.pl-card:hover,.pl-card:focus-within{--pl-lift:-5px;--pl-hover:1.022;z-index:30;
  transition:transform .32s cubic-bezier(.16,1,.3,1),border-color .32s ease,background-color .32s ease}
.pl-hot{z-index:10}
/* two shadows, a tight contact layer and a wide soft one, eased in by opacity so nothing animates the blur */
.pl-card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:-1;opacity:0;
  box-shadow:0 2px 4px -2px rgba(0,0,0,.5),0 26px 60px -34px rgba(0,0,0,.9);
  transition:opacity .3s cubic-bezier(.16,1,.3,1)}
.pl-card:hover::after,.pl-card:focus-within::after{opacity:1}
/* a hairline that is brighter at the top edge and fades down the sides */
.pl-card::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;padding:1px;
  background:linear-gradient(180deg,color-mix(in oklab,var(--tx) 16%,transparent),transparent 55%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}
/* 1px inner top highlight, the light catching the top edge */
.pl-card{box-shadow:inset 0 1px 0 color-mix(in oklab,var(--tx) 7%,transparent)}
.pl-scrim{position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:radial-gradient(118% 88% at 50% 42%,color-mix(in oklab,var(--pl-surface) 90%,transparent) 36%,transparent 78%)}
.pl-field{opacity:0;transition:opacity .3s cubic-bezier(.16,1,.3,1)}
.pl-card:hover .pl-field,.pl-card:focus-within .pl-field{opacity:1;animation:pl-field-in .32s cubic-bezier(.16,1,.3,1)}
@keyframes pl-field-in{from{opacity:0;transform:scale(1.012)}to{opacity:1;transform:none}}
.pl-badge{box-shadow:inset 0 1px 0 color-mix(in oklab,var(--tx) 10%,transparent),0 1px 2px rgba(0,0,0,.3)}
.pl-cta{position:relative;overflow:hidden;background-image:linear-gradient(180deg,color-mix(in oklab,var(--tx) 4%,transparent),transparent)}
.pl-cta::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  box-shadow:inset 0 1px 0 color-mix(in oklab,var(--bg) 30%,transparent)}
.pl-cta:active{transform:translateY(1px)}
.pl-row{transition:transform .34s cubic-bezier(.16,1,.3,1),opacity .34s cubic-bezier(.16,1,.3,1);transition-delay:0ms}
.pl-card:hover .pl-row,.pl-card:focus-within .pl-row{transform:none;opacity:1;transition-delay:calc(var(--pl-i,0) * 26ms)}
.pl-card .pl-row{transform:translateY(3px);opacity:.86}
.pl-chev{opacity:0;transform:translateX(-5px);transition:opacity .3s cubic-bezier(.16,1,.3,1),transform .3s cubic-bezier(.16,1,.3,1)}
.pl-card:hover .pl-chev,.pl-card:focus-within .pl-chev{opacity:1;transform:translateX(0)}
.pl-name{color:color-mix(in oklab,var(--tx) 84%,transparent);transition:color .3s cubic-bezier(.16,1,.3,1)}
.pl-card:hover .pl-name,.pl-card:focus-within .pl-name{color:var(--tx)}
.pl-rule{background:linear-gradient(90deg,transparent,var(--line) 18%,var(--line) 82%,transparent)}
.pl-card:focus-visible,.pl-card:has(:focus-visible){outline:2px solid var(--tx);outline-offset:3px}
@media (prefers-reduced-motion: reduce){
  .pl-card,.pl-card::after,.pl-field,.pl-row,.pl-chev{transition:none;animation:none}
  .pl-card:hover .pl-row,.pl-card:focus-within .pl-row{transform:none;opacity:1}
}`

/* ── card ────────────────────────────────────────────────────────────────── */

function Card({ plan, index }: PricingCardProps) {
  const { featured, badge, currency, motion: animate, names, onChoose } = useRoot()
  const hot = index === featured
  const [live, setLive] = useState(false)
  const price = priceLabel(plan.price, currency)
  const divider = plan.divider
  const ctaSolid = plan.cta.variant ? plan.cta.variant === 'solid' : hot
  const labelId = `pl-${plan.id}-${index}`

  return (
    <motion.div
      className="pl-cell min-w-0"
      // Spread rather than pass undefined: exactOptionalPropertyTypes rejects an explicit undefined.
      {...(animate ? { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 } } : { initial: false })}
      transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.9, delay: animate ? index * 0.06 : 0 }}
    >
      <article
        aria-labelledby={labelId}
        style={{ '--pl-surface': hot ? 'var(--panel2)' : 'var(--panel)' } as CSSProperties}
        className={`pl-card h-full rounded-[calc(1.1rem*var(--pl-scale))] border p-[calc(1.25rem*var(--pl-scale))] transition-colors ${
          hot
            ? 'border-line2 bg-panel2 hover:border-[color-mix(in_oklab,var(--tx)_30%,var(--line2))]'
            : 'border-line bg-panel hover:border-line2'
        }`}
        onPointerEnter={() => setLive(true)}
        onPointerLeave={() => setLive(false)}
        onFocus={() => setLive(true)}
        onBlur={() => setLive(false)}
      >
        <DitherWash className="pl-field" ink="var(--pl-dot)" cell={2} direction="up" motion={live && animate} />
        <div aria-hidden="true" className="pl-scrim" />
        <div className="relative z-10 flex h-full flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <h3 id={labelId} className="pl-name min-w-0 break-normal font-semibold tracking-[-0.015em] text-[calc(1.02rem*var(--pl-scale))]">
              {plan.name}
            </h3>
            {hot && badge && (
              <span
                aria-label={badge}
                className="pl-badge mt-px shrink-0 whitespace-nowrap rounded-full border border-[color-mix(in_oklab,var(--tx)_22%,transparent)] bg-[color-mix(in_oklab,var(--tx)_10%,transparent)] px-[calc(0.5rem*var(--pl-scale))] py-[calc(0.16rem*var(--pl-scale))] text-[calc(0.56rem*var(--pl-scale))] font-medium uppercase tracking-[0.13em] text-tx"
              >
                {badge}
              </span>
            )}
          </div>

          <div className="mt-[calc(0.8rem*var(--pl-scale))] flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className="min-w-0 whitespace-nowrap font-semibold tabular-nums tracking-[-0.035em] text-tx text-[calc(2.35rem*var(--pl-scale))] leading-[1.12]">
              {price ?? 'Custom'}
            </span>
            {plan.price.kind === 'amount' && (
              <span className="text-mute text-[calc(0.76rem*var(--pl-scale))] leading-none">/{plan.price.period}</span>
            )}
          </div>

          {plan.description && (
            <p className="mt-[calc(0.75rem*var(--pl-scale))] text-mute text-[calc(0.78rem*var(--pl-scale))] leading-[1.5]">
              {plan.description}
            </p>
          )}

          {divider ? (
            <div className="mt-[calc(1.15rem*var(--pl-scale))] flex items-center gap-2.5">
              <span aria-hidden="true" className="pl-rule h-px flex-1" />
              <p className="whitespace-nowrap text-faint text-[calc(0.54rem*var(--pl-scale))] font-medium uppercase tracking-[0.18em]">
                {divider}
              </p>
              <span aria-hidden="true" className="pl-rule h-px flex-1" />
            </div>
          ) : (
            <div className="mt-[calc(1.15rem*var(--pl-scale))]">
              <span aria-hidden="true" className="pl-rule block h-px w-full" />
            </div>
          )}

          <ul className="mt-[calc(0.85rem*var(--pl-scale))] pb-[0.14rem] space-y-[calc(0.6rem*var(--pl-scale))] text-tx/85 text-[calc(0.78rem*var(--pl-scale))] leading-[1.5]">
            {plan.features.map((f, k) => (
              <li key={`${f.label}-${k}`} className="pl-row flex items-start gap-2.5" style={{ '--pl-i': k } as CSSProperties}>
                <Check />
                <span className="min-w-0 break-words">{f.label}</span>
                {f.tag && (
                  <span className="mt-px inline-flex shrink-0 items-center gap-1 rounded-md border border-line2 bg-panel2 px-[calc(0.35rem*var(--pl-scale))] py-[calc(0.1rem*var(--pl-scale))] text-[calc(0.56rem*var(--pl-scale))] font-medium leading-3 text-mute">
                    <Sparkle />
                    {f.tag}
                  </span>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-auto pt-[calc(1.5rem*var(--pl-scale))]">
            <button
              type="button"
              onClick={() => onChoose?.(plan, index)}
              className={`pl-cta flex w-full items-center justify-center gap-1.5 rounded-lg font-medium outline-none transition-[transform,background-color,filter] duration-150 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-tx h-[calc(2.3rem*var(--pl-scale))] text-[calc(0.79rem*var(--pl-scale))] ${
                ctaSolid ? 'bg-tx text-bg hover:brightness-110' : 'bg-panel2 text-tx hover:bg-line2/70'
              }`}
            >
              {plan.cta.label}
              <Chevron />
            </button>
          </div>
        </div>
      </article>
    </motion.div>
  )
}

/* ── root ────────────────────────────────────────────────────────────────── */

export default function PricingLift({
  plans = DEFAULT_PLANS,
  // The paid middle plan is the one marked, never the free tier: a $0 card flagged as most popular reads as a bug.
  featured = 1,
  badge = 'Most popular',
  currency = '$',
  motion = true,
  onChoose,
  className = '',
  children,
}: PricingLiftProps) {
  const reduce = useReducedMotion()
  const list = plans.length ? plans : DEFAULT_PLANS
  const ctx: RootContext = {
    featured: Math.min(Math.max(0, Math.round(featured)), list.length - 1),
    badge,
    currency: symbol(currency),
    motion: motion && !reduce,
    count: list.length,
    names: list.map((p) => p.name),
    ...(onChoose ? { onChoose } : {}),
  }
  const cols = Math.min(list.length, 4)

  return (
    <RootCtx.Provider value={ctx}>
      <style>{CSS}</style>
      <section
        className={`pl-root relative isolate w-full overflow-hidden rounded-[26px] border border-line bg-bg px-5 py-14 [--pl-veil:0.72] [.light_&]:[--pl-veil:0.3] sm:px-8 sm:py-16 ${className}`}
      >
        <div className="pl-grid relative mx-auto max-w-[1000px] items-stretch" data-cols={cols}>
          {children ?? list.map((plan, index) => <Card key={plan.id} plan={plan} index={index} />)}
        </div>
      </section>
    </RootCtx.Provider>
  )
}

PricingLift.Card = Card
PricingLift.amount = amount
PricingLift.contact = contact
