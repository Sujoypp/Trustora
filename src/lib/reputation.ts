import { formatUnits } from 'viem'
import type { Payment } from '@/lib/trustora'
import { dealState, STATUS, type DealView } from '@/lib/dealLogic'

export interface ReputationInput {
  address: string
  deals: DealView[]
  /** Confirmed payments through the Trustora payment contract for this wallet. */
  payments: Payment[]
  /** Number of transactions this wallet has sent, from the chain. */
  nonce: number | undefined
}

export interface ReputationStats {
  dealsAsBuyer: number
  dealsAsSeller: number
  completedDeals: number
  activeDeals: number
  cancelledDeals: number
  releasedMilestones: number
  refundedMilestones: number
  /** USDC released through escrow, in 6-decimal units. */
  settledVolume: bigint
  paymentsSent: number
  /** Earliest recorded activity, in seconds, or null when there is none. */
  firstActivity: number | null
}

export interface Factor {
  id: string
  label: string
  points: number
  max: number
  detail: string
}

export interface Badge {
  id: string
  label: string
  detail: string
  earned: boolean
}

export type Tier = 'New' | 'Building' | 'Established' | 'Trusted'

export interface Reputation {
  score: number
  tier: Tier
  stats: ReputationStats
  factors: Factor[]
  badges: Badge[]
  hasHistory: boolean
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const usdc = (raw: bigint) => Number(formatUnits(raw, 6))

export function computeReputation(input: ReputationInput): Reputation {
  const { address, deals, payments, nonce } = input
  const mine = deals.filter((d) => same(d.buyer, address) || same(d.seller, address))

  let completedDeals = 0
  let activeDeals = 0
  let cancelledDeals = 0
  let releasedMilestones = 0
  let refundedMilestones = 0
  let settledVolume = 0n
  let first: number | null = null
  const see = (t: number) => {
    if (t > 0 && (first === null || t < first)) first = t
  }

  for (const d of mine) {
    see(d.createdAt)
    const state = dealState(d)
    if (state === 'cancelled') {
      cancelledDeals += 1
      continue
    }
    if (state === 'active' || state === 'awaiting-acceptance') activeDeals += 1
    const released = d.milestones.filter((m) => m.status === STATUS.Released)
    const refunded = d.milestones.filter((m) => m.status === STATUS.Refunded)
    releasedMilestones += released.length
    refundedMilestones += refunded.length
    for (const m of released) settledVolume += m.amount
    if (state === 'completed' && released.length > 0) completedDeals += 1
  }

  const sent = payments.filter((p) => p.direction === 'sent' && p.status === 'confirmed' && !p.label)
  for (const p of payments) if (!p.label) see(p.timestamp)

  const stats: ReputationStats = {
    dealsAsBuyer: mine.filter((d) => same(d.buyer, address)).length,
    dealsAsSeller: mine.filter((d) => same(d.seller, address)).length,
    completedDeals,
    activeDeals,
    cancelledDeals,
    releasedMilestones,
    refundedMilestones,
    settledVolume,
    paymentsSent: sent.length,
    firstActivity: first,
  }

  const settled = releasedMilestones + refundedMilestones
  const refundRate = settled > 0 ? refundedMilestones / settled : 0
  const factors: Factor[] = [
    {
      id: 'deals',
      label: 'Completed deals',
      max: 30,
      points: Math.round(clamp01(completedDeals / 5) * 30),
      detail: `${completedDeals} deal${completedDeals === 1 ? '' : 's'} fully settled with at least one payment released (5 for full points).`,
    },
    {
      id: 'milestones',
      label: 'Released milestones',
      max: 20,
      points: Math.round(clamp01(releasedMilestones / 10) * 20),
      detail: `${releasedMilestones} milestone payment${releasedMilestones === 1 ? '' : 's'} released through escrow (10 for full points).`,
    },
    {
      id: 'volume',
      label: 'Settled volume',
      max: 15,
      points: Math.round(clamp01(usdc(settledVolume) / 1000) * 15),
      detail: `${usdc(settledVolume).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDC released through escrow (1,000 for full points).`,
    },
    {
      id: 'payments',
      label: 'Payment history',
      max: 15,
      points: Math.round(clamp01(stats.paymentsSent / 10) * 15),
      detail: `${stats.paymentsSent} confirmed payment${stats.paymentsSent === 1 ? '' : 's'} sent through the Trustora payment contract (10 for full points).`,
    },
    {
      id: 'reliability',
      label: 'Reliability',
      max: 10,
      points: settled >= 3 ? Math.round((1 - refundRate) * 10) : 0,
      detail: settled >= 3 ? `${Math.round(refundRate * 100)}% of settled milestones ended in a refund.` : 'Needs at least 3 settled milestones to measure.',
    },
    {
      id: 'activity',
      label: 'Wallet activity',
      max: 10,
      points: Math.round(clamp01((nonce ?? 0) / 50) * 10),
      detail: nonce === undefined ? 'Wallet activity could not be read.' : `${nonce} transactions sent from this wallet (50 for full points).`,
    },
  ]

  const score = factors.reduce((sum, f) => sum + f.points, 0)
  const tier: Tier = score >= 75 ? 'Trusted' : score >= 50 ? 'Established' : score >= 20 ? 'Building' : 'New'
  const hasHistory = mine.length > 0 || payments.length > 0

  const badges: Badge[] = [
    { id: 'first-deal', label: 'First deal completed', detail: 'At least one escrow deal fully settled with a released payment.', earned: completedDeals >= 1 },
    { id: 'five-deals', label: '5 deals completed', detail: 'Five escrow deals fully settled with a released payment.', earned: completedDeals >= 5 },
    { id: 'volume', label: '1,000 USDC settled', detail: 'At least 1,000 USDC released through escrow.', earned: usdc(settledVolume) >= 1000 },
    { id: 'reliable', label: 'Reliable record', detail: 'At least 5 settled milestones with refunds on 10% or fewer.', earned: settled >= 5 && refundRate <= 0.1 },
    { id: 'payer', label: 'Active payer', detail: 'At least 10 confirmed payments through the Trustora payment contract.', earned: stats.paymentsSent >= 10 },
  ]

  return { score, tier, stats, factors, badges, hasHistory }
}
