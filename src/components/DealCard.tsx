import { useState } from 'react'
import { Check, CircleDot, ExternalLink, Undo2 } from 'lucide-react'
import { AddressBadge } from '@/components/AddressBadge'
import { TxLink } from '@/components/TxLink'
import { useDealCreationTx } from '@/hooks/useEscrow'
import type { EscrowTx } from '@/hooks/useEscrowTx'
import { dealState, lockedAmount, milestoneActions, nextStep, roleOf, STATUS, STATUS_LABEL, type ActionSpec, type DealView } from '@/lib/dealLogic'
import { MAX_REASON_BYTES, MAX_URI_BYTES } from '@/lib/escrow'
import { formatUsdc, fullDate } from '@/lib/format'

const muted = { color: 'var(--muted)' } as const
const bytes = (s: string) => new TextEncoder().encode(s).length
const isWebLink = (s: string) => /^https?:\/\//i.test(s)

const STATE_LABEL = { 'awaiting-acceptance': 'Awaiting seller', active: 'Active', completed: 'Completed', cancelled: 'Cancelled' } as const
const STATE_COLOR = { 'awaiting-acceptance': 'var(--amber)', active: 'var(--accent-hover)', completed: 'var(--emerald)', cancelled: 'var(--subtle)' } as const

const CALLS: Record<ActionSpec['kind'], { fn: string; title: string; success: string }> = {
  accept: { fn: 'acceptDeal', title: 'Accepting the deal', success: 'Deal accepted' },
  decline: { fn: 'declineDeal', title: 'Cancelling the deal', success: 'Deal cancelled and refunded' },
  deliver: { fn: 'markDelivered', title: 'Recording delivery', success: 'Delivery recorded' },
  release: { fn: 'releasePayment', title: 'Releasing payment', success: 'Payment released' },
  requestRefund: { fn: 'requestRefund', title: 'Requesting a refund', success: 'Refund requested' },
  cancelRefund: { fn: 'cancelRefundRequest', title: 'Cancelling the request', success: 'Refund request cancelled' },
  rejectRefund: { fn: 'rejectRefund', title: 'Rejecting the request', success: 'Refund request rejected' },
  approveRefund: { fn: 'approveRefund', title: 'Refunding the buyer', success: 'Refund sent to the buyer' },
  reclaim: { fn: 'reclaimOverdue', title: 'Reclaiming your funds', success: 'Funds reclaimed' },
}

/** What each action does, shown before the wallet is asked to sign. */
const CONFIRM_TEXT: Partial<Record<ActionSpec['kind'], string>> = {
  release: 'This sends the milestone payment to the seller. It cannot be undone.',
  approveRefund: 'This returns the milestone amount to the buyer. It cannot be undone.',
  reclaim: 'This returns the undelivered milestone amount to you.',
  decline: 'This cancels the deal and returns every locked milestone to the buyer.',
  accept: 'You agree to deliver the milestones for the amounts and deadlines shown.',
  rejectRefund: 'The milestone goes back to its previous state and the buyer is notified onchain.',
  cancelRefund: 'The milestone goes back to its previous state.',
}

function Step({ status }: { status: number }) {
  const done = status === STATUS.Released
  const refunded = status === STATUS.Refunded
  const color = done ? 'var(--emerald)' : refunded ? 'var(--subtle)' : status === STATUS.RefundRequested ? 'var(--amber)' : 'var(--accent-hover)'
  return (
    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }} aria-hidden="true">
      {done ? <Check className="size-3.5" /> : refunded ? <Undo2 className="size-3.5" /> : <CircleDot className="size-3.5" />}
    </span>
  )
}

export function DealCard({ deal, me, now, tx }: { deal: DealView; me?: string; now: number; tx: EscrowTx }) {
  const role = roleOf(deal, me)
  const state = dealState(deal)
  const step = nextStep(deal, me, now)
  const [open, setOpen] = useState<{ spec: ActionSpec } | null>(null)
  const [text, setText] = useState('')
  const [showDetails, setShowDetails] = useState(false)
  const creation = useDealCreationTx(deal.id, deal.createdBlock, showDetails)
  const counterparty = role === 'buyer' ? deal.seller : deal.buyer
  const locked = lockedAmount(deal)

  const others: ActionSpec[] = []
  deal.milestones.forEach((_, i) => {
    for (const a of milestoneActions(deal, i, me, now)) {
      if (step.primary && a.kind === step.primary.kind && a.milestone === step.primary.milestone) continue
      others.push(a)
    }
  })
  const dealLevel: ActionSpec[] = []
  if (!deal.cancelled && !deal.accepted && role !== 'viewer' && step.primary?.kind !== 'accept' && role === 'seller') dealLevel.push({ kind: 'decline', label: 'Decline deal', tone: 'danger' })

  function begin(spec: ActionSpec) {
    setText('')
    setOpen({ spec })
  }

  const needsText = open?.spec.kind === 'deliver' || open?.spec.kind === 'requestRefund'
  const textLimit = open?.spec.kind === 'deliver' ? MAX_URI_BYTES : MAX_REASON_BYTES
  const textOk = !needsText || (text.trim().length > 0 && bytes(text.trim()) <= textLimit)

  async function confirm() {
    if (!open || !textOk) return
    const { spec } = open
    const call = CALLS[spec.kind]
    const idx = spec.milestone
    const args: unknown[] = [deal.id]
    if (idx !== undefined) args.push(BigInt(idx))
    if (needsText) args.push(text.trim())
    const receipt = await tx.run({ functionName: call.fn, args, title: call.title, success: call.success })
    if (receipt) setOpen(null)
  }

  const btn = (spec: ActionSpec, big = false) => (
    <button
      key={`${spec.kind}-${spec.milestone ?? 'deal'}`}
      type="button"
      disabled={tx.busy}
      onClick={() => begin(spec)}
      className={`${spec.tone === 'primary' ? 'cta' : 'ghost-btn border'} ${big ? 'px-6 text-sm' : 'min-h-10 px-3.5 text-xs'} font-semibold`}
      style={spec.tone === 'danger' ? { color: 'var(--danger)' } : undefined}
    >
      {spec.label}
      {spec.milestone !== undefined && !big ? ` (milestone ${spec.milestone + 1})` : ''}
    </button>
  )

  return (
    <article className="glass p-5 sm:p-7" aria-label={deal.title}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Deal #{deal.id.toString()}</p>
          <h3 className="display mt-1 break-words text-xl font-semibold">{deal.title}</h3>
          <p className="mt-1 text-xs" style={muted}>
            You are the <strong style={{ color: 'var(--ink)' }}>{role === 'viewer' ? 'viewer' : role}</strong>. {role === 'buyer' ? 'Seller' : 'Buyer'}: <span className="mono">{counterparty.slice(0, 6)}…{counterparty.slice(-4)}</span>
          </p>
        </div>
        <div className="text-right">
          <span className="inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ borderColor: 'var(--border)', color: STATE_COLOR[state] }}>
            {STATE_LABEL[state]}
          </span>
          <p className="display mt-2 text-lg font-semibold tabular-nums">{formatUsdc(deal.total)} USDC</p>
          <p className="text-xs" style={muted}>{formatUsdc(locked)} USDC locked</p>
        </div>
      </header>

      <ol className="mt-5 space-y-4 border-l pl-5" style={{ borderColor: 'var(--border)' }} aria-label="Milestones">
        {deal.milestones.map((m, i) => (
          <li key={i} className="relative flex gap-3">
            <span className="absolute -left-[2.15rem] top-0.5 bg-[var(--card)] p-0.5"><Step status={m.status} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{i + 1}. {m.description}</p>
                <p className="text-sm font-semibold tabular-nums">{formatUsdc(m.amount)} USDC</p>
              </div>
              <p className="mt-0.5 text-xs" style={muted}>
                {STATUS_LABEL[m.status]} · due {fullDate(m.dueAt)}
                {m.deliveredAt > 0 && ` · delivered ${fullDate(m.deliveredAt)}`}
              </p>
              {m.deliverableUri && (
                <p className="mt-1 break-all text-xs">
                  Delivery:{' '}
                  {isWebLink(m.deliverableUri) ? (
                    <a href={m.deliverableUri} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 underline underline-offset-2" style={{ color: 'var(--teal)' }}>
                      {m.deliverableUri} <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="mono">{m.deliverableUri}</span>
                  )}
                </p>
              )}
              {m.status === STATUS.RefundRequested && m.refundReason && <p className="mt-1 text-xs" style={{ color: 'var(--amber)' }}>Refund reason: {m.refundReason}</p>}
            </div>
          </li>
        ))}
      </ol>

      <div className="glass-inner mt-6 space-y-3 p-4" role="status">
        <p className="text-sm font-medium">{step.headline}</p>
        {step.primary && !open && <div>{btn(step.primary, true)}</div>}
        {open && (
          <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-sm font-semibold">{open.spec.label}{open.spec.milestone !== undefined ? ` · milestone ${open.spec.milestone + 1}` : ''}</p>
            {CONFIRM_TEXT[open.spec.kind] && <p className="text-xs" style={muted}>{CONFIRM_TEXT[open.spec.kind]}</p>}
            {needsText && (
              <>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={open.spec.kind === 'deliver' ? 'Link to the delivered work (https://...)' : 'Why are you requesting a refund?'}
                  aria-label={open.spec.kind === 'deliver' ? 'Delivery link' : 'Refund reason'}
                  className="glass-inner min-h-11 w-full bg-transparent px-3 text-sm outline-none"
                />
                {bytes(text) > textLimit && <p className="text-xs" style={{ color: 'var(--amber)' }}>Too long ({textLimit} bytes at most).</p>}
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void confirm()} disabled={!textOk || tx.busy} className="cta px-5 text-sm">
                {tx.busy ? 'Confirming...' : 'Confirm in wallet'}
              </button>
              <button type="button" onClick={() => setOpen(null)} disabled={tx.busy} className="ghost-btn min-h-11 border px-4 text-sm font-semibold">
                Cancel
              </button>
            </div>
          </div>
        )}
        {!open && (others.length > 0 || dealLevel.length > 0) && (
          <div className="flex flex-wrap gap-2">{[...others, ...dealLevel].map((a) => btn(a))}</div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs" style={muted}>
        <span>Created {fullDate(deal.createdAt)}</span>
        <button type="button" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails} className="font-medium underline-offset-4 hover:underline" style={{ color: 'var(--teal)' }}>
          {showDetails ? 'Hide proof' : 'Show proof'}
        </button>
      </div>
      {showDetails && (
        <dl className="glass-inner mt-3 space-y-2 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2"><dt style={muted}>Buyer</dt><dd><AddressBadge address={deal.buyer} short /></dd></div>
          <div className="flex flex-wrap items-center justify-between gap-2"><dt style={muted}>Seller</dt><dd><AddressBadge address={deal.seller} short /></dd></div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt style={muted}>Created in transaction</dt>
            <dd>{creation.isPending ? 'Looking it up...' : creation.data ? <TxLink hash={creation.data} /> : 'Not found at block ' + deal.createdBlock.toString()}</dd>
          </div>
        </dl>
      )}
    </article>
  )
}
