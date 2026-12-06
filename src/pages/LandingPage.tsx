import { ArrowLeftRight, ArrowRight, ExternalLink, FileCode2, History, Layers, Network, Repeat, ShieldCheck, Zap, type LucideIcon } from 'lucide-react'
import { AddressBadge } from '@/components/AddressBadge'
import { BrandMark, Logo } from '@/components/Logo'
import { NetworkPill } from '@/components/NetworkPill'
import { WalletMenu } from '@/components/WalletMenu'
import { useContractStatus } from '@/lib/contractStatus'
import { CHAIN, CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Feature {
  icon: LucideIcon
  title: string
  text: string
  to: string
}

const FEATURES: Feature[] = [
  { icon: Layers, title: 'Circle Gateway', to: '/gateway', text: 'One USDC balance across chains. Deposit once, then settle it onto Arc Mainnet in a single step, with fees shown first.' },
  { icon: ArrowLeftRight, title: 'Send & Receive', to: '/send', text: 'Send USDC with quick amounts, saved contacts and a full cost preview. Receive with a QR code or a payment request.' },
  { icon: Repeat, title: 'Circle Swap', to: '/swap', text: 'Swap USDC, EURC and cirBTC on Arc Mainnet with a live rate, slippage control and a clear fee preview.' },
  { icon: Network, title: 'CCTP Bridge', to: '/bridge', text: 'Move native USDC between Arc Mainnet and other chains: Initiate, Attestation, Complete.' },
  { icon: FileCode2, title: 'Contract & History', to: '/contract', text: 'Inspect the payment contract and open any payment as a digital receipt with its transaction hash.' },
]

const STEPS = [
  { n: '01', title: 'Connect your wallet', text: 'Use the wallet you already have. TRUSTORA never holds your keys or your funds.' },
  { n: '02', title: 'Choose a module', text: 'Use Gateway, send, swap or bridge USDC on Arc Mainnet, with fees shown in USDC first.' },
  { n: '03', title: 'Confirm and keep the receipt', text: 'You sign every action. Each result comes with a receipt and an explorer link anyone can check.' },
]

const ORBIT: { icon: LucideIcon; angle: number }[] = [
  { icon: ArrowLeftRight, angle: 0 },
  { icon: Repeat, angle: 72 },
  { icon: Network, angle: 144 },
  { icon: FileCode2, angle: 216 },
  { icon: History, angle: 288 },
]

function HeroEmblem() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[360px] sm:max-w-[440px]" aria-hidden="true">
      <div className="absolute inset-[8%] rounded-full" style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.12), rgba(34,211,238,0.04) 55%, transparent 72%)' }} />
      <div className="absolute inset-[6%] rounded-full border" style={{ borderColor: 'rgba(255,255,255,0.18)' }} />
      <div className="absolute inset-[22%] rounded-full border border-dashed" style={{ borderColor: 'rgba(34,211,238,0.22)' }} />
      <div>
        {ORBIT.map(({ icon: Icon, angle }) => (
          <div key={angle} className="absolute left-1/2 top-1/2 size-0" style={{ transform: `rotate(${angle}deg) translateY(-min(38vw, 176px)) rotate(${-angle}deg)` }}>
            <span className="glass flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl sm:size-12" style={{ color: '#94a3b8' }}>
              <Icon className="size-5" />
            </span>
          </div>
        ))}
      </div>
      <div className="absolute inset-[30%] flex items-center justify-center">
        <BrandMark className="size-full" />
      </div>
    </div>
  )
}

/** Public landing page shown to visitors who have not connected a wallet. */
export function LandingPage({ onEnter }: { onEnter: (to?: string) => void }) {
  const contract = useContractStatus()
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const contractLabel = contract === 'verified' ? 'Verified Contract' : 'Payment Contract'

  return (
    <div className="min-h-dvh">
      <div className="relative z-10">
        <header className="blur-surface sticky top-0 z-50 border-b" style={{ background: '#05070c', borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
            <Logo interactive={false} />
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              <NetworkPill />
              <button type="button" onClick={() => onEnter()} className="ghost-btn hidden min-h-10 border px-4 text-sm font-semibold md:block">
                Launch App
              </button>
              <WalletMenu />
            </div>
          </div>
        </header>

        <main>
          <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-10 pt-12 sm:px-6 sm:pt-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-6">
            <div className="rise space-y-6">
              <span className="chip chip-info">
                <span className="live-dot size-1.5 rounded-full" style={{ background: 'var(--emerald)' }} />
                Live on {NETWORK_NAME} · Chain {CHAIN_ID}
              </span>
              <h1 className="display text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
                Unified USDC Payments &amp; Instant Cross-Chain Liquidity on{' '}
                <span style={{ backgroundImage: 'linear-gradient(90deg, #2775ca, #22d3ee)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Arc</span>
              </h1>
              <p className="max-w-xl text-base sm:text-lg" style={{ color: 'var(--muted)' }}>
                Send, receive, swap and bridge native USDC from your own wallet, built on Circle infrastructure. TRUSTORA is non-custodial: you sign every action, and it never holds your funds.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => onEnter()} className="cta flex min-h-12 items-center justify-center gap-2 px-7 text-base">
                  Open Payment Workspace
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onEnter('/contract')} className="ghost-btn flex min-h-12 items-center justify-center gap-2 border px-7 text-base font-semibold">
                  Inspect Smart Contract
                </button>
              </div>
            </div>
            <div className="rise" style={{ '--i': 2 } as React.CSSProperties}>
              <HeroEmblem />
            </div>
          </section>

          <section aria-label="Protocol metrics" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="glass rise p-5">
                <p className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5" style={{ color: 'var(--emerald)' }} aria-hidden="true" />100% Non-Custodial</p>
                <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Your wallet signs every action. TRUSTORA never holds your funds.</p>
              </div>
              <div className="glass rise p-5" style={{ '--i': 1 } as React.CSSProperties}>
                <p className="flex items-center gap-2 text-lg font-semibold"><Zap className="size-5" style={{ color: 'var(--cyan)' }} aria-hidden="true" />Sub-Second Arc Settlement</p>
                <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Arc is built for sub-second finality, with USDC as the gas token.</p>
              </div>
              <div className="glass rise p-5" style={{ '--i': 2 } as React.CSSProperties}>
                <p className="eyebrow">{contractLabel}</p>
                {ROUTER_ADDRESS ? (
                  <div className="mt-2 space-y-2">
                    <AddressBadge address={ROUTER_ADDRESS} short />
                    <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2" style={{ color: 'var(--cyan)' }}>
                      View on Arc Explorer <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </div>
                ) : (
                  <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>No payment contract is configured for this deployment.</p>
                )}
              </div>
            </div>
          </section>

          <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6">
            <p className="eyebrow">Core modules</p>
            <h2 className="display mt-2 max-w-2xl text-3xl font-bold sm:text-4xl">Five tools for moving USDC</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text, to }, i) => (
                <button key={title} type="button" onClick={() => onEnter(to)} className="glass rise group flex flex-col items-start p-6 text-left transition-transform duration-200 ease-out hover:-translate-y-1" style={{ '--i': i } as React.CSSProperties}>
                  <span className="flex size-11 items-center justify-center rounded-xl" style={{ background: 'rgba(34,211,238,0.14)', color: '#22d3ee' }}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="display mt-4 text-lg font-semibold">{title}</span>
                  <span className="mt-1.5 text-sm" style={{ color: 'var(--muted)' }}>{text}</span>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium" style={{ color: 'var(--cyan)' }}>
                    Open
                    <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6">
            <p className="eyebrow">How it works</p>
            <h2 className="display mt-2 text-3xl font-bold sm:text-4xl">Three steps from wallet to receipt</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n} className="glass p-6">
                  <span className="display text-3xl font-bold" style={{ color: 'rgba(34,211,238,0.55)' }}>{s.n}</span>
                  <h3 className="display mt-3 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm" style={{ color: 'var(--muted)' }}>{s.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </main>

        <footer className="mt-8 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs sm:flex-row sm:px-6" style={{ color: 'var(--subtle)' }}>
            <span>TRUSTORA · Unified Trust · {NETWORK_NAME}. Payments are real and irreversible.</span>
            <span className="flex items-center gap-4">
              <button type="button" onClick={() => scrollTo('features')} className="underline-offset-2 hover:underline">Modules</button>
              <a href={CHAIN.explorerBase} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Block explorer</a>
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
