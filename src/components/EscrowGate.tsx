import type { ReactNode } from 'react'
import { AlertTriangle, Check, CircleDashed, Handshake, X } from 'lucide-react'
import { Skeleton } from '@/components/states'
import { useEscrowDeployment } from '@/hooks/useEscrow'
import { buildAddressExplorerUrl, getUsdc } from '@/onchain-facts'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/trustora'
import { ESCROW_ADDRESS } from '@/lib/escrow'

/**
 * Shows the real Smart Escrow V1 screens only once the configured contract passes every check:
 * valid address, chain 5042, contract code, Circle USDC. Otherwise it says exactly what is missing.
 */
export function EscrowGate({ children }: { children: ReactNode }) {
  const deployment = useEscrowDeployment()
  if (deployment.state === 'ready') return <>{children}</>

  if (deployment.state === 'checking') {
    return (
      <div className="glass space-y-3 p-6" aria-busy="true" aria-label="Checking the escrow contract">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    )
  }

  if (deployment.state === 'failed') {
    return (
      <div className="glass space-y-4 p-6" role="alert">
        <h2 className="display flex items-center gap-2 text-lg font-semibold" style={{ color: 'var(--amber)' }}>
          <AlertTriangle className="size-5" aria-hidden="true" /> The escrow contract did not pass its checks
        </h2>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Escrow stays off until every check passes, so no one can send funds to a wrong or unverified address.
        </p>
        <ul className="space-y-2">
          {deployment.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full" style={{ background: c.ok ? 'rgba(61,220,151,0.15)' : 'rgba(251,113,133,0.15)', color: c.ok ? 'var(--emerald)' : 'var(--danger)' }}>
                {c.ok ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
              </span>
              <span>
                <span className="font-medium">{c.label}</span>
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>
                  {c.detail}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {ESCROW_ADDRESS && (
          <a href={buildAddressExplorerUrl(CHAIN_ID, ESCROW_ADDRESS)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium underline-offset-4 hover:underline" style={{ color: 'var(--teal)' }}>
            Open this address in the Arc Explorer
          </a>
        )}
      </div>
    )
  }

  const usdc = getUsdc(CHAIN_ID)?.address ?? USDC_ADDRESS
  return (
    <div className="glass space-y-5 p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'rgba(61,220,151,0.14)', color: 'var(--accent-hover)' }}>
          <Handshake className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 className="display text-xl font-semibold">{deployment.state === 'invalid' ? 'The escrow address is not valid' : 'Smart Escrow V1 is not set up yet'}</h2>
          <p className="mt-1.5 text-sm" style={{ color: 'var(--muted)' }}>
            {deployment.state === 'invalid'
              ? 'VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET is set but is not a valid address. Fix it and restart.'
              : 'Escrow needs its own contract on Arc Mainnet. Until it is deployed and configured, deals and balances stay empty. Nothing here is simulated.'}
          </p>
        </div>
      </div>
      <ol className="space-y-3 text-sm" style={{ color: 'var(--ink-2)' }}>
        <li className="flex gap-3">
          <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Deploy <code className="mono">contracts/TrustoraEscrow.sol</code> from your own wallet (for example in Remix: pick <code className="mono">TrustoraEscrow</code> in the contract list). It takes one constructor argument, the Arc Mainnet USDC address:
            <code className="mono mt-1 block break-all text-xs" style={{ color: 'var(--ink)' }}>
              {usdc}
            </code>
          </span>
        </li>
        <li className="flex gap-3">
          <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Set <code className="mono">VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET</code> to the new contract address, then restart and redeploy the app.
          </span>
        </li>
        <li className="flex gap-3">
          <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>The app then checks the network, the contract code and the USDC address before it enables anything.</span>
        </li>
      </ol>
      <p className="text-xs" style={{ color: 'var(--subtle)' }}>
        The contract has automated and AI-assisted reviews and tests, but no independent audit. Get one before holding meaningful funds.
      </p>
    </div>
  )
}
