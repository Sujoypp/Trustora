import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { isAddress, parseUnits } from 'viem'
import { EscrowGate } from '@/components/EscrowGate'
import { PageHeader } from '@/components/PageHeader'
import { useEscrowTx } from '@/hooks/useEscrowTx'
import { useApp } from '@/lib/appContext'
import { ConnectKitButton } from '@/lib/connectModal'
import { MAX_DESCRIPTION_BYTES, MAX_MILESTONES, MAX_TITLE_BYTES } from '@/lib/escrow'
import { formatUsdc } from '@/lib/format'
import { navigate } from '@/lib/router'
import { useNowSeconds } from '@/lib/useNow'

interface Row {
  description: string
  amount: string
  due: string
}

const AMOUNT = /^\d{0,9}(\.\d{0,6})?$/
const bytes = (s: string) => new TextEncoder().encode(s).length
const muted = { color: 'var(--muted)' } as const
const empty = (): Row => ({ description: '', amount: '', due: '' })

/** End of the chosen local day, in unix seconds. */
function endOfDay(date: string): number {
  const d = new Date(`${date}T23:59:59`)
  return Number.isNaN(d.getTime()) ? 0 : Math.floor(d.getTime() / 1000)
}

function parseUsdc(value: string): bigint | null {
  if (!value || !AMOUNT.test(value)) return null
  try {
    const raw = parseUnits(value, 6)
    return raw > 0n ? raw : null
  } catch {
    return null
  }
}

function CreateDealForm() {
  const app = useApp()
  const tx = useEscrowTx()
  const now = useNowSeconds()
  const [seller, setSeller] = useState('')
  const [title, setTitle] = useState('')
  const [rows, setRows] = useState<Row[]>([empty()])
  const today = new Date(now * 1000).toISOString().slice(0, 10)

  const patch = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const amounts = rows.map((r) => parseUsdc(r.amount))
  const dues = rows.map((r) => endOfDay(r.due))
  const total = amounts.reduce<bigint>((s, a) => s + (a ?? 0n), 0n)
  const balance = app.balance?.raw ?? 0n

  const problems: string[] = []
  if (!isAddress(seller)) problems.push('Enter the seller\'s wallet address.')
  else if (seller.toLowerCase() === app.address?.toLowerCase()) problems.push('The seller must be a different wallet from yours.')
  if (!title.trim()) problems.push('Give the deal a title.')
  else if (bytes(title) > MAX_TITLE_BYTES) problems.push(`The title is too long (${MAX_TITLE_BYTES} bytes at most).`)
  rows.forEach((r, i) => {
    const n = i + 1
    if (!r.description.trim()) problems.push(`Describe milestone ${n}.`)
    else if (bytes(r.description) > MAX_DESCRIPTION_BYTES) problems.push(`Milestone ${n}'s description is too long (${MAX_DESCRIPTION_BYTES} bytes at most).`)
    if (amounts[i] === null) problems.push(`Enter an amount greater than 0 for milestone ${n} (up to 6 decimals).`)
    if (!r.due) problems.push(`Pick a deadline for milestone ${n}.`)
    else if (dues[i] <= now) problems.push(`Milestone ${n}'s deadline must be in the future.`)
  })
  if (total > balance) problems.push(`You need ${formatUsdc(total)} USDC to fund this deal but your wallet has ${formatUsdc(balance)} USDC.`)
  const valid = problems.length === 0

  async function create() {
    if (!valid || tx.busy || !isAddress(seller)) return
    const receipt = await tx.run({
      functionName: 'createDeal',
      args: [seller, title.trim(), rows.map((r) => r.description.trim()), amounts, dues.map((d) => BigInt(d))],
      approveAmount: total,
      title: 'Creating and funding your deal',
      success: 'Deal created and funded',
    })
    if (receipt) navigate('/deals')
  }

  if (!app.isConnected) {
    return (
      <div className="glass flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm" style={muted}>Connect your wallet to create a deal.</p>
        <ConnectKitButton.Custom>
          {({ show }) => (
            <button type="button" onClick={show} className="cta px-6 text-sm">
              Connect Wallet
            </button>
          )}
        </ConnectKitButton.Custom>
      </div>
    )
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      {tx.progress}
      <form
        className="glass space-y-6 p-5 sm:p-8"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="eyebrow">Seller wallet</span>
            <input value={seller} onChange={(e) => setSeller(e.target.value.trim())} placeholder="0x..." inputMode="text" autoComplete="off" spellCheck={false} className="glass-inner mono mt-2 min-h-11 w-full bg-transparent px-3 text-sm outline-none" />
          </label>
          <label className="block">
            <span className="eyebrow">Deal title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Website redesign" className="glass-inner mt-2 min-h-11 w-full bg-transparent px-3 text-sm outline-none" />
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <h2 className="display text-lg font-semibold">Milestones</h2>
            <button type="button" disabled={rows.length >= MAX_MILESTONES} onClick={() => setRows((r) => [...r, empty()])} className="ghost-btn flex min-h-10 items-center gap-1.5 border px-3 text-sm font-semibold">
              <Plus className="size-4" aria-hidden="true" /> Add milestone
            </button>
          </div>
          <ul className="mt-4 space-y-4">
            {rows.map((r, i) => (
              <li key={i} className="glass-inner space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Milestone {i + 1}</p>
                  {rows.length > 1 && (
                    <button type="button" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label={`Remove milestone ${i + 1}`} className="flex size-9 items-center justify-center rounded-lg" style={{ color: 'var(--subtle)' }}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <input value={r.description} onChange={(e) => patch(i, { description: e.target.value })} placeholder="What will be delivered" aria-label={`Milestone ${i + 1} description`} className="glass-inner min-h-11 w-full bg-transparent px-3 text-sm outline-none" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex min-h-11 items-center gap-2 glass-inner px-3">
                    <input value={r.amount} onChange={(e) => AMOUNT.test(e.target.value) && patch(i, { amount: e.target.value })} inputMode="decimal" placeholder="0.00" aria-label={`Milestone ${i + 1} amount in USDC`} className="min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none" />
                    <span className="text-xs font-semibold" style={muted}>USDC</span>
                  </label>
                  <input type="date" min={today} value={r.due} onChange={(e) => patch(i, { due: e.target.value })} aria-label={`Milestone ${i + 1} deadline`} className="glass-inner min-h-11 w-full bg-transparent px-3 text-sm outline-none" />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-inner flex items-center justify-between p-4">
          <span className="text-sm" style={muted}>Total to lock</span>
          <span className="display text-xl font-semibold tabular-nums">{formatUsdc(total)} USDC</span>
        </div>

        {problems.length > 0 && (
          <ul className="space-y-1 text-xs" style={{ color: 'var(--amber)' }} role="status">
            {problems.slice(0, 4).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        <button type="submit" disabled={!valid || tx.busy} className="cta w-full text-base">
          {tx.busy ? 'Confirming...' : `Fund and create deal${valid ? ` (${formatUsdc(total)} USDC)` : ''}`}
        </button>
        <p className="text-xs" style={{ color: 'var(--subtle)' }}>
          You sign one transaction to allow USDC and one to create the deal. The funds move into the escrow contract at once.
        </p>
      </form>

      <aside className="space-y-4" aria-label="How escrow works">
        <div className="glass space-y-3 p-5">
          <h2 className="display text-lg font-semibold">How Smart Escrow V1 works</h2>
          <ol className="space-y-2.5 text-sm" style={{ color: 'var(--ink-2)' }}>
            <li><strong>1. You fund.</strong> The full amount is locked in the contract.</li>
            <li><strong>2. The seller accepts</strong> (or declines for a full refund).</li>
            <li><strong>3. The seller delivers</strong> each milestone with a link.</li>
            <li><strong>4. You release.</strong> Only you can release payment.</li>
          </ol>
        </div>
        <div className="glass space-y-2 p-5 text-sm" style={muted}>
          <p className="font-semibold" style={{ color: 'var(--ink)' }}>Know the limits</p>
          <p>You can request a refund, and the seller can approve it at any time. If the seller never delivers, you can reclaim a milestone 7 days after its deadline.</p>
          <p>Version 1 has no arbiter and no automatic release. Delivered work stays locked until you release it or the seller refunds you.</p>
        </div>
      </aside>
    </div>
  )
}

export function EscrowPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader />
      <EscrowGate>
        <CreateDealForm />
      </EscrowGate>
    </div>
  )
}
