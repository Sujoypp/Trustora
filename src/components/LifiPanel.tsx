import { useEffect, useRef, useState } from 'react'
import { useAccount } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { createWalletClient, custom, erc20Abi, formatUnits, parseGwei, parseUnits, type Address, type EIP1193Provider, type Hex } from 'viem'
import { ArrowDownUp, ExternalLink, Info, Loader2 } from 'lucide-react'
import { ConnectKitButton } from '@/lib/connectModal'
import { DynamicFeeNote } from '@/components/DynamicFeeNote'
import { FailureNotice } from '@/components/FailureNotice'
import { StatusChip } from '@/components/StatusChip'
import { clientFor } from '@/hooks/useChainBalances'
import { useChainUsdc } from '@/hooks/useChainBalances'
import { BRIDGE_CHAINS, withAddChainFallback } from '@/lib/circleKit'
import { notifyError, type ErrorInfo } from '@/lib/errors'
import { chainLabel, getLifiQuote, getLifiStatus, LIFI_SCAN, type LifiQuote, type LifiStatus } from '@/lib/lifi'
import { formatDecimalString } from '@/lib/tokenFormat'
import { getUsdc } from '@/onchain-facts'

const OTHER = BRIDGE_CHAINS.filter((c) => c.kit !== 'Arc')
const ARC = BRIDGE_CHAINS[0]
const AMOUNT_RE = /^\d{0,9}(\.\d{0,6})?$/
const FEE_RESERVE = 50_000n
const chainDef = (id: number) => BRIDGE_CHAINS.find((c) => c.chain.id === id)?.chain

interface Fresh {
  key: string
  quote?: LifiQuote
  error?: string
}
interface Tracked {
  hash: Hex
  from: number
  to: number
  status: LifiStatus
  startedAt: number
}

const explorerTx = (chainId: number, hash: string) => {
  const base = chainDef(chainId)?.blockExplorers?.default.url
  return base ? `${base}/tx/${hash}` : undefined
}

/** Bridge USDC with LI.FI. The route comes from LI.FI, every safety rule is checked here, and your wallet signs each step. */
export function LifiPanel() {
  const { address, connector, isConnected } = useAccount()
  const queryClient = useQueryClient()
  const [toArc, setToArc] = useState(true)
  const [otherId, setOtherId] = useState<number>(OTHER[1]?.chain.id ?? 8453)
  const [amount, setAmount] = useState('')
  const [fresh, setFresh] = useState<Fresh | null>(null)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [failure, setFailure] = useState<ErrorInfo | null>(null)
  const [tracked, setTracked] = useState<Tracked | null>(null)
  const locked = useRef(false)

  const fromId = toArc ? otherId : ARC.chain.id
  const toId = toArc ? ARC.chain.id : otherId
  const balance = useChainUsdc(address, fromId)
  const amountRaw = AMOUNT_RE.test(amount) && Number(amount) > 0 ? parseUnits(amount, 6) : null
  const bal = balance.data ?? undefined
  const over = amountRaw !== null && bal !== undefined && amountRaw > bal
  const key = `${fromId}|${toId}|${amount}|${address ?? ''}`

  // Debounced live quote
  useEffect(() => {
    if (!address || amountRaw === null || over) return
    const ctx = new AbortController()
    const timer = setTimeout(() => {
      const run = async () => {
        try {
          const quote = await getLifiQuote({ fromChainId: fromId, toChainId: toId, fromAmount: amountRaw, owner: address }, ctx.signal)
          if (!ctx.signal.aborted) setFresh({ key, quote })
        } catch (e) {
          if (!ctx.signal.aborted) setFresh({ key, error: e instanceof Error ? e.message : 'Could not get a route right now.' })
        }
      }
      void run()
    }, 600)
    return () => {
      ctx.abort()
      clearTimeout(timer)
    }
  }, [address, amountRaw, over, fromId, toId, key])

  const current = fresh?.key === key ? fresh : null
  const quote = current?.quote

  const preset = (p: string) => {
    if (p !== 'MAX') return setAmount(p)
    if (bal === undefined) return
    const usable = fromId === ARC.chain.id ? (bal > FEE_RESERVE ? bal - FEE_RESERVE : 0n) : bal
    if (usable > 0n) setAmount(formatUnits(usable, 6))
  }

  const track = async (t: Tracked) => {
    const deadline = Date.now() + 25 * 60_000
    let status = t.status
    while (Date.now() < deadline && status.state !== 'DONE' && status.state !== 'FAILED') {
      await new Promise((r) => setTimeout(r, 6000))
      try {
        status = await getLifiStatus({ txHash: t.hash, fromChainId: t.from, toChainId: t.to })
      } catch {
        continue
      }
      setTracked((prev) => (prev && prev.hash === t.hash ? { ...prev, status } : prev))
    }
    void queryClient.invalidateQueries()
  }

  const bridge = async () => {
    if (locked.current || !address || !connector || amountRaw === null) return
    locked.current = true
    setBusy(true)
    setFailure(null)
    setTracked(null)
    setStage('Preparing your route')
    try {
      const src = chainDef(fromId)
      if (!src) throw new Error('This chain is not supported by your wallet connection.')
      const provider = withAddChainFallback((await connector.getProvider()) as EIP1193Provider, BRIDGE_CHAINS.map((c) => c.chain))
      const wallet = createWalletClient({ account: address, chain: src, transport: custom(provider) })
      const walletChain = await wallet.getChainId()
      if (walletChain !== fromId) {
        setStage(`Switch your wallet to ${chainLabel(fromId)}`)
        await wallet.switchChain({ id: fromId })
      }
      const client = clientFor(fromId)
      setStage('Checking the route again')
      const q = await getLifiQuote({ fromChainId: fromId, toChainId: toId, fromAmount: amountRaw, owner: address })
      const usdc = getUsdc(fromId)?.address as Address
      const have = await client.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [address] })
      if (amountRaw > have) throw new Error(`That is more than your USDC balance on ${chainLabel(fromId)}.`)

      const fees = await client.estimateFeesPerGas().catch(() => null)
      const floor = fromId === ARC.chain.id ? parseGwei('20') : 0n
      const maxFeePerGas = fees ? (fees.maxFeePerGas > floor ? fees.maxFeePerGas : floor) : undefined
      const gasFields = maxFeePerGas ? { maxFeePerGas, maxPriorityFeePerGas: fees?.maxPriorityFeePerGas } : {}

      const allowance = await client.readContract({ address: usdc, abi: erc20Abi, functionName: 'allowance', args: [address, q.approvalAddress] })
      if (allowance < amountRaw) {
        setStage('Approve USDC in your wallet')
        const approveHash = await wallet.writeContract({ address: usdc, abi: erc20Abi, functionName: 'approve', args: [q.approvalAddress, amountRaw], chain: src, account: address, ...gasFields })
        setStage('Confirming your approval')
        await client.waitForTransactionReceipt({ hash: approveHash })
      }

      setStage('Checking the transaction before you sign')
      await client.call({ account: address, to: q.tx.to, data: q.tx.data, value: 0n })
      const gas = await client.estimateGas({ account: address, to: q.tx.to, data: q.tx.data, value: 0n })
      setStage('Confirm the bridge in your wallet')
      const hash = await wallet.sendTransaction({ account: address, chain: src, to: q.tx.to, data: q.tx.data, value: 0n, gas: (gas * 12n) / 10n, ...gasFields })
      setStage(`Waiting for ${chainLabel(fromId)} to confirm`)
      const receipt = await client.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') throw new Error('The bridge transaction reverted.')
      const t: Tracked = { hash, from: fromId, to: toId, status: { state: 'PENDING' }, startedAt: Date.now() }
      setTracked(t)
      setAmount('')
      void queryClient.invalidateQueries()
      void track(t)
    } catch (e) {
      setFailure(notifyError(e))
    } finally {
      setBusy(false)
      setStage('')
      locked.current = false
    }
  }

  const valid = isConnected && amountRaw !== null && !over && Boolean(quote)
  const etaMin = quote ? Math.max(1, Math.round(quote.durationSeconds / 60)) : 0

  return (
    <section className="glass p-5 sm:p-6" aria-label="LI.FI bridge">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="display text-lg font-semibold">Bridge with LI.FI</h2>
        <StatusChip feature="lifi" />
      </div>
      <p className="mb-4 text-sm" style={{ color: 'var(--muted)' }}>LI.FI finds the fastest route for native USDC. Real funds move between chains, and your wallet signs each step.</p>

      <div className="glass-inner p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs" style={{ color: 'var(--subtle)' }}>From</p>
            {toArc ? (
              <select aria-label="Source chain" value={otherId} disabled={busy} onChange={(e) => setOtherId(Number(e.target.value))} className="glass-inner mt-1 min-h-11 w-full bg-transparent px-3 text-sm font-semibold outline-none">
                {OTHER.map((c) => <option key={c.kit} value={c.chain.id} style={{ background: 'var(--card)' }}>{c.label}</option>)}
              </select>
            ) : (
              <p className="mt-1 flex min-h-11 items-center px-1 text-sm font-semibold">Arc Mainnet</p>
            )}
          </div>
          <button type="button" disabled={busy} onClick={() => { setToArc((v) => !v); setAmount('') }} aria-label="Reverse the direction" className="ghost-btn mt-4 flex size-10 items-center justify-center rounded-full border">
            <ArrowDownUp className="size-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs" style={{ color: 'var(--subtle)' }}>To</p>
            {toArc ? (
              <p className="mt-1 flex min-h-11 items-center px-1 text-sm font-semibold">Arc Mainnet</p>
            ) : (
              <select aria-label="Destination chain" value={otherId} disabled={busy} onChange={(e) => setOtherId(Number(e.target.value))} className="glass-inner mt-1 min-h-11 w-full bg-transparent px-3 text-sm font-semibold outline-none">
                {OTHER.map((c) => <option key={c.kit} value={c.chain.id} style={{ background: 'var(--card)' }}>{c.label}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs" style={{ color: 'var(--subtle)' }}>
          <span>Amount (USDC)</span>
          {bal !== undefined && <span>Balance on {chainLabel(fromId)}: {formatDecimalString(formatUnits(bal, 6), 4)}</span>}
        </div>
        <input
          inputMode="decimal"
          aria-label="USDC amount to bridge"
          value={amount}
          disabled={busy}
          onChange={(e) => AMOUNT_RE.test(e.target.value) && setAmount(e.target.value)}
          placeholder="0.00"
          className="display mt-1 min-h-12 w-full bg-transparent text-3xl font-semibold outline-none"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {['10', '50', '100', 'MAX'].map((p) => (
            <button key={p} type="button" disabled={busy} onClick={() => preset(p)} className="ghost-btn min-h-9 rounded-full border px-3.5 text-xs font-semibold">{p}</button>
          ))}
        </div>
      </div>

      {over && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--danger)' }}>That is more than your USDC balance on {chainLabel(fromId)}.</p>}
      {amountRaw !== null && !over && !current && <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}><Loader2 className="size-4 animate-spin" aria-hidden="true" />Finding a route...</p>}
      {current?.error && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--amber)' }}>{current.error}</p>}

      {quote && (
        <dl className="mt-4 space-y-2 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Route</dt><dd className="text-right">{quote.toolName}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>You receive</dt><dd>{formatDecimalString(formatUnits(quote.toAmount, 6), 6)} USDC</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Minimum received</dt><dd>{formatDecimalString(formatUnits(quote.toAmountMin, 6), 6)} USDC</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Bridge fees</dt><dd>about ${quote.feeUsd.toFixed(3)}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Gas on {chainLabel(fromId)}</dt><dd>about ${quote.gasUsd.toFixed(3)}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Expected time</dt><dd>{quote.durationSeconds < 60 ? 'under a minute' : `about ${etaMin} min`}</dd></div>
        </dl>
      )}
      <div className="mt-3"><DynamicFeeNote /></div>
      {failure && <div className="mt-3"><FailureNotice info={failure} onDismiss={() => setFailure(null)} /></div>}

      {tracked && (
        <div role="status" className="mt-4 rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-hot)' }}>
          <p className="font-semibold">
            {tracked.status.state === 'DONE' ? 'Delivered' : tracked.status.state === 'FAILED' ? 'The route did not complete' : 'Sent. LI.FI is delivering your USDC...'}
          </p>
          <p className="mt-1" style={{ color: 'var(--muted)' }}>
            {tracked.status.state === 'FAILED' ? 'Open the LI.FI tracker for the refund details.' : `Your transfer left ${chainLabel(tracked.from)} and is headed to ${chainLabel(tracked.to)}.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {explorerTx(tracked.from, tracked.hash) && <a className="inline-flex items-center gap-1 underline" style={{ color: 'var(--teal)' }} href={explorerTx(tracked.from, tracked.hash)} target="_blank" rel="noopener noreferrer">Source transaction<ExternalLink className="size-3" aria-hidden="true" /></a>}
            {tracked.status.receivingTx && explorerTx(tracked.to, tracked.status.receivingTx) && <a className="inline-flex items-center gap-1 underline" style={{ color: 'var(--teal)' }} href={explorerTx(tracked.to, tracked.status.receivingTx)} target="_blank" rel="noopener noreferrer">Delivery transaction<ExternalLink className="size-3" aria-hidden="true" /></a>}
            <a className="inline-flex items-center gap-1 underline" style={{ color: 'var(--teal)' }} href={`${LIFI_SCAN}/${tracked.hash}`} target="_blank" rel="noopener noreferrer">LI.FI tracker<ExternalLink className="size-3" aria-hidden="true" /></a>
          </div>
        </div>
      )}

      <div className="mt-5">
        {isConnected ? (
          <button type="button" onClick={() => void bridge()} disabled={!valid || busy} className="cta flex min-h-12 w-full items-center justify-center gap-2 text-base font-semibold disabled:opacity-50">
            {busy ? (<><Loader2 className="size-4 animate-spin" aria-hidden="true" />Confirming...</>) : 'Bridge with LI.FI'}
          </button>
        ) : (
          <ConnectKitButton.Custom>{({ show }) => <button type="button" onClick={show} className="cta flex min-h-12 w-full items-center justify-center text-base font-semibold">Connect Wallet</button>}</ConnectKitButton.Custom>
        )}
        {busy && stage && <p className="mt-2 text-center text-sm" role="status" style={{ color: 'var(--muted)' }}>{stage}</p>}
      </div>
      <p className="mt-3 flex gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Trustora refuses any route that calls an unexpected contract or promises more than you send.
      </p>
    </section>
  )
}
