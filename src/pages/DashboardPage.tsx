import { ArrowDownLeft, ArrowUpRight, BadgeCheck, ExternalLink, Layers, Link2, Network, QrCode } from 'lucide-react'
import { useReadContract } from 'wagmi'
import { AddressBadge } from '@/components/AddressBadge'
import { StatusPill } from '@/components/ActivityFeed'
import { PortfolioStrip } from '@/components/PortfolioStrip'
import { FeatureCard } from '@/components/FeatureCard'
import { useApp } from '@/lib/appContext'
import { useCctpReadiness, type CctpState } from '@/lib/cctp'
import { useContractStatus, type ContractState } from '@/lib/contractStatus'
import { formatUsdc, timeAgo } from '@/lib/format'
import { MASK } from '@/lib/prefs'
import { paymentToReceipt } from '@/lib/receipt'
import { navigate } from '@/lib/router'
import { CHAIN_ID, NETWORK_NAME, ROUTER_ADDRESS, trustoraAbi } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

const CONTRACT_LABEL: Record<ContractState, string> = {
  'not-deployed': 'Not configured yet',
  checking: 'Checking...',
  live: `Live on ${NETWORK_NAME}`,
  verified: 'Live and verified',
  missing: 'No code at the address',
}

const CCTP_LABEL: Record<CctpState, string> = {
  checking: 'Checking CCTP...',
  ready: 'CCTP Ready',
  unavailable: 'CCTP unavailable',
}


const muted = { color: 'var(--muted)' } as const
const strong = { color: 'var(--ink)' } as const
const linkStyle = { color: '#2dd4bf' } as const

function Chip({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium"
      style={{ background: ok ? 'rgba(45,212,191,0.12)' : 'rgba(245,158,11,0.12)', color: ok ? 'var(--emerald)' : 'var(--amber)' }}
    >
      {children}
    </span>
  )
}

export function DashboardPage() {
  const app = useApp()
  const balanceRaw = app.balance?.raw
  const contract = useContractStatus()
  const cctp = useCctpReadiness()
  const payments = app.history.payments
  const recent = payments.slice(0, 5)
  const hide = app.prefs.hideBalances
  const contractOk = contract === 'verified' || contract === 'live'
  const { data: noteLimit } = useReadContract({ address: ROUTER_ADDRESS, abi: trustoraAbi, functionName: 'MAX_NOTE_BYTES', chainId: CHAIN_ID, query: { enabled: Boolean(ROUTER_ADDRESS) } })

  return (
    <div className="mx-auto max-w-4xl space-y-14 sm:space-y-16">
      <div className="rise" style={{ '--i': 0 } as React.CSSProperties}>
        <PortfolioStrip connected={app.isConnected} balanceRaw={balanceRaw} loading={app.balanceLoading} hideBalance={hide} payments={payments} />
      </div>

      <section aria-label="Modules" className="rise" style={{ '--i': 1 } as React.CSSProperties}>
        <p className="eyebrow mb-3">Modules</p>
        <div className="grid gap-5">
          <FeatureCard index="01" title="Circle Gateway" description="One USDC balance across chains. Deposit once, then settle it onto Arc Mainnet in a single step." to="/gateway" order={1}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Chip ok>
                <Layers className="size-3.5" aria-hidden="true" />
                Unified balance
              </Chip>
              <span style={muted}>Deposit, settle on Arc, fees shown first</span>
            </div>
          </FeatureCard>

          <FeatureCard index="02" title="Send & Receive" description="Peer-to-peer USDC transfers with a live USDC fee estimate, a QR code to get paid and shareable payment requests." to="/send" order={2}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <span>
                <span style={muted}>Available </span>
                <span className="font-medium tabular-nums" style={strong}>
                  {app.isConnected && balanceRaw !== undefined ? `${hide ? MASK : formatUsdc(balanceRaw)} USDC` : 'Connect your wallet'}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => navigate('/receive')} className="ghost-btn flex min-h-9 items-center gap-1.5 border px-3 text-xs font-medium">
                  <QrCode className="size-3.5" aria-hidden="true" />
                  Receive with QR
                </button>
                <button type="button" onClick={() => navigate('/receive')} className="ghost-btn flex min-h-9 items-center gap-1.5 border px-3 text-xs font-medium">
                  <Link2 className="size-3.5" aria-hidden="true" />
                  Payment Request
                </button>
              </span>
            </div>
          </FeatureCard>

          <FeatureCard index="03" title="Circle Swap" description="Low-slippage swaps between USDC, EURC and cirBTC, with quick amount presets and a live rate." to="/swap" order={3}>
            <span className="font-medium" style={strong}>
              USDC · EURC · cirBTC
            </span>
            <span style={muted}> · quote before you swap, fees shown in USDC</span>
          </FeatureCard>

          <FeatureCard index="04" title="CCTP Bridge" description="Move native USDC to and from Arc Mainnet with Circle's Cross-Chain Transfer Protocol." to="/bridge" order={4}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Chip ok={cctp === 'ready'}>
                <Network className="size-3.5" aria-hidden="true" />
                {CCTP_LABEL[cctp]}
              </Chip>
              <span style={muted}>Initiate, Attestation, Complete</span>
            </div>
          </FeatureCard>

          <FeatureCard index="05" title="Verified Contract & History" description={`The Trustora payment contract on ${NETWORK_NAME}, with your latest payments. Select a payment to open its digital receipt.`} to="/contract" order={5}>
            <div className="grid gap-8 lg:grid-cols-2">
              <div>
            <div className="space-y-3">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: contract === 'verified' ? 'var(--gold)' : contractOk ? 'var(--emerald)' : 'var(--amber)' }}>
                {contractOk && <BadgeCheck className="size-4" aria-hidden="true" />}
                {CONTRACT_LABEL[contract]}
              </span>
              {ROUTER_ADDRESS ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <AddressBadge address={ROUTER_ADDRESS} short />
                    <a href={buildAddressExplorerUrl(CHAIN_ID, ROUTER_ADDRESS)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-4" style={linkStyle}>
                      Arc Explorer
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </div>
                  <dl className="grid gap-x-8 gap-y-1 text-xs sm:grid-cols-2" style={muted}>
                    <div className="flex justify-between gap-3 border-b py-1" style={{ borderColor: 'var(--line)' }}>
                      <dt>Network</dt>
                      <dd style={strong}>
                        {NETWORK_NAME} (chain {CHAIN_ID})
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3 border-b py-1" style={{ borderColor: 'var(--line)' }}>
                      <dt>Asset</dt>
                      <dd style={strong}>Native USDC</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-b py-1" style={{ borderColor: 'var(--line)' }}>
                      <dt>Custody</dt>
                      <dd style={strong}>Non-Custodial</dd>
                    </div>
                    {noteLimit !== undefined && (
                      <div className="flex justify-between gap-3 border-b py-1" style={{ borderColor: 'var(--line)' }}>
                        <dt>Note limit</dt>
                        <dd style={strong}>{noteLimit.toString()} bytes</dd>
                      </div>
                    )}
                  </dl>
                </>
              ) : (
                <span style={muted}>Set the contract address to turn on sending.</span>
              )}
            </div>
              </div>
              <div>
                <p className="eyebrow mb-1">Recent payments</p>
            {recent.length === 0 ? (
              app.history.isLoading ? (
                <span className="block space-y-2" aria-hidden="true">
                  <span className="shimmer block h-8 rounded-lg" />
                  <span className="shimmer block h-8 rounded-lg" />
                </span>
              ) : (
                <span style={muted}>No payments yet</span>
              )
            ) : (
              <ul>
                {recent.map((p) => {
                  const received = p.direction === 'received'
                  const Arrow = received ? ArrowDownLeft : ArrowUpRight
                  return (
                    <li key={p.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--line)' }}>
                      <button type="button" onClick={() => app.openReceipt(paymentToReceipt(p))} className="flex w-full items-center justify-between gap-3 py-2 text-left transition-colors duration-150 hover:bg-white/10">
                        <span className="flex min-w-0 items-center gap-2">
                          <Arrow className="size-3.5 shrink-0" style={{ color: received ? 'var(--emerald)' : 'var(--sand)' }} aria-hidden="true" />
                          <span className="truncate font-medium tabular-nums" style={strong}>
                            {received ? '+' : '-'}
                            {hide ? MASK : formatUsdc(p.amountRaw)} USDC
                          </span>
                          <span className="hidden shrink-0 sm:inline" style={muted}>
                            {timeAgo(p.timestamp)}
                          </span>
                        </span>
                        <StatusPill status={p.status} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <button type="button" onClick={() => navigate('/history')} className="mt-3 inline-flex min-h-8 items-center gap-1 text-xs font-medium underline underline-offset-4" style={linkStyle}>
              View all history
            </button>
              </div>
            </div>
          </FeatureCard>

        </div>
      </section>
    </div>
  )
}
