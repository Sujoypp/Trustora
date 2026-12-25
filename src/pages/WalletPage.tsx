import { ArrowRightLeft, ArrowUpRight, Link2, Network, QrCode } from 'lucide-react'
import { PortfolioStrip } from '@/components/PortfolioStrip'
import { StatusPill } from '@/components/ActivityFeed'
import { StatCard } from '@/components/StatCard'
import { EmptyState, Skeleton } from '@/components/states'
import { PageHeader } from '@/components/PageHeader'
import { useClaimable, useDeals, useEscrowDeployment } from '@/hooks/useEscrow'
import { useEscrowTx } from '@/hooks/useEscrowTx'
import { useApp } from '@/lib/appContext'
import { lockedAmount, roleOf } from '@/lib/dealLogic'
import { formatUsdc, timeAgo } from '@/lib/format'
import { MASK } from '@/lib/prefs'
import { paymentToReceipt } from '@/lib/receipt'
import { navigate } from '@/lib/router'

const muted = { color: 'var(--muted)' } as const

export function WalletPage() {
  const app = useApp()
  const me = app.address
  const deployment = useEscrowDeployment()
  const ready = deployment.state === 'ready'
  const deals = useDeals(ready ? me : undefined)
  const claimable = useClaimable(ready ? me : undefined)
  const tx = useEscrowTx()
  const hide = app.prefs.hideBalances
  const money = (raw: bigint) => (hide ? MASK : `${formatUsdc(raw)} USDC`)
  const locked = (deals.data ?? []).filter((d) => roleOf(d, me) === 'buyer').reduce((s, d) => s + lockedAmount(d), 0n)
  const available = app.balance?.raw ?? 0n
  const credit = claimable.data ?? 0n
  const recent = app.history.payments.slice(0, 5)

  return (
    <div className="mx-auto max-w-4xl">
      {tx.progress}
      <PageHeader />
      <div className="space-y-10">
        <PortfolioStrip connected={app.isConnected} balanceRaw={app.balance?.raw} loading={app.balanceLoading} hideBalance={hide} payments={app.history.payments} />

        <section aria-label="Available and locked balance" className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Available" value={app.balanceLoading ? <Skeleton className="h-8 w-28" /> : money(available)} note="Ready to send, swap or bridge" />
          <StatCard label="Locked in escrow" tone="blue" value={ready ? money(locked) : 'Not set up'} note={ready ? 'Held by the escrow contract until you release it' : 'Appears once the escrow contract is configured'} />
          <StatCard label="Total" tone="teal" value={ready ? money(available + locked) : money(available)} note={ready ? 'Available plus locked' : 'Wallet balance only'} />
        </section>

        {ready && credit > 0n && (
          <section className="glass flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between" aria-label="Claimable payout">
            <div>
              <p className="display font-semibold">{money(credit)} is waiting to be claimed</p>
              <p className="mt-1 text-sm" style={muted}>A payout to your wallet could not be sent directly, so the contract kept it for you. Claim it to your wallet.</p>
            </div>
            <button type="button" disabled={tx.busy || !me} onClick={() => me && void tx.run({ functionName: 'claim', args: [me], title: 'Claiming your payout', success: 'Payout claimed' })} className="cta px-6 text-sm">
              {tx.busy ? 'Confirming...' : 'Claim to my wallet'}
            </button>
          </section>
        )}

        <section aria-label="Wallet actions">
          <h2 className="display text-xl font-semibold">What you can do</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Send USDC', note: 'Fast peer-to-peer transfers', icon: ArrowUpRight, to: '/send' },
              { label: 'Receive and QR', note: 'QR code and payment requests', icon: QrCode, to: '/receive' },
              { label: 'Swap', note: 'USDC, EURC and cirBTC', icon: ArrowRightLeft, to: '/swap' },
              { label: 'Bridge', note: 'Move USDC with Circle CCTP', icon: Network, to: '/bridge' },
            ].map((a) => (
              <button key={a.to} type="button" onClick={() => navigate(a.to)} className="glass glass-hover flex flex-col gap-2 p-5 text-left transition-transform duration-150 hover:-translate-y-0.5">
                <a.icon className="size-6" style={{ color: 'var(--accent-hover)' }} aria-hidden="true" />
                <span className="display font-semibold">{a.label}</span>
                <span className="text-xs" style={muted}>{a.note}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
            <Link2 className="size-3.5" aria-hidden="true" /> Payment requests with an amount and a reference are in Receive.
          </p>
        </section>

        <section aria-label="Recent transactions">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl font-semibold">Recent transactions</h2>
            <button type="button" onClick={() => navigate('/activity')} className="text-sm font-medium" style={{ color: 'var(--teal)' }}>
              Open Activity
            </button>
          </div>
          {recent.length === 0 ? (
            <EmptyState title="No payments yet" description="Sent and received USDC payments appear here, each with a digital receipt." />
          ) : (
            <ul className="glass divide-y" style={{ borderColor: 'var(--border)' }}>
              {recent.map((p) => (
                <li key={p.id} style={{ borderColor: 'var(--border)' }}>
                  <button type="button" onClick={() => app.openReceipt(paymentToReceipt(p))} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--w-05)]">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{p.label ?? (p.direction === 'received' ? 'Received' : 'Sent')}</span>
                      <span className="block text-xs" style={muted}>{timeAgo(p.timestamp)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums">{hide ? MASK : `${p.direction === 'received' ? '+' : '-'}${formatUsdc(p.amountRaw)}`}</span>
                      <StatusPill status={p.status} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
