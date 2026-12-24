import { ArrowLeftRight, ArrowRight, ExternalLink, Fingerprint, Handshake, Layers, ListChecks, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react'
import { AddressBadge } from '@/components/AddressBadge'
import { ComingSoon } from '@/components/ComingSoon'
import { Logo } from '@/components/Logo'
import { NetworkPill } from '@/components/NetworkPill'
import { WalletMenu } from '@/components/WalletMenu'
import { useContractStatus } from '@/lib/contractStatus'
import { CHAIN, CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Item {
  icon: LucideIcon
  title: string
  text: string
  to: string
}

interface Group {
  name: string
  blurb: string
  items: Item[]
}

const STEPS = [
  { title: 'Connect', text: 'Use the wallet you already have. Your keys never leave it.' },
  { title: 'Create', text: 'Set the milestones, the amounts and the deadlines. The USDC is locked in escrow.' },
  { title: 'Deliver', text: 'The seller accepts, does the work and adds a link to each delivery.' },
  { title: 'Release', text: 'Only the buyer releases payment. A refund can be requested at any time.' },
  { title: 'Build trust', text: 'Completed deals add to a public Trust Score you can show anyone.' },
]

const GROUPS: Group[] = [
  {
    name: 'USDC wallet',
    blurb: 'Hold, send and receive native USDC.',
    items: [
      { icon: Wallet, title: 'Wallet', text: 'Your balance, what is locked in escrow, and everything you can do with it.', to: '/wallet' },
      { icon: ArrowLeftRight, title: 'Send & Receive', text: 'A full cost preview, a QR code and shareable payment requests.', to: '/send' },
    ],
  },
  {
    name: 'Smart Escrow V1',
    blurb: 'Lock USDC until work is delivered.',
    items: [
      { icon: Handshake, title: 'Escrow', text: 'Create a deal with milestones. The seller accepts, delivers and you release.', to: '/escrow' },
      { icon: ListChecks, title: 'My Deals', text: 'Track every deal with its timeline and one clear next step.', to: '/deals' },
    ],
  },
  {
    name: 'Reputation',
    blurb: 'Calculated only from real onchain records.',
    items: [
      { icon: ShieldCheck, title: 'Trust Score', text: 'A score with a transparent breakdown and verified badges.', to: '/trust-score' },
      { icon: Fingerprint, title: 'Trust Passport', text: 'A public, shareable profile with verifiable deal history.', to: '/passport' },
    ],
  },
]

/** Public landing page shown to visitors who have not connected a wallet. */
export function LandingPage({ onEnter }: { onEnter: (to?: string) => void }) {
  const contract = useContractStatus()
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const verified = contract === 'verified'

  return (
    <div className="min-h-dvh">
      <div className="relative z-10">
        <header className="sticky top-0 z-50 border-b" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
            <Logo interactive={false} />
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <NetworkPill />
              <button type="button" onClick={() => onEnter()} className="ghost-btn hidden min-h-10 border px-4 text-sm font-semibold md:block">
                Launch App
              </button>
              <WalletMenu />
            </div>
          </div>
        </header>

        <main>
          <section className="mx-auto max-w-4xl px-4 pb-20 pt-16 text-center sm:px-6 sm:pb-28 sm:pt-32">
            <span className="chip chip-info">
              {NETWORK_NAME} · Chain {CHAIN_ID}
            </span>
            <h1 className="display mt-8 text-balance text-5xl font-bold leading-[1.04] tracking-tight sm:text-7xl lg:text-[5.25rem]">Trust Beyond Transactions.</h1>
            <p className="mx-auto mt-7 max-w-xl text-pretty text-base leading-relaxed sm:text-lg" style={{ color: 'var(--muted)' }}>
              Hold USDC, lock payments in escrow until work is delivered, and build a public reputation from real onchain records on {NETWORK_NAME}. TRUSTORA is non-custodial: you sign every action.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button type="button" onClick={() => onEnter()} className="cta flex min-h-12 items-center justify-center gap-2 px-8 text-base">
                Launch App
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => scrollTo('how')} className="ghost-btn min-h-12 border px-8 text-base font-semibold">
                How it works
              </button>
            </div>
          </section>

          <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24">
            <p className="eyebrow">How it works</p>
            <h2 className="display mt-2 text-3xl font-bold sm:text-4xl">From a deal to a reputation in five steps</h2>
            <ol className="relative mt-10 space-y-8 md:grid md:grid-cols-5 md:gap-6 md:space-y-0">
              <span className="absolute left-[19px] top-2 h-[calc(100%-1rem)] w-px md:left-[10%] md:right-[10%] md:top-[19px] md:h-px md:w-auto" style={{ background: 'var(--border)' }} aria-hidden="true" />
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative flex gap-4 md:flex-col md:items-center md:gap-3 md:text-center">
                  <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums" style={{ background: 'var(--card)', borderColor: 'rgba(59,130,246,0.5)', color: '#3b82f6' }}>
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="display text-base font-semibold">{s.title}</h3>
                    <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24">
            <p className="eyebrow">Live now</p>
            <h2 className="display mt-2 max-w-2xl text-3xl font-bold sm:text-4xl">Four live tools, one wallet</h2>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {GROUPS.map((g) => (
                <article key={g.name} className="glass flex flex-col p-6">
                  <h3 className="display text-xl font-semibold">{g.name}</h3>
                  <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>{g.blurb}</p>
                  <ul className="mt-5 space-y-2">
                    {g.items.map(({ icon: Icon, title, text, to }) => (
                      <li key={title}>
                        <button type="button" onClick={() => onEnter(to)} className="group flex w-full gap-3 rounded-xl border p-3.5 text-left transition-colors duration-150 hover:bg-white/5" style={{ borderColor: 'var(--border)' }}>
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg" style={{ background: 'rgba(59,130,246,0.12)', color: '#3b82f6' }}>
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-sm font-semibold">
                              {title}
                              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" style={{ color: 'var(--muted)' }} aria-hidden="true" />
                            </span>
                            <span className="mt-0.5 block text-xs" style={{ color: 'var(--muted)' }}>{text}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24" aria-label="Coming soon">
            <p className="eyebrow">Coming soon</p>
            <h2 className="display mt-2 text-3xl font-bold sm:text-4xl">What is next</h2>
            <p className="mt-2 max-w-xl text-sm" style={{ color: 'var(--muted)' }}>These are planned and are not available yet.</p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <ComingSoon icon={Handshake} title="Smart Escrow V2" description="Advanced milestone automation, improved dispute resolution and enhanced payment protection." />
              <ComingSoon icon={Layers} title="Circle Gateway Integration" description="A unified USDC balance and cross-chain payment experiences, in one place." />
            </div>
          </section>

          {ROUTER_ADDRESS && (
            <section className="mx-auto max-w-6xl px-4 pb-20 pt-4 sm:px-6 sm:pb-28" aria-label="Payment contract">
              <div className="glass flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="eyebrow" style={verified ? { color: 'var(--gold)' } : undefined}>{verified ? 'Verified contract' : 'Payment contract'}</p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>The payment contract has no owner and takes no fees. Inspect it yourself.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <AddressBadge address={ROUTER_ADDRESS} short />
                  <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2" style={{ color: 'var(--cyan)' }}>
                    Arc Explorer <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </section>
          )}
        </main>

        <footer className="border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-10 text-xs sm:flex-row sm:px-6" style={{ color: 'var(--subtle)' }}>
            <span className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <Logo size="xs" interactive={false} />
              <span>{NETWORK_NAME}. Payments are real and irreversible.</span>
            </span>
            <a href={CHAIN.explorerBase} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Block explorer</a>
          </div>
        </footer>
      </div>
    </div>
  )
}
