import { useState } from 'react'
import { Handshake } from 'lucide-react'
import { DealCard } from '@/components/DealCard'
import { EscrowGate } from '@/components/EscrowGate'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '@/components/states'
import { useDeals } from '@/hooks/useEscrow'
import { useEscrowTx } from '@/hooks/useEscrowTx'
import { useApp } from '@/lib/appContext'
import { ConnectKitButton } from '@/lib/connectModal'
import { roleOf } from '@/lib/dealLogic'
import { navigate } from '@/lib/router'
import { useNowSeconds } from '@/lib/useNow'

type Filter = 'all' | 'buyer' | 'seller'

function DealList() {
  const app = useApp()
  const me = app.address
  const deals = useDeals(me)
  const tx = useEscrowTx()
  const now = useNowSeconds()
  const [filter, setFilter] = useState<Filter>('all')

  if (!app.isConnected) {
    return (
      <EmptyState
        icon={Handshake}
        title="Connect your wallet to see your deals"
        action={
          <ConnectKitButton.Custom>
            {({ show }) => (
              <button type="button" onClick={show} className="cta px-6 text-sm">
                Connect Wallet
              </button>
            )}
          </ConnectKitButton.Custom>
        }
      />
    )
  }
  if (deals.isPending) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading your deals">
        {[0, 1].map((i) => (
          <div key={i} className="glass space-y-3 p-6"><Skeleton className="h-5 w-48" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
        ))}
      </div>
    )
  }
  if (deals.isError) return <ErrorState title="Could not load your deals" description="The network did not answer. Your funds are safe in the contract." onRetry={() => void deals.refetch()} />

  const all = deals.data ?? []
  const shown = all.filter((d) => filter === 'all' || roleOf(d, me) === filter)
  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: all.length },
    { id: 'buyer', label: 'As buyer', count: all.filter((d) => roleOf(d, me) === 'buyer').length },
    { id: 'seller', label: 'As seller', count: all.filter((d) => roleOf(d, me) === 'seller').length },
  ]

  return (
    <div className="space-y-6">
      {tx.progress}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter deals" className="flex gap-2">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={filter === t.id} onClick={() => setFilter(t.id)} className="ghost-btn min-h-10 border px-4 text-sm font-semibold" style={filter === t.id ? { borderColor: 'var(--border-hot)', background: 'rgba(61,220,151,0.12)' } : undefined}>
              {t.label} <span className="tabular-nums" style={{ color: 'var(--muted)' }}>{t.count}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => navigate('/escrow')} className="cta px-5 text-sm">
          Create a deal
        </button>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Handshake} title={all.length === 0 ? 'No deals yet' : 'No deals in this view'} description={all.length === 0 ? 'Create a deal to lock USDC for a seller, or wait for someone to create one with you.' : 'Try another filter.'} />
      ) : (
        <div className="space-y-5">
          {shown.map((d) => (
            <DealCard key={d.id.toString()} deal={d} me={me} now={now} tx={tx} />
          ))}
        </div>
      )}
    </div>
  )
}

export function DealsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader />
      <EscrowGate>
        <DealList />
      </EscrowGate>
    </div>
  )
}
