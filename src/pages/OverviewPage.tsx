import { ArrowLeftRight, ArrowRight, ArrowUpRight, Fingerprint, Handshake, Landmark, Layers, ListChecks, Network, QrCode, Repeat, ShieldCheck, Sparkles, Wallet as WalletIcon, type LucideIcon } from 'lucide-react'
import { ComingSoon } from '@/components/ComingSoon'
import { StatusPill } from '@/components/ActivityFeed'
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

interface Tool {
  icon: LucideIcon
  title: string
  text: string
  to: string
}

const MONEY: Tool[] = [
  { icon: ArrowUpRight, title: 'Send', text: 'Pay anyone in USDC', to: '/send' },
  { icon: QrCode, title: 'Receive', text: 'QR and payment requests', to: '/receive' },
  { icon: Repeat, title: 'Swap', text: 'Circle Swap and Uniswap', to: '/swap' },
  { icon: Network, title: 'Bridge', text: 'CCTP V2 and LI.FI', to: '/bridge' },
  { icon: Landmark, title: 'Lending', text: 'Earn in Morpho vaults', to: '/lending' },
]

const TRUST: Tool[] = [
  { icon: Handshake, title: 'New deal', text: 'Lock USDC in escrow', to: '/escrow' },
  { icon: ListChecks, title: 'My Deals', text: 'Track every milestone', to: '/deals' },
  { icon: ShieldCheck, title: 'Trust Score', text: 'Your onchain reputation', to: '/trust-score' },
  { icon: Fingerprint, title: 'Trust Passport', text: 'Your public profile', to: '/passport' },
]

function ToolGrid({ title, tools }: { title: string; tools: Tool[] }) {
  return (
    <section aria-label={title}>
      <h2 className="eyebrow">{title}</h2>
      <div className={`mt-3 grid grid-cols-2 gap-3 ${tools.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {tools.map((t) => (
          <button key={t.to} type="button" onClick={() => navigate(t.to)} className="glass glass-hover group flex min-h-[104px] flex-col items-start justify-between p-4 text-left transition-transform duration-200 hover:-translate-y-0.5">
            <span className="flex size-9 items-center justify-center rounded-xl" style={{ background: 'var(--w-05)', color: 'var(--accent-hover)' }}>
              <t.icon className="size-[18px]" aria-hidden="true" />
            </span>
            <span>
              <span className="display block text-sm font-semibold">{t.title}</span>
              <span className="mt-0.5 block text-xs" style={muted}>{t.text}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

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
  const recent = app.history.payments.slice(0, 4)
  const available = app.balance?.raw ?? 0n

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <header>
        <p className="eyebrow">{NETWORK_NAME}</p>
        <h1 className="display mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">Overview</h1>
      </header>

      {!app.isConnected ? (
        <div className="glass flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="display text-xl font-semibold">Connect your wallet</h2>
            <p className="mt-1 max-w-xl text-sm" style={muted}>Your balance, deals and Trust Score are read from your wallet's address. Trustora never holds your keys or funds.</p>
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
        <section aria-label="Balance summary" className="glass p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="eyebrow">Total USDC</p>
              <p className="display mt-2 text-5xl font-semibold tabular-nums tracking-tight sm:text-6xl">
                {app.balanceLoading ? <Skeleton className="h-12 w-56" /> : hide ? MASK : formatUsdc(available + (escrowReady ? lockedAsBuyer : 0n))}
              </p>
              <p className="mt-1.5 text-sm" style={muted}>Available plus locked in escrow</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => navigate('/send')} className="cta px-6 text-sm">Send</button>
              <button type="button" onClick={() => navigate('/receive')} className="ghost-btn min-h-11 border px-5 text-sm font-semibold">Receive</button>
              <button type="button" onClick={() => navigate('/wallet')} className="ghost-btn min-h-11 border px-5 text-sm font-semibold">Wallet</button>
            </div>
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4" style={{ borderColor: 'var(--border)', background: 'var(--border)' }}>
            {[
              { k: 'Available', v: app.balanceLoading ? '...' : money(available), c: 'var(--ink)' },
              { k: 'Locked in escrow', v: escrowReady ? money(lockedAsBuyer) : 'Not set up', c: 'var(--accent-hover)' },
              { k: 'Awaiting payment', v: escrowReady ? money(incomingAsSeller) : 'Not set up', c: 'var(--teal)' },
              { k: 'Trust Score', v: reputation && reputation.hasHistory ? `${reputation.score} · ${reputation.tier}` : '--', c: 'var(--gold)' },
            ].map((s) => (
              <div key={s.k} className="p-4" style={{ background: 'var(--card)' }}>
                <dt className="text-xs" style={muted}>{s.k}</dt>
                <dd className="display mt-1 text-base font-semibold tabular-nums" style={{ color: s.c }}>{s.v}</dd>
              </div>
            ))}
          </dl>
          {escrowReady && active > 0 && (
            <p className="mt-4 text-xs" style={muted}>{active} active deal{active === 1 ? '' : 's'}</p>
          )}
        </section>
      )}

      <div className="grid gap-8">
        <ToolGrid title="Money" tools={MONEY} />
        <ToolGrid title="Trust" tools={TRUST} />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-label="Deals that need you">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-lg font-semibold">Needs your action</h2>
            <button type="button" onClick={() => navigate('/deals')} className="text-sm font-medium" style={{ color: 'var(--teal)' }}>All deals</button>
          </div>
          {!escrowReady ? (
            <EmptyState icon={Handshake} title="Escrow is not set up yet" description="Deals appear here once the escrow contract is deployed and configured." action={<button type="button" onClick={() => navigate('/escrow')} className="ghost-btn min-h-10 border px-4 text-sm font-semibold">See setup</button>} />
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
                    <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent-hover)' }}>{step.primary?.label}<ArrowRight className="size-3.5" aria-hidden="true" /></p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Recent activity">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-lg font-semibold">Recent activity</h2>
            <button type="button" onClick={() => navigate('/activity')} className="text-sm font-medium" style={{ color: 'var(--teal)' }}>View all</button>
          </div>
          {!app.isConnected ? (
            <EmptyState icon={WalletIcon} title="Connect to see your activity" />
          ) : app.history.isLoading && recent.length === 0 ? (
            <div className="glass space-y-3 p-5"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-full" /></div>
          ) : recent.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} title="No payments yet" description="Your sent and received USDC payments appear here, each with a digital receipt." />
          ) : (
            <ul className="glass divide-y" style={{ borderColor: 'var(--border)' }}>
              {recent.map((p) => (
                <li key={p.id} style={{ borderColor: 'var(--border)' }}>
                  <button type="button" onClick={() => app.openReceipt(paymentToReceipt(p))} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--w-04)]">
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
        <h2 className="eyebrow">Coming soon</h2>
        <p className="mt-1 text-sm" style={muted}>These are not available yet. They are shown so you can see what is planned.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ComingSoon icon={Handshake} title="Smart Escrow V2" description="Advanced milestone automation, improved dispute resolution and enhanced payment protection." />
          <ComingSoon icon={Layers} title="Circle Gateway Integration" description="A unified USDC balance and cross-chain payment experiences, in one place." />
        </div>
      </section>
    </div>
  )
}
