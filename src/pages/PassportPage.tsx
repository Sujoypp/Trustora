import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Search, Fingerprint } from 'lucide-react'
import { isAddress, getAddress, type Address } from 'viem'
import { toast } from 'sonner'
import { AddressBadge } from '@/components/AddressBadge'
import { PageHeader } from '@/components/PageHeader'
import { BadgeGrid, ScoreRing, StatsGrid } from '@/components/ReputationView'
import { TxLink } from '@/components/TxLink'
import { EmptyState, Skeleton } from '@/components/states'
import { useDealCreationTx } from '@/hooks/useEscrow'
import { useReputation } from '@/hooks/useReputation'
import { useApp } from '@/lib/appContext'
import { dealState, roleOf, type DealView } from '@/lib/dealLogic'
import { formatUsdc, fullDate } from '@/lib/format'
import { navigate, useRoute } from '@/lib/router'
import { getShareBase } from '@/lib/share'
import { CHAIN_ID } from '@/lib/trustora'
import { buildAddressExplorerUrl } from '@/onchain-facts'

const muted = { color: 'var(--muted)' } as const
const STATE_LABEL = { 'awaiting-acceptance': 'Awaiting seller', active: 'Active', completed: 'Completed', cancelled: 'Cancelled' } as const

function DealRow({ deal, owner }: { deal: DealView; owner: string }) {
  const [open, setOpen] = useState(false)
  const creation = useDealCreationTx(deal.id, deal.createdBlock, open)
  const role = roleOf(deal, owner)
  const other = role === 'buyer' ? deal.seller : deal.buyer
  return (
    <li className="glass-inner p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{deal.title} <span className="font-normal" style={muted}>· deal #{deal.id.toString()}</span></p>
          <p className="mt-0.5 text-xs" style={muted}>
            {role === 'buyer' ? 'Buyer' : 'Seller'} with <span className="mono">{other.slice(0, 6)}…{other.slice(-4)}</span> · {fullDate(deal.createdAt)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums">{formatUsdc(deal.total)} USDC</p>
          <p className="text-xs" style={muted}>{STATE_LABEL[dealState(deal)]}</p>
        </div>
      </div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-2 text-xs font-medium underline-offset-4 hover:underline" style={{ color: 'var(--teal)' }}>
        {open ? 'Hide proof' : 'Show proof'}
      </button>
      {open && (
        <p className="mt-2 text-xs" style={muted}>
          Created in transaction: {creation.isPending ? 'looking it up...' : creation.data ? <TxLink hash={creation.data} /> : `not found at block ${deal.createdBlock.toString()}`}
        </p>
      )}
    </li>
  )
}

export function PassportPage() {
  const app = useApp()
  const route = useRoute()
  const param = new URLSearchParams(route.search).get('address') ?? ''
  const profile: Address | undefined = isAddress(param) ? getAddress(param) : app.address
  const [input, setInput] = useState(param)
  const { reputation, deals, dealsLoading, history } = useReputation(profile)
  const [base, setBase] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let live = true
    void getShareBase().then((b) => live && setBase(b))
    return () => {
      live = false
    }
  }, [])

  const invalidInput = input.length > 0 && !isAddress(input)
  const isMine = Boolean(profile && app.address && profile.toLowerCase() === app.address.toLowerCase())
  const link = profile && base ? `${base}/passport?address=${profile}` : null

  function lookup(e: React.FormEvent) {
    e.preventDefault()
    if (isAddress(input)) navigate(`/passport?address=${getAddress(input)}`, { replace: true })
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast.success('Passport link copied', { id: 'passport-copied' })
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy the link. Select it and copy it by hand.')
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader />
      <div className="space-y-10">
        <form onSubmit={lookup} className="glass flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
          <label className="glass-inner flex min-h-11 flex-1 items-center gap-2 px-3">
            <Search className="size-4 shrink-0" style={{ color: 'var(--subtle)' }} aria-hidden="true" />
            <input value={input} onChange={(e) => setInput(e.target.value.trim())} placeholder="Look up any wallet (0x...)" aria-label="Wallet address to look up" spellCheck={false} autoComplete="off" className="mono min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <button type="submit" disabled={!isAddress(input)} className="cta px-6 text-sm">Open passport</button>
          {invalidInput && <p className="text-xs sm:basis-full" style={{ color: 'var(--amber)' }} role="status">That is not a valid wallet address.</p>}
        </form>

        {!profile ? (
          <EmptyState icon={Fingerprint} title="Connect a wallet or look up an address" description="A Trust Passport is a public profile built only from a wallet's real onchain records." />
        ) : !reputation || dealsLoading ? (
          <div className="glass space-y-4 p-8" aria-busy="true"><Skeleton className="h-32 w-32 rounded-full" /><Skeleton className="h-4 w-2/3" /></div>
        ) : (
          <>
            <section className="glass flex flex-col gap-8 p-6 sm:flex-row sm:items-center sm:p-10" aria-label="Trust Passport">
              <ScoreRing score={reputation.score} tier={reputation.tier} />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="eyebrow">{isMine ? 'Your Trust Passport' : 'Trust Passport'}</p>
                <AddressBadge address={profile} />
                <p className="text-sm" style={muted}>
                  {reputation.hasHistory
                    ? `${reputation.tier} reputation. First activity ${reputation.stats.firstActivity ? fullDate(reputation.stats.firstActivity) : 'not recorded'}.`
                    : 'No deals or payments found for this wallet yet.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void copy()} disabled={!link} className="ghost-btn flex min-h-10 items-center gap-2 border px-4 text-sm font-semibold">
                    {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                    {copied ? 'Copied!' : 'Copy passport link'}
                  </button>
                  <a href={buildAddressExplorerUrl(CHAIN_ID, profile)} target="_blank" rel="noopener noreferrer" className="ghost-btn flex min-h-10 items-center gap-2 border px-4 text-sm font-semibold">
                    Arc Explorer <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                </div>
                {history.isLoading && <p className="text-xs" style={{ color: 'var(--subtle)' }}>Still reading this wallet's payment history. The score updates when it finishes.</p>}
              </div>
            </section>

            <section aria-label="Verified badges">
              <h2 className="display text-xl font-semibold">Verified reputation badges</h2>
              <div className="mt-4"><BadgeGrid reputation={reputation} /></div>
            </section>
            <section aria-label="Record">
              <h2 className="display text-xl font-semibold">Record</h2>
              <div className="mt-4"><StatsGrid reputation={reputation} /></div>
            </section>
            <section aria-label="Deal history">
              <h2 className="display text-xl font-semibold">Verifiable deal history</h2>
              <p className="mt-1 text-sm" style={muted}>Every deal is read from the escrow contract. Open the proof to see the transaction that created it.</p>
              {deals.length === 0 ? (
                <div className="mt-4"><EmptyState title="No deals yet" description="Deals this wallet takes part in will be listed here." /></div>
              ) : (
                <ul className="mt-4 space-y-3">
                  {deals.map((d) => (
                    <DealRow key={d.id.toString()} deal={d} owner={profile} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
