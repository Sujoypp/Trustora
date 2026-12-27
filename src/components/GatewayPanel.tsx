import { useEffect, useRef, useState } from 'react'
import { useAccount } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { ConnectKitButton } from '@/lib/connectModal'
import { formatUnits, isAddress, parseUnits } from 'viem'
import { Check, ExternalLink, Info, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { DynamicFeeNote } from '@/components/DynamicFeeNote'
import { FailureNotice } from '@/components/FailureNotice'
import { useChainUsdc } from '@/hooks/useChainBalances'
import { useGatewayBalances } from '@/hooks/useGatewayBalances'
import { useGatewayLog } from '@/lib/gatewayLog'
import { BRIDGE_CHAINS, createWalletAdapter, getKit, type BridgeChainName } from '@/lib/circleKit'
import { notifyError, type ErrorInfo } from '@/lib/errors'
import { shortAddress } from '@/lib/format'
import { formatDecimalString } from '@/lib/tokenFormat'
import { NETWORK_NAME } from '@/lib/trustora'

const AMOUNT_RE = /^\d{0,9}(\.\d{0,6})?$/
const labelOf = (name: string) => BRIDGE_CHAINS.find((c) => c.kit === name)?.label ?? name.replace(/_/g, ' ')
const chainOf = (name: string) => BRIDGE_CHAINS.find((c) => c.kit === name)

const FEE_LABEL: Record<string, string> = { provider: 'Circle Gateway fee', gasFee: 'Network fee', kit: 'App fee', forwarder: 'Forwarding fee' }
const feeLabel = (type: string) => FEE_LABEL[type] ?? type.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, (c) => c.toUpperCase())

interface Quote {
  key: string
  fees?: { label: string; value: string; numeric: number }[]
  error?: string
}

interface Done {
  kind: 'deposit' | 'settle'
  hash?: string
  url?: string
  detail: string
}

/** Circle Gateway: one USDC balance across chains, with deposits into it and instant settlement onto Arc Mainnet. */
export function GatewayPanel() {
  const { address, connector, isConnected } = useAccount()
  const queryClient = useQueryClient()
  const balances = useGatewayBalances(address)
  const gatewayLog = useGatewayLog(address)
  const [mode, setMode] = useState<'settle' | 'deposit'>('settle')
  const [depChain, setDepChain] = useState<BridgeChainName>('Ethereum')
  const [depAmount, setDepAmount] = useState('')
  const [srcChain, setSrcChain] = useState('')
  const [amount, setAmount] = useState('')
  const [custom, setCustom] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<'preparing' | 'wallet' | 'settling'>('preparing')
  const [failure, setFailure] = useState<ErrorInfo | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const locked = useRef(false)

  const rows = balances.data?.rows ?? []
  const CORE = ['Arc', 'Ethereum', 'Base', 'Arbitrum']
  const listed = [...CORE.map((c) => ({ chain: c, amount: rows.find((r) => r.chain === c)?.amount ?? '0' })), ...rows.filter((r) => !CORE.includes(r.chain))]
  const settleRows = rows.filter((r) => r.chain !== 'Arc')
  const src = settleRows.find((r) => r.chain === srcChain) ?? settleRows[0]
  const srcName = src?.chain ?? ''
  const srcBalance = src ? parseUnits(src.amount, 6) : 0n
  const target = (custom ? recipient.trim() : address)
  const targetOk = Boolean(target && isAddress(target))
  const amountOk = AMOUNT_RE.test(amount) && Number(amount) > 0
  const amountRaw = amountOk ? parseUnits(amount, 6) : 0n

  const dep = BRIDGE_CHAINS.find((c) => c.kit === depChain)!
  const walletOnDep = useChainUsdc(address, dep.chain.id)
  const depOk = AMOUNT_RE.test(depAmount) && Number(depAmount) > 0
  const depRaw = depOk ? parseUnits(depAmount, 6) : 0n
  const depTooMuch = depOk && walletOnDep.data != null && depRaw > walletOnDep.data

  const key = `${address}|${srcName}|${amount}|${target}`
  const ready = mode === 'settle' && isConnected && Boolean(src) && amountOk && targetOk && amountRaw <= srcBalance && Boolean(connector)
  useEffect(() => {
    if (!ready || !connector) return
    const ctx = { cancelled: false }
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [kit, adapter] = await Promise.all([getKit(), createWalletAdapter(connector)])
          const est = await kit.unifiedBalance.estimateSpend({
            from: { adapter, allocations: { amount, chain: srcName as never } },
            to: { chain: 'Arc', recipientAddress: target as string, useForwarder: true },
            amount,
          })
          if (ctx.cancelled) return
          const fees = est.fees.map((f) => ({ label: feeLabel(String(f.type)), value: `${formatDecimalString(String(f.amount), 6)} ${String(f.token)}`, numeric: Number(f.amount) || 0 }))
          setQuote({ key, fees })
        } catch (e) {
          if (!ctx.cancelled) setQuote({ key, error: e instanceof Error ? e.message : 'No fee estimate is available right now.' })
        }
      })()
    }, 400)
    return () => {
      ctx.cancelled = true
      clearTimeout(timer)
    }
  }, [ready, key, connector, amount, srcName, target])

  const current = quote?.key === key ? quote : null
  const feeTotal = current?.fees?.reduce((sum, f) => sum + f.numeric, 0) ?? 0
  const coversFees = current?.fees ? Number(amount) + feeTotal <= Number(src?.amount ?? 0) + 1e-9 : true
  const settleProblems: string[] = []
  if (amountOk && src && amountRaw > srcBalance) settleProblems.push(`That is more than your ${formatDecimalString(src.amount, 6)} USDC on ${labelOf(srcName)}.`)
  if (custom && recipient && !targetOk) settleProblems.push('Enter a valid wallet address.')
  if (current?.fees && !coversFees) settleProblems.push('The balance on this chain does not cover the amount plus fees. Try a smaller amount.')
  const canSettle = ready && Boolean(current?.fees) && settleProblems.length === 0 && !busy

  async function run(kind: 'deposit' | 'settle') {
    if (!connector || !address || locked.current) return
    // Lock instantly so a second click cannot start a second transfer.
    locked.current = true
    setBusy(true)
    setStage('preparing')
    setFailure(null)
    setDone(null)
    try {
      const kit = await getKit()
      if (kind === 'deposit') {
        const adapter = await createWalletAdapter(connector, dep.chain)
        setStage('wallet')
        const res = await kit.unifiedBalance.deposit({ from: { adapter, chain: depChain }, amount: depAmount })
        gatewayLog.add({ hash: String(res.txHash), kind: 'deposit', amount: depAmount, chain: labelOf(depChain), at: Math.floor(Date.now() / 1000), url: res.explorerUrl })
        setDone({ kind, hash: res.txHash, url: res.explorerUrl, detail: `${depAmount} USDC deposited from ${labelOf(depChain)} into your Gateway balance.` })
        setDepAmount('')
      } else {
        const adapter = await createWalletAdapter(connector, chainOf(srcName)?.chain)
        setStage('wallet')
        const res = await kit.unifiedBalance.spend({
          from: { adapter, allocations: { amount, chain: srcName as never } },
          to: { chain: 'Arc', recipientAddress: target as string, useForwarder: true },
          amount,
        })
        setStage('settling')
        gatewayLog.add({ hash: String(res.txHash), kind: 'settle', amount, chain: labelOf(srcName), to: target, at: Math.floor(Date.now() / 1000), url: res.explorerUrl })
        setDone({ kind, hash: res.txHash, url: res.explorerUrl, detail: `${amount} USDC settled on ${NETWORK_NAME} for ${shortAddress(target as string)}.` })
        setAmount('')
        setQuote(null)
      }
      void queryClient.invalidateQueries()
    } catch (e) {
      setFailure(notifyError(e))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  const connectBtn = (
    <ConnectKitButton.Custom>
      {({ show }) => (
        <button type="button" onClick={show} className="cta min-h-12 w-full text-base font-semibold">
          Connect wallet to use Gateway
        </button>
      )}
    </ConnectKitButton.Custom>
  )

  return (
    <section className="glass space-y-5 p-5 sm:p-6" aria-labelledby="gateway-title">
      <div>
        <h2 id="gateway-title" className="eyebrow">
          Unified USDC balance
        </h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          Circle Gateway keeps one USDC balance across chains. Deposit once, then settle it onto {NETWORK_NAME} when you need it. It stays in your control: you sign every step.
        </p>
      </div>

      <div className="glass-inner p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Gateway balance</p>
          <button type="button" onClick={() => void balances.refetch()} disabled={!isConnected || balances.isFetching} className="ghost-btn flex min-h-8 items-center gap-1.5 border px-2.5 text-xs font-medium" style={{ borderColor: 'var(--border)' }}>
            <RefreshCw className={`size-3.5 ${balances.isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
        {!isConnected ? (
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to see your unified balance.</p>
        ) : balances.isPending ? (
          <span className="shimmer mt-3 block h-9 w-44 rounded-lg" />
        ) : balances.isError ? (
          <p className="mt-2 text-sm" style={{ color: 'var(--amber)' }}>Circle Gateway did not answer. Try Refresh in a moment.</p>
        ) : (
          <>
            <p className="display mt-2 text-3xl font-medium tabular-nums">{formatDecimalString(balances.data.total, 6)} <span className="text-base" style={{ color: 'var(--muted)' }}>USDC</span></p>
            <p className="eyebrow mt-4">By chain</p>
            <ul className="mt-2 space-y-1.5">
              {listed.map((r) => {
                const total = Number(balances.data.total) || 0
                const share = total > 0 ? Math.min(100, (Number(r.amount) / total) * 100) : 0
                const selectable = r.chain !== 'Arc' && Number(r.amount) > 0
                return (
                  <li key={r.chain}>
                    <button
                      type="button"
                      disabled={!selectable || busy}
                      onClick={() => {
                        setSrcChain(r.chain)
                        setMode('settle')
                        setQuote(null)
                      }}
                      className="w-full rounded-lg px-2 py-1.5 text-left transition-colors duration-150 enabled:hover:bg-[var(--w-10)] disabled:cursor-default"
                      aria-label={selectable ? `Settle from ${labelOf(r.chain)}` : undefined}
                    >
                      <span className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex items-center gap-2" style={{ color: r.chain === 'Arc' || srcName === r.chain ? 'var(--ink)' : 'var(--muted)' }}>
                          {labelOf(r.chain)}
                          {r.chain === 'Arc' && <span className="chip chip-ok">Destination</span>}
                          {mode === 'settle' && selectable && srcName === r.chain && <span className="chip chip-info">Selected</span>}
                        </span>
                        <span className="font-medium tabular-nums">{formatDecimalString(r.amount, 6)} USDC</span>
                      </span>
                      <span className="mt-1.5 block h-1 overflow-hidden rounded-full" style={{ background: 'var(--w-06)' }}>
                        <span className="block h-full rounded-full" style={{ width: `${share}%`, background: r.chain === 'Arc' ? 'var(--emerald)' : 'var(--cyan)' }} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {rows.length === 0 && <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Nothing deposited yet. Use Deposit to add USDC from a supported chain.</p>}
          </>
        )}
      </div>

      <div role="tablist" aria-label="Gateway action" className="glass-inner grid grid-cols-2 rounded-full p-1">
        {(['settle', 'deposit'] as const).map((id) => (
          <button key={id} role="tab" aria-selected={mode === id} type="button" disabled={busy} onClick={() => setMode(id)} className="min-h-10 rounded-full text-sm font-semibold transition-colors duration-150" style={{ background: mode === id ? 'rgba(61,220,151,0.16)' : 'transparent', color: mode === id ? 'var(--ink)' : 'var(--muted)' }}>
            {id === 'settle' ? `Settle on ${NETWORK_NAME}` : 'Deposit'}
          </button>
        ))}
      </div>

      {done && (
        <div className="rounded-xl border p-3 text-sm" style={{ borderColor: 'rgba(61,220,151,0.3)', background: 'rgba(61,220,151,0.08)' }} role="status">
          <p className="flex items-center gap-2 font-semibold" style={{ color: 'var(--emerald)' }}>
            <Check className="size-4" aria-hidden="true" />
            {done.kind === 'deposit' ? 'Deposit confirmed' : 'Settlement submitted'}
          </p>
          <p className="mt-1" style={{ color: 'var(--ink-2)' }}>{done.detail}</p>
          {done.url && (
            <a href={done.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2" style={{ color: 'var(--cyan)' }}>
              View on the explorer <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {mode === 'deposit' ? (
        <div className="space-y-4">
          <div className="glass-inner p-5">
            <label className="eyebrow" htmlFor="gw-dep-chain">Deposit from</label>
            <select id="gw-dep-chain" value={depChain} disabled={busy} onChange={(e) => setDepChain(e.target.value as BridgeChainName)} className="mt-2 w-full bg-transparent text-base font-medium outline-none">
              {BRIDGE_CHAINS.map((c) => (
                <option key={c.kit} value={c.kit} className="bg-[var(--card)]">{c.label}</option>
              ))}
            </select>
            <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              In your wallet: {isConnected ? (walletOnDep.data != null ? `${formatDecimalString(String(Number(walletOnDep.data) / 1e6), 6)} USDC` : 'checking...') : 'connect a wallet'}
            </p>
          </div>
          <div className="glass-inner p-5">
            <label className="eyebrow" htmlFor="gw-dep-amount">Amount</label>
            <div className="mt-2 flex items-center gap-3">
              <input id="gw-dep-amount" inputMode="decimal" placeholder="0.00" value={depAmount} disabled={busy} onChange={(e) => AMOUNT_RE.test(e.target.value) && setDepAmount(e.target.value)} className="display w-full bg-transparent text-3xl font-semibold tabular-nums outline-none placeholder:text-[var(--subtle)]" />
              <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>USDC</span>
            </div>
          </div>
          {depTooMuch && <p className="text-sm" style={{ color: 'var(--danger)' }}>That is more than the USDC in your wallet on {labelOf(depChain)}.</p>}
          <p className="flex gap-2 text-xs" style={{ color: 'var(--muted)' }}>
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Your wallet switches to {labelOf(depChain)} and asks you to sign. Gas on {labelOf(depChain)} is paid in that chain&apos;s own token, and the exact amount shows in your wallet before you confirm.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="glass-inner p-5">
            <label className="eyebrow" htmlFor="gw-src">Settle from</label>
            {settleRows.length === 0 ? (
              <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Deposit USDC on another chain first. Chains where you hold a Gateway balance appear here.</p>
            ) : (
              <select id="gw-src" value={srcName} disabled={busy} onChange={(e) => { setSrcChain(e.target.value); setQuote(null) }} className="mt-2 w-full bg-transparent text-base font-medium outline-none">
                {settleRows.map((r) => (
                  <option key={r.chain} value={r.chain} className="bg-[var(--card)]">{labelOf(r.chain)} · {formatDecimalString(r.amount, 6)} USDC</option>
                ))}
              </select>
            )}
          </div>
          <div className="glass-inner p-5">
            <label className="eyebrow" htmlFor="gw-amount">Amount to settle on {NETWORK_NAME}</label>
            <div className="mt-2 flex items-center gap-3">
              <input id="gw-amount" inputMode="decimal" placeholder="0.00" value={amount} disabled={busy || settleRows.length === 0} onChange={(e) => AMOUNT_RE.test(e.target.value) && setAmount(e.target.value)} className="display w-full bg-transparent text-3xl font-semibold tabular-nums outline-none placeholder:text-[var(--subtle)]" />
              <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>USDC</span>
            </div>
            {src && (
              <div className="mt-2 flex flex-wrap gap-2">
                {(['25%', '50%', 'MAX'] as const).map((p) => (
                  <button key={p} type="button" disabled={busy} onClick={() => setAmount(p === 'MAX' ? src.amount : formatUnits((srcBalance * BigInt(parseInt(p, 10))) / 100n, 6))} className="ghost-btn min-h-8 border px-3 text-xs font-semibold" style={{ borderColor: 'var(--border)' }}>
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="glass-inner p-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span style={{ color: 'var(--muted)' }}>Deliver to</span>
              <button type="button" disabled={busy} onClick={() => setCustom((v) => !v)} className="text-xs font-medium underline underline-offset-2" style={{ color: 'var(--cyan)' }}>
                {custom ? 'Use my wallet' : 'Use another address'}
              </button>
            </div>
            {custom ? (
              <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="0x..." spellCheck={false} className="mono mt-2 w-full bg-transparent text-sm outline-none placeholder:text-[var(--subtle)]" />
            ) : (
              <p className="mono mt-1 break-all">{address ?? 'Connect a wallet'}</p>
            )}
          </div>

          <dl className="space-y-2 text-sm" aria-live="polite">
            <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Settles on</dt><dd className="font-medium">{NETWORK_NAME}</dd></div>
            <div className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>Net received on Arc</dt><dd className="font-medium tabular-nums">{amountOk ? `${formatDecimalString(amount, 6)} USDC` : '--'}</dd></div>
            {current?.fees?.map((f) => (
              <div key={f.label} className="flex justify-between gap-3"><dt style={{ color: 'var(--muted)' }}>{f.label}</dt><dd className="tabular-nums">{f.value}</dd></div>
            ))}
            {current?.fees && (
              <div className="flex justify-between gap-3 border-t pt-2 font-semibold" style={{ borderColor: 'var(--border)' }}>
                <dt>Total from your Gateway balance</dt>
                <dd className="tabular-nums">{formatDecimalString((Number(amount) + feeTotal).toFixed(6), 6)} USDC</dd>
              </div>
            )}
            {ready && !current && <div className="flex items-center gap-2" style={{ color: 'var(--muted)' }}><Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Estimating fees...</div>}
            {current?.error && <p style={{ color: 'var(--amber)' }}>{current.error}</p>}
          </dl>
          <DynamicFeeNote />
          {settleProblems.map((p) => (
            <p key={p} className="flex gap-2 text-sm" style={{ color: 'var(--danger)' }}>
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {p}
            </p>
          ))}
        </div>
      )}

      <FailureNotice info={failure} onDismiss={() => setFailure(null)} />

      <div className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
        This moves real USDC on mainnet. Start with a small amount, because transfers cannot be reversed. {(mode === 'deposit' ? Number(depAmount) : Number(amount)) > 100 && <strong style={{ color: 'var(--amber)' }}>You are moving more than 100 USDC. Double-check the chain and address.</strong>}
      </div>

      {!isConnected ? (
        connectBtn
      ) : mode === 'deposit' ? (
        <button type="button" onClick={() => void run('deposit')} disabled={!depOk || depTooMuch || busy} className="cta min-h-12 w-full text-base font-semibold">
          {busy ? <span className="inline-flex items-center justify-center gap-2"><Loader2 className="size-5 animate-spin" aria-hidden="true" />Confirming...</span> : depOk ? `Deposit ${depAmount} USDC` : 'Enter an amount'}
        </button>
      ) : (
        <button type="button" onClick={() => void run('settle')} disabled={!canSettle} className="cta min-h-12 w-full text-base font-semibold">
          {busy ? <span className="inline-flex items-center justify-center gap-2"><Loader2 className="size-5 animate-spin" aria-hidden="true" />Confirming...</span> : canSettle ? `Settle ${amount} USDC on ${NETWORK_NAME}` : settleRows.length === 0 ? 'Deposit USDC first' : 'Enter an amount'}
        </button>
      )}
      {busy && (
        <p className="text-center text-xs" style={{ color: 'var(--muted)' }} role="status">
          {stage === 'preparing' ? 'Preparing your transfer...' : stage === 'wallet' ? 'Confirm in your wallet. Circle then completes the transfer.' : 'Circle is settling the transfer on Arc Mainnet.'}
        </p>
      )}
    </section>
  )
}

