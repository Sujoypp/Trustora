import type { Address, Hex } from 'viem'
import { getChain, getUsdc } from '@/onchain-facts'

/** LI.FI routes USDC between Arc Mainnet and other chains. The API works without a key; a key only raises the rate limit. */
export const LIFI_API = 'https://li.quest/v1'
export const LIFI_SCAN = 'https://scan.li.fi/tx'

export const LIFI_CHAINS = [
  { id: 5042, label: 'Arc Mainnet' },
  { id: 1, label: 'Ethereum' },
  { id: 8453, label: 'Base' },
  { id: 42161, label: 'Arbitrum' },
  { id: 10, label: 'Optimism' },
  { id: 137, label: 'Polygon' },
  { id: 43114, label: 'Avalanche' },
] as const

/**
 * The only contracts a LI.FI quote may ask your wallet to call. A quote whose destination is anything else is refused,
 * so a tampered response can never send your funds somewhere unexpected.
 */
const LIFI_DIAMOND_MAIN: Address = '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE'
const LIFI_DIAMOND_ARC: Address = '0xA4072583658Fae592A3506A42431cb6316a8d40b'
export const lifiDiamondFor = (chainId: number): Address => (chainId === 5042 ? LIFI_DIAMOND_ARC : LIFI_DIAMOND_MAIN)

export interface LifiQuote {
  tool: string
  toolName: string
  fromChainId: number
  toChainId: number
  fromAmount: bigint
  toAmount: bigint
  toAmountMin: bigint
  /** Seconds LI.FI expects the whole route to take. */
  durationSeconds: number
  feeUsd: number
  gasUsd: number
  approvalAddress: Address
  tx: { to: Address; data: Hex; value: bigint; chainId: number; gasLimit?: bigint }
}

export class LifiError extends Error {}

const headers = (): Record<string, string> => {
  const key = import.meta.env.VITE_LIFI_API_KEY as string | undefined
  return key ? { 'x-lifi-api-key': key } : {}
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { headers: headers(), signal })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = (body as { message?: string } | null)?.message
    throw new LifiError(response.status === 429 ? 'LI.FI is busy right now. Wait a moment and try again.' : message ?? `LI.FI answered with status ${response.status}.`)
  }
  return body
}

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0

interface RawQuote {
  tool?: string
  toolDetails?: { name?: string }
  action?: { fromChainId?: number; toChainId?: number }
  estimate?: { toAmount?: string; toAmountMin?: string; approvalAddress?: string; executionDuration?: number; feeCosts?: { amountUSD?: string }[]; gasCosts?: { amountUSD?: string }[] }
  transactionRequest?: { to?: string; data?: string; value?: string; chainId?: number; gasLimit?: string; from?: string }
}

/** Checks a raw LI.FI quote and returns it only if every safety rule holds. Exported for tests. */
export function validateQuote(raw: RawQuote, expected: { fromChainId: number; toChainId: number; fromAmount: bigint; owner: Address }): LifiQuote {
  const tx = raw.transactionRequest
  const est = raw.estimate
  if (!tx?.to || !tx.data || !est?.approvalAddress || !est.toAmount || !est.toAmountMin) throw new LifiError('LI.FI did not return a complete route.')
  const diamond = lifiDiamondFor(expected.fromChainId)
  if (!sameAddress(tx.to, diamond)) throw new LifiError('This route calls an unexpected contract, so Trustora refused it.')
  if (!sameAddress(est.approvalAddress, diamond)) throw new LifiError('This route asks for an approval to an unexpected contract, so Trustora refused it.')
  if (tx.chainId !== expected.fromChainId) throw new LifiError('This route is built for a different network, so Trustora refused it.')
  if (tx.from && !sameAddress(tx.from, expected.owner)) throw new LifiError('This route is built for a different wallet, so Trustora refused it.')
  if (raw.action?.fromChainId !== expected.fromChainId || raw.action?.toChainId !== expected.toChainId) throw new LifiError('This route does not match the chains you chose.')
  const value = BigInt(tx.value ?? '0x0')
  if (value !== 0n) throw new LifiError('This route would send native currency along with a USDC transfer, so Trustora refused it.')
  const toAmount = BigInt(est.toAmount)
  const toAmountMin = BigInt(est.toAmountMin)
  if (toAmount <= 0n || toAmountMin <= 0n || toAmountMin > toAmount) throw new LifiError('LI.FI returned an invalid amount.')
  // A quote must never promise more than you send: USDC to USDC is worth at most the amount in.
  if (toAmount > expected.fromAmount) throw new LifiError('LI.FI returned an amount larger than you send, so Trustora refused it.')
  return {
    tool: raw.tool ?? 'unknown',
    toolName: raw.toolDetails?.name ?? raw.tool ?? 'LI.FI route',
    fromChainId: expected.fromChainId,
    toChainId: expected.toChainId,
    fromAmount: expected.fromAmount,
    toAmount,
    toAmountMin,
    durationSeconds: num(est.executionDuration),
    feeUsd: (est.feeCosts ?? []).reduce((s, f) => s + num(f.amountUSD), 0),
    gasUsd: (est.gasCosts ?? []).reduce((s, g) => s + num(g.amountUSD), 0),
    approvalAddress: est.approvalAddress as Address,
    tx: { to: tx.to as Address, data: tx.data as Hex, value, chainId: tx.chainId, gasLimit: tx.gasLimit ? BigInt(tx.gasLimit) : undefined },
  }
}

export async function getLifiQuote(args: { fromChainId: number; toChainId: number; fromAmount: bigint; owner: Address; slippage?: number }, signal?: AbortSignal): Promise<LifiQuote> {
  const fromToken = getUsdc(args.fromChainId)?.address
  const toToken = getUsdc(args.toChainId)?.address
  if (!fromToken || !toToken) throw new LifiError('Circle USDC is not known on one of these chains.')
  if (args.fromChainId === args.toChainId) throw new LifiError('Pick two different chains.')
  const params = new URLSearchParams({
    fromChain: String(args.fromChainId),
    toChain: String(args.toChainId),
    fromToken,
    toToken,
    fromAmount: args.fromAmount.toString(),
    fromAddress: args.owner,
    slippage: String(args.slippage ?? 0.005),
    integrator: 'trustora',
  })
  const raw = (await getJson(`${LIFI_API}/quote?${params.toString()}`, signal)) as RawQuote
  return validateQuote(raw, { fromChainId: args.fromChainId, toChainId: args.toChainId, fromAmount: args.fromAmount, owner: args.owner })
}

export type LifiStatus = { state: 'NOT_FOUND' | 'PENDING' | 'DONE' | 'FAILED' | 'INVALID'; substatus?: string; receivingTx?: string; receivingAmount?: string }

export async function getLifiStatus(args: { txHash: string; fromChainId: number; toChainId: number }, signal?: AbortSignal): Promise<LifiStatus> {
  const params = new URLSearchParams({ txHash: args.txHash, fromChain: String(args.fromChainId), toChain: String(args.toChainId) })
  const raw = (await getJson(`${LIFI_API}/status?${params.toString()}`, signal)) as { status?: LifiStatus['state']; substatus?: string; sending?: { txHash?: string }; receiving?: { txHash?: string; amount?: string } }
  // LI.FI can match an unrelated transfer by id. Only trust a status whose sending transaction is the one we submitted.
  if (!raw.sending?.txHash || raw.sending.txHash.toLowerCase() !== args.txHash.toLowerCase()) return { state: 'NOT_FOUND' }
  return { state: raw.status ?? 'PENDING', substatus: raw.substatus, receivingTx: raw.receiving?.txHash, receivingAmount: raw.receiving?.amount }
}

export const chainLabel = (id: number) => LIFI_CHAINS.find((c) => c.id === id)?.label ?? getChain(id)?.name ?? `Chain ${id}`
