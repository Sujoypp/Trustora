import { ArrowLeftRight, ArrowRight, BadgeCheck, FileCode2, History, Layers, Lock, Network, Repeat, Wallet, type LucideIcon } from 'lucide-react'
import { BrandMark, Logo } from '@/components/Logo'
import { WalletMenu } from '@/components/WalletMenu'
import { CHAIN, CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Feature {
  icon: LucideIcon
  title: string
  text: string
}

const FEATURES: Feature[] = [
  { icon: Layers, title: 'Circle Gateway', text: 'Hold one USDC balance across chains. Deposit once, then settle it onto Arc Mainnet in a single step, with fees shown first.' },
  { icon: ArrowLeftRight, title: 'Send & Receive', text: 'Send USDC with quick amounts, saved contacts and a full cost preview, then receive with a QR code or a payment request link.' },
  { icon: Repeat, title: 'Circle Swap', text: 'Swap USDC, EURC and cirBTC on Arc Mainnet with a live rate, slippage control and a clear fee preview.' },
  { icon: Network, title: 'CCTP Bridge', text: 'Move native USDC between Arc Mainnet and other chains with Circle CCTP: Initiate, Attestation, Complete.' },
  { icon: FileCode2, title: 'Contract & History', text: 'Inspect the payment contract and open any payment in your history as a digital receipt with its transaction hash.' },
]

const STEPS = [
  { n: '01', title: 'Connect your wallet', text: 'Use the wallet you already have. TRUSTORA never holds your keys or your funds.' },
  { n: '02', title: 'Choose a module', text: 'Send, receive, swap or bridge USDC on Arc Mainnet, with fees paid in USDC.' },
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
export function LandingPage({ onEnter }: { onEnter: () => void }) {
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="min-h-dvh">
      <div className="relative z-10">
        <header className="blur-surface sticky top-0 z-50 border-b" style={{ background: '#05070c', borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <Logo interactive={false} />
            <nav aria-label="Sections" className="hidden items-center gap-1 text-sm md:flex">
              {[['features', 'Features'], ['how', 'How it works'], ['security', 'Security']].map(([id, label]) => (
                <button key={id} type="button" onClick={() => scrollTo(id)} className="rounded-lg px-3 py-2 font-medium transition-colors duration-150 hover:text-white" style={{ color: 'var(--muted)' }}>
                  {label}
                </button>
              ))}
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={onEnter} className="ghost-btn hidden min-h-10 border px-4 text-sm font-semibold sm:block">
                Launch App
              </button>
              <WalletMenu />
            </div>
          </div>
        </header>

        <main>
          <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:grid-cols-2 lg:gap-6">
            <div className="rise space-y-6">
              <span className="chip chip-info">
                <span className="live-dot size-1.5 rounded-full" style={{ background: 'var(--emerald)' }} />
                Live on {NETWORK_NAME} · Chain {CHAIN_ID}
              </span>
              <h1 className="display text-4xl font-bold leading-[1.05] sm:text-6xl">
                Non-custodial USDC payments,{' '}
                <span style={{ backgroundImage: 'linear-gradient(90deg, #2775ca, #22d3ee)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>built on Arc.</span>
              </h1>
              <p className="max-w-xl text-base sm:text-lg" style={{ color: 'var(--muted)' }}>
                Send, receive, swap and bridge native USDC from your own wallet. Fees are paid in USDC, every transaction links to the Arc Explorer, and TRUSTORA never holds your funds.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={onEnter} className="cta flex min-h-12 items-center justify-center gap-2 px-7 text-base">
                  Launch App
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => scrollTo('features')} className="ghost-btn min-h-12 border px-7 text-base font-semibold">
                  Explore features
                </button>
              </div>
              <ul className="flex flex-wrap gap-2 pt-1">
                {['Circle USDC', 'CCTP bridge', 'Non-custodial', 'Explorer-linked receipts'].map((t) => (
                  <li key={t} className="chip chip-mute">{t}</li>
                ))}
              </ul>
            </div>
            <div className="rise" style={{ '--i': 2 } as React.CSSProperties}>
              <HeroEmblem />
            </div>
          </section>

          <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6">
            <p className="eyebrow">What you can do</p>
            <h2 className="display mt-2 max-w-2xl text-3xl font-bold sm:text-4xl">Five tools for moving USDC</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text }, i) => (
                <article key={title} className="glass rise p-6 transition-transform duration-200 ease-out hover:-translate-y-1" style={{ '--i': i } as React.CSSProperties}>
                  <span className="flex size-11 items-center justify-center rounded-xl" style={{ background: 'rgba(34,211,238,0.14)', color: '#2775ca' }}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="display mt-4 text-lg font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm" style={{ color: 'var(--muted)' }}>{text}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6">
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

          <section id="security" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6">
            <div className="glass gradient-border grid gap-8 p-6 sm:p-10 lg:grid-cols-2">
              <div>
                <p className="eyebrow">Security</p>
                <h2 className="display mt-2 text-3xl font-bold">You stay in control of your funds</h2>
                <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
                  TRUSTORA is an interface to smart contracts you can inspect. It never takes custody, and nothing moves without your signature. Contracts that hold funds should be independently audited before you rely on them.
                </p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {[
                  { icon: Wallet, t: 'Non-custodial', d: 'Keys stay in your wallet.' },
                  { icon: Lock, t: 'Real USDC', d: `Circle USDC on ${NETWORK_NAME} only.` },
                  { icon: BadgeCheck, t: 'Verifiable', d: 'Every action links to the explorer.' },
                  { icon: Network, t: 'Cross-chain ready', d: 'Circle CCTP for native USDC transfers.' },
                ].map(({ icon: Icon, t, d }) => (
                  <li key={t} className="glass-inner flex gap-3 p-4">
                    <Icon className="mt-0.5 size-5 shrink-0" style={{ color: '#22d3ee' }} aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-semibold">{t}</span>
                      <span className="block text-xs" style={{ color: 'var(--muted)' }}>{d}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-4 pb-20 pt-6 text-center sm:px-6">
            <h2 className="display text-3xl font-bold sm:text-4xl">Ready to send your first USDC payment?</h2>
            <button type="button" onClick={onEnter} className="cta mx-auto mt-6 flex min-h-12 items-center gap-2 px-8 text-base">
              Launch App
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </section>
        </main>

        <footer className="border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs sm:flex-row sm:px-6" style={{ color: 'var(--subtle)' }}>
            <span>TRUSTORA · Unified Trust · {NETWORK_NAME}. Payments are real and irreversible.</span>
            <span className="flex items-center gap-4">
              <a href={CHAIN.explorerBase} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Block explorer</a>
              {ROUTER_ADDRESS && (
                <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Payment contract</a>
              )}
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
