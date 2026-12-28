import { Activity, ArrowLeftRight, ArrowRight, Fingerprint, Handshake, Landmark, Layers, Network, QrCode, Repeat, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react'
import { AddressBadge } from '@/components/AddressBadge'
import { ComingSoon } from '@/components/ComingSoon'
import { FeatureTile } from '@/components/FeatureTile'
import { Logo } from '@/components/Logo'
import { NetworkPill } from '@/components/NetworkPill'
import { StatusChip } from '@/components/StatusChip'
import { ThemeToggle } from '@/components/ThemeToggle'
import { WalletMenu } from '@/components/WalletMenu'
import { useFeatureState } from '@/hooks/useFeatureState'
import { FEATURES, type FeatureId } from '@/lib/featureStatus'
import { CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Tile {
  feature: FeatureId
  icon: LucideIcon
  title: string
  text: string
  to: string
}

const SECTIONS: { id: string; eyebrow: string; title: string; text: string; tiles: Tile[] }[] = [
  {
    id: 'wallet',
    eyebrow: 'Wallet',
    title: 'A premium USDC wallet',
    text: 'Your balance, your payments and your history, read straight from Arc Mainnet.',
    tiles: [
      { feature: 'wallet', icon: Wallet, title: 'Premium Wallet', text: 'Available and locked USDC, with a breakdown across chains.', to: '/wallet' },
      { feature: 'send', icon: QrCode, title: 'Send & Receive', text: 'A full cost preview, QR payments and shareable payment requests.', to: '/send' },
      { feature: 'history', icon: Activity, title: 'Transaction History', text: 'Everything you sent and received, with receipts you can export.', to: '/activity' },
    ],
  },
  {
    id: 'trade',
    eyebrow: 'Trade',
    title: 'Swap and bridge with the best route',
    text: 'Pick a provider for each job. Each one shows its own honest status.',
    tiles: [
      { feature: 'circleSwap', icon: Repeat, title: 'Circle Swap', text: 'Swap USDC, EURC and cirBTC with a live rate and fee preview.', to: '/swap' },
      { feature: 'uniswap', icon: Layers, title: 'Uniswap', text: 'Compares every live v3 and v4 pool, with price-impact and slippage limits.', to: '/swap' },
      { feature: 'cctp', icon: Network, title: 'CCTP V2 Bridge', text: 'Move native USDC with Circle CCTP and a clear three-step status.', to: '/bridge' },
      { feature: 'lifi', icon: ArrowLeftRight, title: 'LI.FI Bridge', text: 'Finds the fastest USDC route, including Across routes, and tracks it to the end.', to: '/bridge' },
    ],
  },
  {
    id: 'earn',
    eyebrow: 'Earn',
    title: 'Put idle USDC to work',
    text: 'Supply USDC or EURC to Morpho vaults on Arc through Circle Earn.',
    tiles: [{ feature: 'lending', icon: Landmark, title: 'Lending', text: 'Live vault yields, liquidity and risk notes, with deposits and withdrawals.', to: '/lending' }],
  },
  {
    id: 'trust',
    eyebrow: 'Trust',
    title: 'Deals you can rely on',
    text: 'Lock funds in milestones and build a reputation anyone can verify.',
    tiles: [
      { feature: 'escrow', icon: Handshake, title: 'Smart Escrow V1', text: 'Lock USDC in milestones. Only the buyer releases, and refunds can be requested.', to: '/escrow' },
      { feature: 'trust', icon: ShieldCheck, title: 'Trust Score', text: 'A transparent score built only from real onchain records.', to: '/trust-score' },
      { feature: 'trust', icon: Fingerprint, title: 'Trust Passport', text: 'A public, shareable profile with verifiable deal history.', to: '/passport' },
    ],
  },
]

const STEPS = [
  { title: 'Connect', text: 'Use the wallet you already have. Your keys never leave it.' },
  { title: 'Move', text: 'Send, swap or bridge USDC with a full preview before you sign.' },
  { title: 'Lock', text: 'Create an escrow deal and lock the USDC milestone by milestone.' },
  { title: 'Build trust', text: 'Completed deals raise your Trust Score and fill your Passport.' },
]

const STATUS_ROWS: FeatureId[] = ['wallet', 'send', 'history', 'circleSwap', 'uniswap', 'cctp', 'lifi', 'across', 'lending', 'escrow', 'trust', 'escrowV2', 'gateway']

function StatusRow({ id }: { id: FeatureId }) {
  const state = useFeatureState(id)
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
      <span className="text-sm font-semibold">{FEATURES[id].label}</span>
      <StatusChip feature={id} state={state} showBeta />
      <span className="basis-full text-xs sm:basis-auto sm:flex-1 sm:text-right" style={{ color: 'var(--muted)' }}>{FEATURES[id].note}</span>
    </li>
  )
}

/** Public landing page shown to visitors who have not connected a wallet. */
export function LandingPage({ onEnter }: { onEnter: (to?: string) => void }) {
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="min-h-dvh">
      <div className="relative z-10">
        <header className="sticky top-0 z-50 border-b" style={{ background: 'color-mix(in srgb, var(--bg) 86%, transparent)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
            <Logo interactive={false} />
            <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
              {[['wallet', 'Wallet'], ['trade', 'Trade'], ['earn', 'Earn'], ['trust', 'Trust'], ['status', 'Status']].map(([id, label]) => (
                <button key={id} type="button" onClick={() => scrollTo(id)} className="rounded-full px-3 py-2 text-sm font-medium transition-colors hover:bg-[var(--w-05)]" style={{ color: 'var(--muted)' }}>{label}</button>
              ))}
            </nav>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle />
              <span className="hidden sm:block"><NetworkPill /></span>
              <button type="button" onClick={() => onEnter()} className="cta hidden min-h-10 items-center px-4 text-sm font-semibold md:inline-flex">Launch App</button>
              <WalletMenu />
            </div>
          </div>
        </header>

        <main>
          <section className="mx-auto max-w-4xl px-4 pb-20 pt-16 text-center sm:px-6 sm:pt-24 md:pb-28">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              <span className="size-2 rounded-full" style={{ background: 'var(--accent)' }} aria-hidden="true" />
              Live on {NETWORK_NAME} · Chain {CHAIN_ID} · Native USDC
            </p>
            <h1 className="display mt-7 text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-7xl" style={{ letterSpacing: '-0.035em' }}>
              Trust beyond <span style={{ color: 'var(--teal)' }}>transactions</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed" style={{ color: 'var(--muted)' }}>
              One place to hold, send, swap, bridge, lend and escrow USDC, with a public reputation built from real onchain records.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button type="button" onClick={() => onEnter()} className="cta inline-flex min-h-12 items-center gap-2 px-7 text-base font-semibold">
                Launch App <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => scrollTo('wallet')} className="ghost-btn inline-flex min-h-12 items-center border px-7 text-base font-semibold">Explore features</button>
            </div>
            <p className="mt-6 text-xs" style={{ color: 'var(--subtle)' }}>Your wallet signs every action. Trustora never holds your funds or keys.</p>
          </section>

          {SECTIONS.map((section) => (
            <section key={section.id} id={section.id} className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6 md:py-16">
              <p className="eyebrow">{section.eyebrow}</p>
              <h2 className="display mt-2 text-3xl font-semibold sm:text-4xl" style={{ letterSpacing: '-0.025em' }}>{section.title}</h2>
              <p className="mt-3 max-w-2xl text-base" style={{ color: 'var(--muted)' }}>{section.text}</p>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {section.tiles.map((t) => (
                  <FeatureTile key={t.title} {...t} onOpen={onEnter} />
                ))}
              </div>
            </section>
          ))}

          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16" aria-label="How it works">
            <p className="eyebrow">How it works</p>
            <h2 className="display mt-2 text-3xl font-semibold sm:text-4xl" style={{ letterSpacing: '-0.025em' }}>Simple from the first click</h2>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="glass p-5">
                  <span className="display flex size-9 items-center justify-center rounded-full text-sm font-semibold" style={{ background: 'var(--w-06)', color: 'var(--teal)' }}>{i + 1}</span>
                  <h3 className="display mt-4 text-base font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="status" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6 md:py-16">
            <p className="eyebrow">Status</p>
            <h2 className="display mt-2 text-3xl font-semibold sm:text-4xl" style={{ letterSpacing: '-0.025em' }}>What is live, and what is not</h2>
            <p className="mt-3 max-w-2xl text-base" style={{ color: 'var(--muted)' }}>Live means built and tested end to end. Beta means built and checked against live services, but a first real transaction has not been confirmed yet. Setup needed and Coming Soon are not available to use.</p>
            <ul className="glass mt-8 divide-y px-5" style={{ borderColor: 'var(--border)' }}>
              {STATUS_ROWS.map((id) => <StatusRow key={id} id={id} />)}
            </ul>
          </section>

          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16" aria-label="Coming soon">
            <p className="eyebrow">Coming Soon</p>
            <h2 className="display mt-2 text-3xl font-semibold sm:text-4xl" style={{ letterSpacing: '-0.025em' }}>On the way</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <ComingSoon icon={Handshake} title="Smart Escrow V2" description="Advanced milestone automation, improved dispute resolution and enhanced payment protection." />
              <ComingSoon icon={Network} title="Circle Gateway" description="A unified USDC balance and cross-chain payment experiences." />
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6">
            <div className="glass flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="display text-base font-semibold">Payment contract</p>
                <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Open source and stateless: it holds no funds and takes no fees.</p>
                {ROUTER_ADDRESS && <div className="mt-3"><AddressBadge address={ROUTER_ADDRESS} /></div>}
              </div>
              {ROUTER_ADDRESS && (
                <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="ghost-btn inline-flex min-h-11 items-center border px-5 text-sm font-semibold">View on explorer</a>
              )}
            </div>
          </section>
        </main>

        <footer className="border-t px-4 py-8 text-center text-xs sm:px-6" style={{ borderColor: 'var(--border)', color: 'var(--subtle)' }}>
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 sm:flex-row">
            <Logo size="xs" interactive={false} />
            <p>Built on {NETWORK_NAME}. Not financial advice. Only use funds you can afford to lose.</p>
          </div>
        </footer>
      </div>
    </div>
  )
}
