import { useCallback, useMemo } from 'react'
import { parseUnits, type Address, type Hex } from 'viem'
import { useLocalStore } from '@/lib/localStore'
import type { Payment } from '@/lib/trustora'

/** One Circle Gateway action, kept on this device so it can appear in Transaction History with a receipt. */
export interface GatewayLogEntry {
  hash: string
  kind: 'deposit' | 'settle'
  /** Decimal USDC amount, for example "12.5". */
  amount: string
  /** Name of the chain the deposit came from, or the Gateway chain the settlement was drawn from. */
  chain: string
  to?: string
  /** Unix seconds. */
  at: number
  url?: string
}

const MAX_ENTRIES = 200
const HASH_RE = /^0x[0-9a-fA-F]{64}$/
const EMPTY: GatewayLogEntry[] = []

export const parseGatewayLog = (raw: string): GatewayLogEntry[] => {
  try {
    const v: unknown = JSON.parse(raw)
    if (!Array.isArray(v)) return EMPTY
    const out: GatewayLogEntry[] = []
    for (const item of v as unknown[]) {
      const e = item as Partial<GatewayLogEntry> | null
      if (e && typeof e.hash === 'string' && HASH_RE.test(e.hash) && (e.kind === 'deposit' || e.kind === 'settle') && typeof e.amount === 'string' && typeof e.at === 'number') out.push(e as GatewayLogEntry)
    }
    return out
  } catch {
    return EMPTY
  }
}

/** Gateway deposits and settlements for the connected wallet, shaped like history rows. */
export function useGatewayLog(owner: Address | undefined) {
  const [entries, setEntries] = useLocalStore(owner ? `trustora:gateway-log:${owner.toLowerCase()}` : null, parseGatewayLog, EMPTY)

  const add = useCallback(
    (entry: GatewayLogEntry) => {
      if (!HASH_RE.test(entry.hash) || entries.some((e) => e.hash === entry.hash && e.kind === entry.kind)) return
      setEntries([entry, ...entries].slice(0, MAX_ENTRIES))
    },
    [entries, setEntries],
  )

  const payments = useMemo<Payment[]>(() => (owner ? entries.map((e) => gatewayEntryToPayment(e, owner)) : []), [entries, owner])

  return { payments, add }
}

/** A Gateway action shaped like a history row, so it lists and opens as a receipt like any other payment. */
export function gatewayEntryToPayment(e: GatewayLogEntry, owner: Address): Payment {
  return {
    id: `gw-${e.kind}-${e.hash}`,
    txHash: e.hash as Hex,
    blockNumber: 0n,
    logIndex: 0,
    sender: owner,
    recipient: (e.to && /^0x[0-9a-fA-F]{40}$/.test(e.to) ? e.to : owner) as Address,
    direction: e.kind === 'deposit' ? 'sent' : 'received',
    rail: 'erc20',
    amountRaw: parseUnits(e.amount, 6),
    note: '',
    timestamp: e.at,
    status: 'confirmed',
    label: e.kind === 'deposit' ? `Gateway deposit from ${e.chain}` : `Gateway settlement from ${e.chain} to Arc`,
    explorerUrl: e.url,
  }
}
