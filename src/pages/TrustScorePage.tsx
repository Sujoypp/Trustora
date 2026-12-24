import { Info } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { BadgeGrid, FactorList, ScoreRing, StatsGrid } from '@/components/ReputationView'
import { EmptyState, Skeleton } from '@/components/states'
import { useEscrowDeployment } from '@/hooks/useEscrow'
import { useReputation } from '@/hooks/useReputation'
import { useApp } from '@/lib/appContext'
import { ConnectKitButton } from '@/lib/connectModal'
import { navigate } from '@/lib/router'
import { ShieldCheck } from 'lucide-react'

const muted = { color: 'var(--muted)' } as const

export function TrustScorePage() {
  const app = useApp()
  const { reputation, dealsLoading, history } = useReputation(app.address)
  const escrow = useEscrowDeployment()

  if (!app.isConnected) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader />
        <EmptyState
          icon={ShieldCheck}
          title="Connect your wallet to see your Trust Score"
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
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader />
      <div className="space-y-10">
        {escrow.state !== 'ready' && (
          <div className="glass flex items-start gap-3 p-4 text-sm" role="note" style={muted}>
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>Escrow is not set up yet, so deal records cannot count toward your score. It is calculated from your payments and wallet activity for now.</span>
          </div>
        )}
        {!reputation || dealsLoading ? (
          <div className="glass space-y-4 p-8" aria-busy="true"><Skeleton className="h-32 w-32 rounded-full" /><Skeleton className="h-4 w-2/3" /></div>
        ) : (
          <>
            <section className="glass flex flex-col items-center gap-8 p-6 sm:flex-row sm:p-10" aria-label="Your Trust Score">
              <ScoreRing score={reputation.score} tier={reputation.tier} />
              <div className="text-center sm:text-left">
                <h2 className="display text-2xl font-semibold">{reputation.hasHistory ? `${reputation.tier} reputation` : 'No history yet'}</h2>
                <p className="mt-2 max-w-md text-sm" style={muted}>
                  {reputation.hasHistory
                    ? 'Your score is worked out by this app from public onchain records. It is not a credit rating, and anyone can check the records behind it.'
                    : 'Your score grows with real activity: payments you send, and escrow deals you complete as a buyer or seller.'}
                </p>
                <button type="button" onClick={() => navigate(`/passport?address=${app.address}`)} className="ghost-btn mt-4 min-h-11 border px-5 text-sm font-semibold">
                  Open my Trust Passport
                </button>
                {history.isLoading && <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>Still reading your payment history. The score updates when it finishes.</p>}
              </div>
            </section>

            <section aria-label="Score breakdown">
              <h2 className="display text-xl font-semibold">How your score is made</h2>
              <div className="glass mt-4 p-6"><FactorList reputation={reputation} /></div>
            </section>
            <section aria-label="Your record">
              <h2 className="display text-xl font-semibold">Your record</h2>
              <div className="mt-4"><StatsGrid reputation={reputation} /></div>
            </section>
            <section aria-label="Verified badges">
              <h2 className="display text-xl font-semibold">Verified reputation badges</h2>
              <p className="mt-1 text-sm" style={muted}>A badge is gold only when your onchain records back it up.</p>
              <div className="mt-4"><BadgeGrid reputation={reputation} /></div>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
