import { ArrowLeftRight, ArrowRight, Fingerprint, Handshake, Layers, ListChecks, Network, Repeat, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react'
import { AddressBadge } from '@/components/AddressBadge'
import { ComingSoon } from '@/components/ComingSoon'
import { Logo } from '@/components/Logo'
import { NetworkPill } from '@/components/NetworkPill'
import { ThemeToggle } from '@/components/ThemeToggle'
import { WalletMenu } from '@/components/WalletMenu'
import { useEscrowDeployment } from '@/hooks/useEscrow'
import { CHAIN, CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Item {
  icon: LucideIcon
  title: string
  text: string
  to: string
  needsEscrow?: boolean
}

const MONEY: Item[] = [
  { icon: Wallet, title: 'Premium Wallet', text: 'Your USDC balance, what is locked in escrow, and every action in one place.', to: '/wallet' },
  { icon: ArrowLeftRight, title: 'Send & Receive', text: 'A full cost preview, QR payments and shareable payment requests.', to: '/send' },
  { icon: Repeat, title: 'Circle Swap', text: 'Swap USDC, EURC and cirBTC with a live rate and fee preview.', to: '/swap' },
  { icon: Network, title: 'CCTP V2 Bridge', text: 'Move native USDC between supported chains with a clear three-step status.', to: '/bridge' },
]

const TRUST: Item[] = [
  { icon: Handshake, title: 'Smart Escrow V1', text: 'Lock USDC in milestones. The buyer releases, and refunds can be requested.', to: '/escrow', needsEscrow: true },
  { icon: ListChecks, title: 'My Deals', text: 'Every deal with its timeline and one clear next step.', to: '/deals', needsEscrow: true },
  { icon: ShieldCheck, title: 'Trust Score', text: 'A transparent score built only from real onchain records.', to: '/trust-score' },
  { icon: Fingerprint, title: 'Trust Passport', text: 'A public, shareable profile with verifiable deal history.', to: '/passport' },
]

const STEPS = [
  { title: 'Connect', text: 'Use the wallet you already have. Your keys never leave it.' },
  { title: 'Lock', text: 'Create a deal and lock the USDC in escrow, milestone by milestone.' },
  { title: 'Deliver', text: 'The seller accepts, does the work and links each delivery.' },
  { title: 'Release', text: 'Only the buyer releases payment. Completed deals build your Trust Score.' },
]

function Pillar({ item, live, onEnter }: { item: Item; live: boolean; onEnter: (to?: string) => void }) {
  const Icon = item.icon
  return (
    <button type="button" onClick={() => onEnter(item.to)} className="glass glass-hover group flex h-full w-full flex-col p-5 text-left transition-transform duration-200 hover:-translate-y-0.5">
      <span className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-xl" style={{ background: 'var(--w-05)', color: 'var(--accent-hover)' }}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {item.needsEscrow && (
          <span className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: 'var(--border)', color: live ? 'var(--teal)' : 'var(--muted)' }}>
            {live ? 'Live' : 'Setup pending'}
          </span>
        )}
      </span>
      <span className="display mt-4 block text-base font-semibold">{item.title}</span>
      <span className="mt-1.5 block flex-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{item.text}</span>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--teal)' }}>
        Open <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </button>
  )
}

/** Public landing page shown to visitors who have not connected a wallet. */
export function LandingPage({ onEnter }: { onEnter: (to?: string) => void }) {
  const escrow = useEscrowDeployment()
  const live = escrow.state === 'ready'
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="min-h-dvh">
      <div className="relative z-10">
        <header className="sticky top-0 z-50 border-b" style={{ background: 'color-mix(in srgb, var(--bg) 86%, transparent)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
            <Logo interactive={false} />
            <nav aria-label="Sections" className="hidden items-center gap-6 text-sm font-medium lg:flex" style={{ color: 'var(--muted)' }}>
              <button type="button" onClick={() => scrollTo('features')} className="transition-colors hover:text-[var(--ink)]">Features</button>
              <button type="button" onClick={() => scrollTo('how')} className="transition-colors hover:text-[var(--ink)]">How it works</button>
              <button type="button" onClick={() => scrollTo('soon')} className="transition-colors hover:text-[var(--ink)]">Coming soon</button>
            </nav>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <ThemeToggle />
              <span className="hidden sm:block"><NetworkPill /></span>
              <button type="button" onClick={() => onEnter()} className="ghost-btn hidden min-h-10 border px-4 text-sm font-semibold md:block">Launch App</button>
              <WalletMenu />
            </div>
          </div>
        </header>

        <main>
          <section className="relative overflow-hidden">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[420px] max-w-4xl opacity-90" style={{ background: 'radial-gradient(60% 70% at 50% 0%, var(--glow-a), transparent 70%)' }} />
            <div className="relative mx-auto max-w-3xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pb-24 sm:pt-24">
              <span className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold" style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--ink-2)' }}>
                <span className="size-2 rounded-full" style={{ background: 'var(--teal)' }} aria-hidden="true" />
                Live on {NETWORK_NAME} · Chain {CHAIN_ID}
              </span>
              <h1 className="display mt-7 text-balance text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">Trust Beyond Transactions</h1>
              <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed sm:text-lg" style={{ color: 'var(--muted)' }}>
                A non-custodial USDC wallet with milestone escrow and a reputation you can prove. Built on Arc with Circle.
              </p>
              <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <button type="button" onClick={() => onEnter()} className="cta px-8 text-base">Launch App</button>
                <button type="button" onClick={() => scrollTo('features')} className="ghost-btn min-h-12 border px-8 text-base font-semibold">Explore features</button>
              </div>
              <p className="mt-6 text-xs" style={{ color: 'var(--subtle)' }}>Your wallet signs every action. TRUSTORA never holds your funds or keys.</p>
            </div>
          </section>

          <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="display text-center text-3xl font-semibold tracking-tight sm:text-4xl">Everything in one place</h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-sm sm:text-base" style={{ color: 'var(--muted)' }}>Money tools and trust tools, organized so you always know where to go next.</p>
            <h3 className="eyebrow mt-12">Money</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {MONEY.map((i) => <Pillar key={i.to} item={i} live={live} onEnter={onEnter} />)}
            </div>
            <h3 className="eyebrow mt-10">Trust</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((i) => <Pillar key={i.to} item={i} live={live} onEnter={onEnter} />)}
            </div>
          </section>

          <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="display text-center text-3xl font-semibold tracking-tight sm:text-4xl">How escrow works</h2>
            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="glass p-5">
                  <span className="display flex size-8 items-center justify-center rounded-full text-sm font-semibold" style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}>{i + 1}</span>
                  <p className="display mt-4 text-base font-semibold">{s.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="soon" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="display text-center text-3xl font-semibold tracking-tight sm:text-4xl">Coming soon</h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-sm" style={{ color: 'var(--muted)' }}>Not available yet. Shown so you can see what is planned.</p>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <ComingSoon icon={Handshake} title="Smart Escrow V2" description="Advanced milestone automation, improved dispute resolution and enhanced payment protection." />
              <ComingSoon icon={Layers} title="Circle Gateway Integration" description="A unified USDC balance and cross-chain payment experiences." />
            </div>
          </section>
        </main>

        <footer className="border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-2">
              <Logo interactive={false} size="xs" />
              <p className="text-xs" style={{ color: 'var(--subtle)' }}>{NETWORK_NAME}. Payments are real and cannot be reversed.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: 'var(--muted)' }}>
              {ROUTER_ADDRESS && (
                <>
                  <span>Payment contract</span>
                  <AddressBadge address={ROUTER_ADDRESS} short />
                  <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-4 hover:underline" style={{ color: 'var(--teal)' }}>
                    View on {CHAIN.explorerBase.replace('https://', '')}
                  </a>
                </>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
