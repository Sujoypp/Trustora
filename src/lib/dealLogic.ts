import type { Address } from 'viem'
import { GRACE_SECONDS } from '@/lib/escrow'

/** Status values of a milestone, in the same order as the contract's enum. */
export const STATUS = { Funded: 0, Delivered: 1, RefundRequested: 2, Released: 3, Refunded: 4 } as const

export const STATUS_LABEL = ['Funded', 'Delivered', 'Refund requested', 'Released', 'Refunded'] as const

export interface MilestoneView {
  amount: bigint
  dueAt: number
  deliveredAt: number
  stateAt: number
  status: number
  description: string
  deliverableUri: string
  refundReason: string
}

export interface DealView {
  id: bigint
  buyer: Address
  seller: Address
  accepted: boolean
  cancelled: boolean
  createdAt: number
  createdBlock: bigint
  milestoneCount: number
  total: bigint
  title: string
  milestones: MilestoneView[]
}

export type Role = 'buyer' | 'seller' | 'viewer'
export type DealState = 'awaiting-acceptance' | 'active' | 'completed' | 'cancelled'

export type ActionKind = 'accept' | 'decline' | 'deliver' | 'release' | 'requestRefund' | 'cancelRefund' | 'rejectRefund' | 'approveRefund' | 'reclaim'

export interface ActionSpec {
  kind: ActionKind
  label: string
  milestone?: number
  tone: 'primary' | 'secondary' | 'danger'
}

const same = (a: string, b?: string) => Boolean(b) && a.toLowerCase() === b!.toLowerCase()

export function roleOf(deal: DealView, me?: string): Role {
  if (same(deal.buyer, me)) return 'buyer'
  if (same(deal.seller, me)) return 'seller'
  return 'viewer'
}

const isOpen = (m: MilestoneView) => m.status <= STATUS.RefundRequested

/** USDC still held by the contract for this deal: funded, delivered or under a refund request. */
export function lockedAmount(deal: DealView): bigint {
  if (deal.cancelled) return 0n
  return deal.milestones.reduce((sum, m) => (isOpen(m) ? sum + m.amount : sum), 0n)
}

export function releasedAmount(deal: DealView): bigint {
  return deal.milestones.reduce((sum, m) => (m.status === STATUS.Released ? sum + m.amount : sum), 0n)
}

export function dealState(deal: DealView): DealState {
  if (deal.cancelled) return 'cancelled'
  if (!deal.accepted) return 'awaiting-acceptance'
  return deal.milestones.every((m) => !isOpen(m)) ? 'completed' : 'active'
}

/** Every action the connected wallet can take on one milestone right now. */
export function milestoneActions(deal: DealView, index: number, me: string | undefined, now: number): ActionSpec[] {
  const m = deal.milestones[index]
  const role = roleOf(deal, me)
  if (!m || role === 'viewer' || deal.cancelled || !deal.accepted || !isOpen(m)) return []
  const out: ActionSpec[] = []
  if (role === 'buyer') {
    if (m.status === STATUS.Delivered) out.push({ kind: 'release', label: 'Release payment', milestone: index, tone: 'primary' })
    if (m.status === STATUS.Funded) out.push({ kind: 'release', label: 'Release early', milestone: index, tone: 'secondary' })
    if (m.status === STATUS.RefundRequested) {
      out.push({ kind: 'release', label: 'Release payment', milestone: index, tone: 'primary' })
      out.push({ kind: 'cancelRefund', label: 'Cancel refund request', milestone: index, tone: 'secondary' })
    } else {
      out.push({ kind: 'requestRefund', label: 'Request refund', milestone: index, tone: 'danger' })
    }
    if (m.status === STATUS.Funded && m.deliveredAt === 0 && now > m.dueAt + GRACE_SECONDS) {
      out.unshift({ kind: 'reclaim', label: 'Reclaim funds', milestone: index, tone: 'primary' })
    }
  } else {
    if (m.status === STATUS.Funded || (m.status === STATUS.RefundRequested && m.deliveredAt === 0)) {
      if (m.deliveredAt === 0 && now > m.dueAt + GRACE_SECONDS) {
        // Delivery window closed: only a refund remains possible.
      } else {
        out.push({ kind: 'deliver', label: 'Mark as delivered', milestone: index, tone: 'primary' })
      }
    }
    if (m.status === STATUS.Delivered) out.push({ kind: 'deliver', label: 'Update delivery link', milestone: index, tone: 'secondary' })
    if (m.status === STATUS.RefundRequested) {
      out.push({ kind: 'approveRefund', label: 'Approve refund', milestone: index, tone: 'primary' })
      out.push({ kind: 'rejectRefund', label: 'Reject refund', milestone: index, tone: 'secondary' })
    } else {
      out.push({ kind: 'approveRefund', label: 'Refund buyer', milestone: index, tone: 'danger' })
    }
  }
  return out
}

export interface NextStep {
  /** The one clear action to show prominently, or null when the deal is waiting on the other party. */
  primary: ActionSpec | null
  /** Plain-English status line for the deal. */
  headline: string
  /** The milestone this step is about, if any. */
  milestone: number | null
}

/** The single next step for the connected wallet on a deal. */
export function nextStep(deal: DealView, me: string | undefined, now: number): NextStep {
  const role = roleOf(deal, me)
  if (deal.cancelled) return { primary: null, headline: 'This deal was cancelled and the funds were returned.', milestone: null }
  if (!deal.accepted) {
    if (role === 'seller') return { primary: { kind: 'accept', label: 'Accept deal', tone: 'primary' }, headline: 'The buyer has funded this deal. Accept it to start work.', milestone: null }
    if (role === 'buyer') return { primary: { kind: 'decline', label: 'Cancel deal', tone: 'danger' }, headline: 'Waiting for the seller to accept. You can cancel for a full refund.', milestone: null }
    return { primary: null, headline: 'Waiting for the seller to accept.', milestone: null }
  }
  const index = deal.milestones.findIndex(isOpen)
  if (index === -1) return { primary: null, headline: 'All milestones are settled.', milestone: null }
  const m = deal.milestones[index]
  const actions = milestoneActions(deal, index, me, now)
  const primary = actions.find((a) => a.tone === 'primary') ?? null
  const n = index + 1
  if (role === 'viewer') return { primary: null, headline: `Milestone ${n} of ${deal.milestones.length} is ${STATUS_LABEL[m.status].toLowerCase()}.`, milestone: index }
  if (role === 'buyer') {
    if (m.status === STATUS.Delivered) return { primary, headline: `Milestone ${n} was delivered. Review the work, then release payment.`, milestone: index }
    if (m.status === STATUS.RefundRequested) return { primary: null, headline: `Waiting for the seller to answer your refund request on milestone ${n}.`, milestone: index }
    if (primary?.kind === 'reclaim') return { primary, headline: `Milestone ${n} was never delivered and is past its grace period. You can reclaim the funds.`, milestone: index }
    return { primary: null, headline: `Waiting for the seller to deliver milestone ${n}.`, milestone: index }
  }
  if (m.status === STATUS.RefundRequested) return { primary, headline: `The buyer asked for a refund on milestone ${n}. Approve or reject it.`, milestone: index }
  if (m.status === STATUS.Delivered) return { primary: null, headline: `Waiting for the buyer to release payment for milestone ${n}.`, milestone: index }
  if (primary) return { primary, headline: `Deliver milestone ${n} and add a link to the work.`, milestone: index }
  return { primary: null, headline: `Milestone ${n} is past its delivery window.`, milestone: index }
}
