import { ArrowRight, ArrowUpRight, Handshake, Layers, QrCode, ShieldCheck, Sparkles, Wallet as WalletIcon } from 'lucide-react'
import { ComingSoon } from '@/components/ComingSoon'
import { StatusPill } from '@/components/ActivityFeed'
import { StatCard } from '@/components/StatCard'
import { EmptyState, Skeleton } from '@/components/states'
import { useEscrowDeployment, useDeals } from '@/hooks/useEscrow'
import { useReputation } from '@/hooks/useReputation'
import { useApp } from '@/lib/appContext'
import { ConnectKitButton } from '@/lib/connectModal'
import { dealState, lockedAmount, nextStep, roleOf } from '@/lib/dealLogic'
import { useNowSeconds } from '@/lib/useNow'
import { formatUsdc, timeAgo } from '@/lib/format'
import { MASK } from '@/lib/prefs'
import { paymentToReceipt } from '@/lib/receipt'
import { navigate } from '@/lib/router'
import { NETWORK_NAME } from '@/lib/trustora'

const muted = { color: 'var(--muted)' } as const

export function OverviewPage() {
  const app = useApp()
  const me = app.address
  const deployment = useEscrowDeployment()
  const escrowReady = deployment.state === 'ready'
  const deals = useDeals(escrowReady ? me : undefined)
  const { reputation } = useReputation(me)
  const now = useNowSeconds()
  const hide = app.prefs.hideBalances
  const list = deals.data ?? []
  const money = (raw: bigint) => (hide ? MASK : `${formatUsdc(raw)} USDC`)

  const lockedAsBuyer = list.filter((d) => roleOf(d, me) === 'buyer').reduce((s, d) => s + lockedAmount(d), 0n)
  const incomingAsSeller = list.filter((d) => roleOf(d, me) === 'seller' && d.accepted).reduce((s, d) => s + lockedAmount(d), 0n)
  const active = list.filter((d) => dealState(d) === 'active' || dealState(d) === 'awaiting-acceptance').length
  const needsAction = list.map((d) => ({ d, step: nextStep(d, me, now) })).filter((x) => x.step.primary)
  const recent = app.history.payments.slice(0, 3)

  return (
    <div className="mx-auto max-w-5xl space-y-12">
      <header>
        <p className="eyebrow">{NETWORK_NAME}</p>
        <h1 className="display mt-2 text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Trust Beyond Transactions</h1>
        <p className="mt-3 max-w-2xl text-pretty text-base" style={muted}>
          Hold and send USDC, lock payments in escrow until work is delivered, and build a public reputation from real onchain records.
        </p>
      </header>

      {!app.isConnected ? (
        <div className="glass flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="display text-xl font-semibold">Connect your wallet</h2>
            <p className="mt-1 text-sm" style={muted}>Your balance, deals and Trust Score are read from your wallet's address. TRUSTORA never holds your keys or funds.</p>
          </div>
          <ConnectKitButton.Custom>
            {({ show }) => (
              <button type="button" onClick={show} className="cta px-6 text-sm">
                Connect Wallet
              </button>
            )}
          </ConnectKitButton.Custom>
        </div>
      ) : (
        <section aria-label="Financial overview" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Available USDC" value={app.balanceLoading ? <Skeleton className="h-8 w-28" /> : money(app.balance?.raw ?? 0n)} note="In your wallet, ready to use" />
          <StatCard
            label="Locked in escrow"
            tone="blue"
            value={escrowReady ? money(lockedAsBuyer) : 'Not set up'}
            note={escrowReady ? 'Funds you locked as a buyer' : 'Escrow contract not configured yet'}
          />
          <StatCard
            label="Awaiting payment"
            tone="teal"
            value={escrowReady ? money(incomingAsSeller) : 'Not set up'}
            note={escrowReady ? 'Locked for you as a seller' : 'Escrow contract not configured yet'}
          />
          <StatCard
            label="Trust Score"
            tone="gold"
            value={reputation && reputation.hasHistory ? `${reputation.score}` : '--'}
            note={reputation && reputation.hasHistory ? `${reputation.tier} · ${active} active deal${active === 1 ? '' : 's'}` : 'Builds with real activity'}
          />
        </section>
      )}

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Send USDC', icon: ArrowUpRight, to: '/send' },
          { label: 'Receive with QR', icon: QrCode, to: '/receive' },
          { label: 'Create an escrow deal', icon: Handshake, to: '/escrow' },
          { label: 'Open your Trust Passport', icon: ShieldCheck, to: '/passport' },
        ].map((a) => (
          <button key={a.to} type="button" onClick={() => navigate(a.to)} className="glass glass-hover flex min-h-14 items-center gap-3 px-4 text-left text-sm font-semibold transition-transform duration-150 hover:-translate-y-0.5">
            <a.icon className="size-5 shrink-0" style={{ color: '#60a5fa' }} aria-hidden="true" />
            <span className="flex-1">{a.label}</span>
            <ArrowRight className="size-4" style={{ color: 'var(--subtle)' }} aria-hidden="true" />
          </button>
        ))}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-label="Deals that need you">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl font-semibold">Needs your action</h2>
            <button type="button" onClick={() => navigate('/deals')} className="text-sm font-medium" style={{ color: '#2dd4bf' }}>
              All deals
            </button>
          </div>
          {!escrowReady ? (
            <EmptyState icon={Handshake} title="Escrow is not set up yet" description="Deals appear here once the escrow contract is deployed and configured." action={<button type="button" onClick={() => navigate('/escrow')} className="ghost-btn border px-4 text-sm font-semibold">See what is needed</button>} />
          ) : deals.isPending ? (
            <div className="glass space-y-3 p-5"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-full" /></div>
          ) : needsAction.length === 0 ? (
            <EmptyState icon={Sparkles} title="Nothing needs you right now" description="When a deal is waiting on your action, it shows up here with one clear next step." />
          ) : (
            <ul className="space-y-3">
              {needsAction.slice(0, 4).map(({ d, step }) => (
                <li key={d.id.toString()}>
                  <button type="button" onClick={() => navigate('/deals')} className="glass glass-hover w-full p-4 text-left">
                    <p className="display font-semibold">{d.title}</p>
                    <p className="mt-1 text-sm" style={muted}>{step.headline}</p>
                    <p className="mt-2 text-xs font-semibold" style={{ color: '#60a5fa' }}>{step.primary?.label}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Recent activity">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl font-semibold">Recent activity</h2>
            <button type="button" onClick={() => navigate('/activity')} className="text-sm font-medium" style={{ color: '#2dd4bf' }}>
              View all
            </button>
          </div>
          {!app.isConnected ? (
            <EmptyState icon={WalletIcon} title="Connect to see your activity" />
          ) : app.history.isLoading && recent.length === 0 ? (
            <div className="glass space-y-3 p-5"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-full" /></div>
          ) : recent.length === 0 ? (
            <EmptyState icon={WalletIcon} title="No payments yet" description="Your sent and received USDC payments appear here, each with a digital receipt." />
          ) : (
            <ul className="glass divide-y" style={{ borderColor: 'var(--border)' }}>
              {recent.map((p) => (
                <li key={p.id} style={{ borderColor: 'var(--border)' }}>
                  <button type="button" onClick={() => app.openReceipt(paymentToReceipt(p))} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/5">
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

      <section aria-label="Coming soon">
        <h2 className="display text-xl font-semibold">Coming soon</h2>
        <p className="mt-1 text-sm" style={muted}>These are not available yet. They are shown so you can see what is planned.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ComingSoon icon={Handshake} title="Smart Escrow V2" description="Advanced milestone automation, improved dispute resolution and enhanced payment protection." />
          <ComingSoon icon={Layers} title="Circle Gateway Integration" description="A unified USDC balance and cross-chain payment experiences, in one place." />
        </div>
      </section>
    </div>
  )
}
