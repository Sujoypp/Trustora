import { BadgeCheck, CircleDashed } from 'lucide-react'
import { formatUnits } from 'viem'
import type { Reputation } from '@/lib/reputation'

const muted = { color: 'var(--muted)' } as const

/** The score ring: a stroke that fills in proportion to the score. */
export function ScoreRing({ score, tier, size = 168 }: { score: number; tier: string; size?: number }) {
  const r = 54
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Trust Score ${score} out of 100, ${tier}`}>
      <svg viewBox="0 0 128 128" className="size-full -rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-4xl font-bold tabular-nums">{score}</span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em]" style={muted}>{tier}</span>
      </div>
    </div>
  )
}

export function FactorList({ reputation }: { reputation: Reputation }) {
  return (
    <ul className="space-y-4">
      {reputation.factors.map((f) => (
        <li key={f.id}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold">{f.label}</p>
            <p className="text-sm font-semibold tabular-nums">{f.points}<span style={muted}> / {f.max}</span></p>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--line)' }}>
            <div className="h-full rounded-full" style={{ width: `${(f.points / f.max) * 100}%`, background: 'var(--accent)' }} />
          </div>
          <p className="mt-1.5 text-xs" style={muted}>{f.detail}</p>
        </li>
      ))}
    </ul>
  )
}

/** Earned badges are gold because every one is backed by onchain records. */
export function BadgeGrid({ reputation }: { reputation: Reputation }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {reputation.badges.map((b) => (
        <li key={b.id} className="glass-inner flex items-start gap-3 p-4" style={b.earned ? { borderColor: 'rgba(232,196,122,0.4)' } : { opacity: 0.7 }}>
          <span className="mt-0.5 shrink-0" style={{ color: b.earned ? 'var(--gold)' : 'var(--subtle)' }}>
            {b.earned ? <BadgeCheck className="size-5" aria-hidden="true" /> : <CircleDashed className="size-5" aria-hidden="true" />}
          </span>
          <span>
            <span className="block text-sm font-semibold" style={b.earned ? { color: 'var(--gold)' } : undefined}>
              {b.label} <span className="sr-only">{b.earned ? '(verified)' : '(not earned yet)'}</span>
            </span>
            <span className="block text-xs" style={muted}>{b.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function StatsGrid({ reputation }: { reputation: Reputation }) {
  const s = reputation.stats
  const items: [string, string][] = [
    ['Completed deals', s.completedDeals.toString()],
    ['Active deals', s.activeDeals.toString()],
    ['Deals as buyer', s.dealsAsBuyer.toString()],
    ['Deals as seller', s.dealsAsSeller.toString()],
    ['Released milestones', s.releasedMilestones.toString()],
    ['Settled volume', `${Number(formatUnits(s.settledVolume, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDC`],
    ['Payments sent', s.paymentsSent.toString()],
    ['Refunded milestones', s.refundedMilestones.toString()],
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="glass-inner p-4">
          <dt className="eyebrow">{label}</dt>
          <dd className="display mt-1 text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
