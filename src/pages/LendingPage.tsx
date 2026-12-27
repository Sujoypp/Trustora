import { useRef, useState } from 'react'
import { useAccount, useReadContract, useSwitchChain } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, formatUnits, parseUnits, type Address } from 'viem'
import { ChevronDown, Info, Loader2, TriangleAlert } from 'lucide-react'
import { ConnectKitButton } from '@/lib/connectModal'
import { FailureNotice } from '@/components/FailureNotice'
import { PageHeader } from '@/components/PageHeader'
import { StatusChip } from '@/components/StatusChip'
import { TxLink } from '@/components/TxLink'
import { EmptyState } from '@/components/states'
import { createWalletAdapter, getKit } from '@/lib/circleKit'
import { notifyError, type ErrorInfo } from '@/lib/errors'
import { percent, useVaults, type Vault } from '@/lib/earn'
import { formatDecimalString } from '@/lib/tokenFormat'
import { CHAIN_ID } from '@/lib/trustora'

const AMOUNT_RE = /^\d{0,9}(\.\d{0,6})?$/
const usd = (s: string) => `$${formatDecimalString(s, 0)}`

interface PositionView {
  currentBalance: string
  shares: string
  principal?: string
  yieldEarned?: string
}

function VaultActions({ vault }: { vault: Vault }) {
  const { address, connector, chainId, isConnected } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<ErrorInfo | null>(null)
  const [done, setDone] = useState<{ hash: string; text: string } | null>(null)
  const locked = useRef(false)

  const { data: walletBalance } = useReadContract({
    address: vault.assetAddress as Address, abi: erc20Abi, functionName: 'balanceOf', args: address ? [address] : undefined, chainId: CHAIN_ID,
    query: { enabled: Boolean(address) },
  })
  const position = useQuery({
    queryKey: ['trustora', 'earn', 'position', address, vault.vaultAddress],
    enabled: Boolean(address && connector),
    staleTime: 20_000,
    queryFn: async (): Promise<PositionView | null> => {
      if (!connector) return null
      const kit = await getKit()
      const adapter = await createWalletAdapter(connector)
      const p = await kit.earn.getPosition({ from: { adapter, chain: 'Arc' }, vaultAddress: vault.vaultAddress })
      const pnl = p.pnl as { principalDeposited?: string; totalYieldEarned?: string }
      return { currentBalance: p.currentBalance, shares: p.shares, principal: pnl.principalDeposited, yieldEarned: pnl.totalYieldEarned }
    },
  })

  const amountRaw = AMOUNT_RE.test(amount) && Number(amount) > 0 ? parseUnits(amount, 6) : null
  const limit = mode === 'deposit' ? walletBalance : position.data ? parseUnits(position.data.currentBalance.slice(0, position.data.currentBalance.indexOf('.') + 7), 6) : undefined
  const over = amountRaw !== null && limit !== undefined && amountRaw > limit

  const quote = useQuery({
    queryKey: ['trustora', 'earn', 'quote', address, vault.vaultAddress, amount],
    enabled: mode === 'deposit' && Boolean(address && connector) && amountRaw !== null && !over,
    staleTime: 15_000,
    queryFn: async () => {
      if (!connector) return null
      const kit = await getKit()
      const adapter = await createWalletAdapter(connector)
      return kit.earn.getDepositQuote({ from: { adapter, chain: 'Arc' }, vaultAddress: vault.vaultAddress, amount })
    },
  })

  const run = async () => {
    if (locked.current || !connector || amountRaw === null) return
    locked.current = true
    setBusy(true)
    setFailure(null)
    setDone(null)
    try {
      if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
      const kit = await getKit()
      const adapter = await createWalletAdapter(connector)
      const from = { adapter, chain: 'Arc' } as const
      const result = mode === 'deposit' ? await kit.earn.deposit({ from, vaultAddress: vault.vaultAddress, amount }) : await kit.earn.withdraw({ from, vaultAddress: vault.vaultAddress, amount })
      setDone({ hash: result.txHash, text: mode === 'deposit' ? `Deposited ${amount} ${vault.asset}.` : `Withdrew ${amount} ${vault.asset}.` })
      setAmount('')
      void queryClient.invalidateQueries()
    } catch (e) {
      setFailure(notifyError(e))
    } finally {
      setBusy(false)
      locked.current = false
    }
  }

  const fees = quote.data && 'fees' in quote.data ? (quote.data.fees as readonly { amount: string; token?: string }[]) : []
  return (
    <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
      {vault.protocol === 'VEDA' && (
        <p className="mb-3 flex gap-2 text-xs" style={{ color: 'var(--amber)' }}>
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          This vault may lock your shares for a period after each deposit. Withdrawals fail until the lock ends.
        </p>
      )}
      <div className="mb-3 flex gap-2" role="tablist" aria-label="Deposit or withdraw">
        {(['deposit', 'withdraw'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setDone(null) }} className="ghost-btn min-h-10 rounded-full border px-4 text-sm font-semibold capitalize" style={{ borderColor: mode === m ? 'var(--border-hot)' : undefined, color: mode === m ? 'var(--ink)' : undefined }}>{m}</button>
        ))}
      </div>
      {isConnected && (
        <p className="mb-2 text-xs" style={{ color: 'var(--subtle)' }}>
          {position.isLoading ? 'Reading your position...' : position.data ? `Your position: ${formatDecimalString(position.data.currentBalance, 6)} ${vault.asset}${position.data.yieldEarned ? ` · earned ${formatDecimalString(position.data.yieldEarned, 6)}` : ''}` : position.isError ? 'Your position could not be read right now.' : 'You have no position in this vault yet.'}
          {mode === 'deposit' && walletBalance !== undefined && ` · Wallet ${formatDecimalString(formatUnits(walletBalance, 6), 4)} ${vault.asset}`}
        </p>
      )}
      <div className="glass-inner flex items-center gap-3 p-3">
        <input inputMode="decimal" aria-label={`${vault.asset} amount to ${mode}`} value={amount} disabled={busy} onChange={(e) => AMOUNT_RE.test(e.target.value) && setAmount(e.target.value)} placeholder="0.00" className="display min-h-11 min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none" />
        <span className="text-sm font-semibold">{vault.asset}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {['10', '50', '100', 'MAX'].map((p) => (
          <button key={p} type="button" disabled={busy} onClick={() => { if (p !== 'MAX') return setAmount(p); if (limit !== undefined && limit > 0n) setAmount(formatUnits(limit, 6)) }} className="ghost-btn min-h-9 rounded-full border px-3.5 text-xs font-semibold">{p}</button>
        ))}
      </div>
      {over && <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>{mode === 'deposit' ? `That is more than your ${vault.asset} balance.` : 'That is more than your position.'}</p>}
      {mode === 'deposit' && quote.isFetching && <p className="mt-2 flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Getting a quote...</p>}
      {mode === 'deposit' && quote.data && (
        <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }} aria-live="polite">
          Fees: {fees.length === 0 ? 'none from the vault' : fees.map((f) => `${formatDecimalString(f.amount, 6)} ${f.token ?? vault.asset}`).join(', ')}. Network gas is paid in USDC and shown in your wallet.
        </p>
      )}
      {failure && <div className="mt-3"><FailureNotice info={failure} onDismiss={() => setFailure(null)} /></div>}
      {done && <div role="status" className="mt-3 rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-hot)' }}>{done.text} <TxLink hash={done.hash} /></div>}
      <div className="mt-4">
        {isConnected ? (
          <button type="button" onClick={() => void run()} disabled={busy || amountRaw === null || over} className="cta flex min-h-12 w-full items-center justify-center gap-2 text-base font-semibold capitalize disabled:opacity-50">
            {busy ? (<><Loader2 className="size-4 animate-spin" aria-hidden="true" />Confirming...</>) : mode}
          </button>
        ) : (
          <ConnectKitButton.Custom>{({ show }) => <button type="button" onClick={show} className="cta flex min-h-12 w-full items-center justify-center text-base font-semibold">Connect Wallet</button>}</ConnectKitButton.Custom>
        )}
      </div>
    </div>
  )
}

function VaultCard({ vault, open, onToggle }: { vault: Vault; open: boolean; onToggle: () => void }) {
  const warnings = [...(vault.riskSignals?.warnings ?? []), ...(vault.riskSignals?.earnKitWarnings ?? [])]
  return (
    <li className="glass p-4 sm:p-5">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <div className="min-w-0">
          <p className="display truncate text-base font-semibold">{vault.name}</p>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
            {vault.protocol === 'MORPHO' ? 'Morpho' : vault.protocol} · {vault.manager?.name ?? 'Unknown curator'} · {vault.asset}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="text-right">
            <p className="display text-xl font-semibold" style={{ color: 'var(--teal)' }}>{percent(vault.currentApy)}</p>
            <p className="text-[11px]" style={{ color: 'var(--subtle)' }}>current APY</p>
          </div>
          <ChevronDown className="size-4 transition-transform duration-150" style={{ transform: open ? 'rotate(180deg)' : undefined }} aria-hidden="true" />
        </div>
      </button>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt style={{ color: 'var(--subtle)' }}>30-day APY</dt><dd className="mt-0.5 font-semibold">{percent(vault.apyProfile?.d30)}</dd></div>
        <div><dt style={{ color: 'var(--subtle)' }}>Deposits</dt><dd className="mt-0.5 font-semibold">{usd(vault.totalDeposits)}</dd></div>
        <div><dt style={{ color: 'var(--subtle)' }}>Available to withdraw</dt><dd className="mt-0.5 font-semibold">{vault.liquidityProfile?.available ? usd(vault.liquidityProfile.available) : 'unknown'}</dd></div>
        <div><dt style={{ color: 'var(--subtle)' }}>Vault fee</dt><dd className="mt-0.5 font-semibold">{percent(vault.vaultFee, 1)}</dd></div>
      </dl>
      {vault.collateral && vault.collateral.length > 0 && (
        <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>Lends against: {vault.collateral.slice(0, 3).map((c) => `${c.asset} (${Math.round(c.allocationPct * 100)}%)`).join(', ')}</p>
      )}
      {(vault.circleGuarded || warnings.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
          {vault.circleGuarded && <span className="rounded-full px-2 py-0.5" style={{ background: 'rgba(61,220,151,0.12)', color: 'var(--teal)' }}>Circle guarded</span>}
          {warnings.map((w) => <span key={w} className="rounded-full px-2 py-0.5" style={{ background: 'rgba(245,181,68,0.14)', color: 'var(--amber)' }}>{w}</span>)}
        </div>
      )}
      {open && <VaultActions vault={vault} />}
    </li>
  )
}

/** Lending: supply USDC or EURC to Morpho vaults on Arc through Circle Earn. Every number is read live. */
export function LendingPage() {
  const vaults = useVaults()
  const [asset, setAsset] = useState<'USDC' | 'EURC'>('USDC')
  const [open, setOpen] = useState<string | null>(null)
  const shown = (vaults.data ?? []).filter((v) => v.asset === asset)

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader actions={<StatusChip feature="lending" />} />
      <div className="mb-4 flex gap-2 rounded-2xl border p-3 text-sm" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>Deposits go straight into third-party onchain lending vaults (Morpho) through Circle Earn. Yields are variable and not guaranteed, and you can lose funds. Trustora never holds your deposit. Real funds move on Arc Mainnet.</p>
      </div>
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Asset">
        {(['USDC', 'EURC'] as const).map((a) => (
          <button key={a} type="button" role="tab" aria-selected={asset === a} onClick={() => { setAsset(a); setOpen(null) }} className="ghost-btn min-h-10 rounded-full border px-4 text-sm font-semibold" style={{ borderColor: asset === a ? 'var(--border-hot)' : undefined, color: asset === a ? 'var(--ink)' : undefined }}>{a}</button>
        ))}
      </div>
      {vaults.isLoading && (
        <ul className="space-y-3" aria-busy="true" aria-label="Loading vaults">
          {[0, 1, 2].map((i) => <li key={i} className="glass shimmer h-32" />)}
        </ul>
      )}
      {vaults.isError && <EmptyState title="Could not load vaults" description="Circle Earn did not answer. Check your connection and try again in a moment." />}
      {!vaults.isLoading && !vaults.isError && shown.length === 0 && <EmptyState title={`No active ${asset} vaults`} description="Circle Earn lists no active vaults for this asset right now." />}
      <ul className="space-y-3">
        {shown.map((v) => (
          <VaultCard key={v.vaultAddress} vault={v} open={open === v.vaultAddress} onToggle={() => setOpen(open === v.vaultAddress ? null : v.vaultAddress)} />
        ))}
      </ul>
    </div>
  )
}
