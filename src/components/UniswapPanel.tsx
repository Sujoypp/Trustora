import { useEffect, useRef, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useSwitchChain, useWalletClient } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, formatUnits, parseGwei, parseUnits, type Address, type Hex, type PublicClient } from 'viem'
import { ArrowDownUp, Info, Loader2, TriangleAlert } from 'lucide-react'
import { arcMainnet } from '@/config'
import { ConnectKitButton } from '@/lib/connectModal'
import { DynamicFeeNote } from '@/components/DynamicFeeNote'
import { FailureNotice } from '@/components/FailureNotice'
import { StatusChip } from '@/components/StatusChip'
import { TxLink } from '@/components/TxLink'
import { TxProgress } from '@/components/TxProgress'
import type { SendPhase } from '@/hooks/useSendPayment'
import { notifyError, type ErrorInfo } from '@/lib/errors'
import { formatDecimalString } from '@/lib/tokenFormat'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/trustora'
import {
  assertWithinBalance, bestQuote, buildSwap, PERMIT2, PERMIT2_DOMAIN, PERMIT2_TYPES, permitNeeded, PRICE_IMPACT_BLOCK, PRICE_IMPACT_WARN,
  SLIPPAGE_DEFAULT_BPS, UNIVERSAL_ROUTER, type Quote,
} from '@/lib/uniswap/arc'
import { uniswapErrorMessage } from '@/lib/uniswap/errors'

// EURC on Arc Mainnet. Verified against the live contract by `bun run test:uniswap`.
const EURC: Address = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'
const TOKENS = { USDC: USDC_ADDRESS, EURC } as const
type TokenId = keyof typeof TOKENS
const SLIPPAGE = [
  { bps: 25, label: '0.25%' },
  { bps: 50, label: '0.5%' },
  { bps: 100, label: '1%' },
] as const
const AMOUNT_RE = /^\d{0,9}(\.\d{0,6})?$/

interface Fresh {
  key: string
  quote?: Quote
  error?: string
}

const routeLabel = (q: Quote) => (q.route.version === 'v3' ? `Uniswap v3 · ${q.route.fee / 10_000}% pool` : `Uniswap v4 · ${q.route.key.fee / 10_000}% pool`)

/** Uniswap swaps on Arc Mainnet: live quote, price-impact gate, Permit2 approval, simulation, then one explicit Swap click. */
export function UniswapPanel() {
  const { address, chainId, isConnected } = useAccount()
  const { switchChainAsync, isPending: switching } = useSwitchChain()
  const client = usePublicClient({ chainId: CHAIN_ID }) as PublicClient | undefined
  const { data: walletClient } = useWalletClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const [from, setFrom] = useState<TokenId>('USDC')
  const to: TokenId = from === 'USDC' ? 'EURC' : 'USDC'
  const [amount, setAmount] = useState('')
  const [slippage, setSlippage] = useState<number>(SLIPPAGE_DEFAULT_BPS)
  const [fresh, setFresh] = useState<Fresh | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [phase, setPhase] = useState<SendPhase>('idle')
  const [txHash, setTxHash] = useState<Hex | null>(null)
  const [failure, setFailure] = useState<ErrorInfo | null>(null)
  const [done, setDone] = useState<{ hash: Hex; out: bigint; token: TokenId } | null>(null)
  const locked = useRef(false)

  const { data: balance } = useReadContract({
    address: TOKENS[from], abi: erc20Abi, functionName: 'balanceOf', args: address ? [address] : undefined, chainId: CHAIN_ID,
    query: { enabled: Boolean(address) },
  })
  const amountRaw = AMOUNT_RE.test(amount) && Number(amount) > 0 ? parseUnits(amount, 6) : null
  const overBalance = amountRaw !== null && balance !== undefined && amountRaw > balance
  const key = `${from}|${amount}`

  // Debounced live quote. It re-runs whenever the pair or the amount changes.
  useEffect(() => {
    if (!client || amountRaw === null || overBalance) return
    const ctx = { cancelled: false }
    const timer = setTimeout(() => {
      const run = async () => {
        try {
          const quote = await bestQuote(client, TOKENS[from], TOKENS[to], 'exactIn', amountRaw)
          if (!ctx.cancelled) setFresh({ key, quote })
        } catch (e) {
          if (!ctx.cancelled) setFresh({ key, error: e instanceof Error && e.message.startsWith('No route') ? 'No route at this size. Try a smaller amount.' : 'Could not get a quote right now. Try again in a moment.' })
        }
      }
      void run()
    }, 450)
    return () => {
      ctx.cancelled = true
      clearTimeout(timer)
    }
  }, [client, amountRaw, overBalance, from, to, key])

  const current = fresh?.key === key ? fresh : null
  const quote = current?.quote
  const impact = quote?.priceImpact ?? 0
  const needsAccept = impact > PRICE_IMPACT_BLOCK
  const busy = phase !== 'idle'
  const slipBps = slippage

  const flip = () => {
    setFrom(to)
    setAmount('')
    setAccepted(false)
    setDone(null)
  }
  const setPreset = (p: string) => {
    if (p === 'MAX') {
      if (balance !== undefined && balance > 0n) setAmount(formatUnits(balance, 6))
      return
    }
    setAmount(p)
  }

  const swap = async () => {
    if (locked.current || !client || !walletClient || !address || amountRaw === null) return
    locked.current = true
    setFailure(null)
    setDone(null)
    setTxHash(null)
    setPhase('preparing')
    try {
      if (chainId !== CHAIN_ID) {
        setPhase('switching')
        await switchChainAsync({ chainId: CHAIN_ID })
      }
      setPhase('preparing')
      await assertWithinBalance(client, TOKENS[from], address, amountRaw)
      const q = await bestQuote(client, TOKENS[from], TOKENS[to], 'exactIn', amountRaw)
      if (q.priceImpact > PRICE_IMPACT_BLOCK && !accepted) throw new Error('Price impact is above 5%. Tick the box to accept the loss, or use a smaller amount.')
      const fees = await client.estimateFeesPerGas()
      const floor = parseGwei('20')
      const maxFeePerGas = fees.maxFeePerGas > floor ? fees.maxFeePerGas : floor
      const maxPriorityFeePerGas = fees.maxPriorityFeePerGas

      const tokenAllowance = await client.readContract({ address: TOKENS[from], abi: erc20Abi, functionName: 'allowance', args: [address, PERMIT2] })
      if (tokenAllowance < amountRaw) {
        setPhase('signing-approval')
        const approveHash = await walletClient.writeContract({
          account: address, chain: arcMainnet, address: TOKENS[from], abi: erc20Abi, functionName: 'approve', args: [PERMIT2, amountRaw], maxFeePerGas, maxPriorityFeePerGas,
        })
        setPhase('confirming-approval')
        await client.waitForTransactionReceipt({ hash: approveHash })
      }

      const now = BigInt((await client.getBlock()).timestamp)
      const permit = await permitNeeded(client, address, TOKENS[from], amountRaw, now)
      setPhase('signing')
      const signature = permit ? await walletClient.signTypedData({ account: address, domain: PERMIT2_DOMAIN, types: PERMIT2_TYPES, primaryType: 'PermitSingle', message: permit }) : undefined
      const tx = buildSwap(q, TOKENS[from], TOKENS[to], address, slipBps, now + 1200n, permit && signature ? { permit, signature } : undefined)
      // Simulate from your address first. A failure here stops before anything is sent.
      await client.call({ account: address, to: tx.to, data: tx.data })
      const gas = await client.estimateGas({ account: address, to: tx.to, data: tx.data })
      const hash = await walletClient.sendTransaction({
        account: address, chain: arcMainnet, to: tx.to, data: tx.data, value: 0n, gas: (gas * 12n) / 10n, maxFeePerGas, maxPriorityFeePerGas,
      })
      setTxHash(hash)
      setPhase('confirming')
      const receipt = await client.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') throw new Error('The swap transaction reverted.')
      setDone({ hash, out: q.amountOut, token: to })
      setAmount('')
      setAccepted(false)
      void queryClient.invalidateQueries()
    } catch (e) {
      const friendly = uniswapErrorMessage(e)
      const info = notifyError(e)
      setFailure(friendly ? { ...info, message: friendly } : info)
    } finally {
      setPhase('idle')
      locked.current = false
    }
  }

  const valid = isConnected && amountRaw !== null && !overBalance && Boolean(quote) && (!needsAccept || accepted)
  const out = quote ? formatDecimalString(formatUnits(quote.amountOut, 6), 6) : null
  const minReceived = quote ? formatDecimalString(formatUnits((quote.amountOut * BigInt(10_000 - slipBps)) / 10_000n, 6), 6) : null

  return (
    <section className="glass p-5 sm:p-6" aria-label="Uniswap swap">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="display text-lg font-semibold">Swap with Uniswap</h2>
        <StatusChip feature="uniswap" />
      </div>
      <p className="mb-4 text-sm" style={{ color: 'var(--muted)' }}>Real funds move on Arc Mainnet. Trustora compares every live Uniswap v3 and v4 pool and shows the best price.</p>

      <div className="glass-inner p-4">
        <div className="flex items-center justify-between text-xs" style={{ color: 'var(--subtle)' }}>
          <span>You pay</span>
          {balance !== undefined && <span>Balance {formatDecimalString(formatUnits(balance, 6), 4)} {from}</span>}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input
            inputMode="decimal"
            aria-label={`Amount of ${from} to swap`}
            value={amount}
            disabled={busy}
            onChange={(e) => {
              if (AMOUNT_RE.test(e.target.value)) {
                setAmount(e.target.value)
                setAccepted(false)
                setDone(null)
              }
            }}
            placeholder="0.00"
            className="display min-h-12 min-w-0 flex-1 bg-transparent text-3xl font-semibold outline-none"
          />
          <span className="rounded-full px-3 py-1.5 text-sm font-semibold" style={{ background: 'var(--w-06)' }}>{from}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {['10', '50', '100', 'MAX'].map((p) => (
            <button key={p} type="button" disabled={busy} onClick={() => setPreset(p)} className="ghost-btn min-h-9 rounded-full border px-3.5 text-xs font-semibold">{p}</button>
          ))}
        </div>
      </div>

      <div className="relative z-10 -my-3 flex justify-center">
        <button type="button" onClick={flip} disabled={busy} aria-label="Swap the direction" className="ghost-btn flex size-10 items-center justify-center rounded-full border" style={{ background: 'var(--card)' }}>
          <ArrowDownUp className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="glass-inner p-4">
        <div className="text-xs" style={{ color: 'var(--subtle)' }}>You receive (estimated)</div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="display min-h-12 text-3xl font-semibold leading-[3rem]" style={{ color: out ? 'var(--ink)' : 'var(--subtle)' }}>{out ?? '0.00'}</p>
          <span className="rounded-full px-3 py-1.5 text-sm font-semibold" style={{ background: 'var(--w-06)' }}>{to}</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Slippage tolerance">
        <span className="text-xs" style={{ color: 'var(--subtle)' }}>Slippage</span>
        {SLIPPAGE.map((s) => (
          <button key={s.bps} type="button" role="radio" aria-checked={slippage === s.bps} onClick={() => setSlippage(s.bps)} className="ghost-btn min-h-9 rounded-full border px-3 text-xs font-semibold" style={{ borderColor: slippage === s.bps ? 'var(--border-hot)' : undefined, color: slippage === s.bps ? 'var(--ink)' : undefined }}>
            {s.label}
          </button>
        ))}
      </div>

      {overBalance && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--danger)' }}>That is more than your {from} balance.</p>}
      {amountRaw !== null && !overBalance && !current && <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}><Loader2 className="size-4 animate-spin" aria-hidden="true" />Finding the best pool...</p>}
      {current?.error && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--amber)' }}>{current.error}</p>}

      {quote && (
        <dl className="mt-4 space-y-2 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Route</dt><dd className="text-right">{routeLabel(quote)}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Pool fee</dt><dd>{(quote.route.feeFraction * 100).toFixed(2)}%</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Price impact</dt><dd style={{ color: impact > PRICE_IMPACT_WARN ? 'var(--amber)' : undefined }}>{(impact * 100).toFixed(2)}%</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Minimum received</dt><dd>{minReceived} {to}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Quote valid for</dt><dd>20 minutes</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Network fee</dt><dd className="text-right">Paid in USDC, shown in your wallet</dd></div>
        </dl>
      )}
      {quote && impact > PRICE_IMPACT_WARN && (
        <div role="alert" className="mt-3 flex gap-2 rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--amber)', color: 'var(--amber)' }}>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p>{impact > PRICE_IMPACT_BLOCK ? 'This swap would move the price a lot.' : 'This swap moves the price by more than 1%.'} A smaller amount gets a better rate.</p>
            {needsAccept && (
              <label className="mt-2 flex items-center gap-2 font-medium">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                I accept a loss of about {(impact * 100).toFixed(1)}%
              </label>
            )}
          </div>
        </div>
      )}
      <div className="mt-3"><DynamicFeeNote /></div>
      {failure && <div className="mt-3"><FailureNotice info={failure} onDismiss={() => setFailure(null)} /></div>}
      {done && (
        <div role="status" className="mt-3 rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-hot)' }}>
          Swap confirmed. You received about {formatDecimalString(formatUnits(done.out, 6), 6)} {done.token}. <TxLink hash={done.hash} />
        </div>
      )}

      <div className="mt-5">
        {isConnected ? (
          <button type="button" onClick={() => void swap()} disabled={!valid || busy || switching} className="cta flex min-h-12 w-full items-center justify-center gap-2 text-base font-semibold disabled:opacity-50">
            {busy ? (<><Loader2 className="size-4 animate-spin" aria-hidden="true" />Confirming...</>) : 'Swap on Uniswap'}
          </button>
        ) : (
          <ConnectKitButton.Custom>{({ show }) => <button type="button" onClick={show} className="cta flex min-h-12 w-full items-center justify-center text-base font-semibold">Connect Wallet</button>}</ConnectKitButton.Custom>
        )}
      </div>
      <p className="mt-3 flex gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Swaps use Uniswap's Universal Router {UNIVERSAL_ROUTER.slice(0, 6)}...{UNIVERSAL_ROUTER.slice(-4)} with Permit2. Your wallet signs every step.
      </p>
      <TxProgress phase={phase} txHash={txHash} title="Swapping on Uniswap" />
    </section>
  )
}
