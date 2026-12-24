import { useQuery } from '@tanstack/react-query'
import { erc20Abi, type Address, type Hex } from 'viem'
import { usePublicClient } from 'wagmi'
import { escrowAbi } from '@/lib/abi/escrow'
import { ESCROW_ADDRESS, ESCROW_ADDRESS_INVALID } from '@/lib/escrow'
import type { DealView } from '@/lib/dealLogic'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/trustora'

const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11' as const
const MAX_DEALS = 50

export interface Check {
  id: string
  label: string
  ok: boolean | null
  detail: string
}

export type Deployment =
  | { state: 'unset' | 'invalid' | 'checking'; checks: Check[] }
  | { state: 'ready' | 'failed'; checks: Check[] }

/** Confirms the configured escrow address is a real contract on Arc Mainnet that uses Circle USDC. */
export function useEscrowDeployment(): Deployment {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const query = useQuery({
    queryKey: ['trustora', 'escrow-deployment', ESCROW_ADDRESS],
    enabled: Boolean(ESCROW_ADDRESS && client),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Check[]> => {
      const address = ESCROW_ADDRESS
      if (!client || !address) return []
      const checks: Check[] = []
      const push = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail })
      let id = 0
      try {
        id = await client.getChainId()
      } catch {
        id = 0
      }
      push('network', 'Arc Mainnet (chain 5042)', id === CHAIN_ID, id === CHAIN_ID ? 'The RPC reports chain 5042.' : 'The RPC did not report chain 5042.')
      if (id !== CHAIN_ID) return checks
      const code = await client.getCode({ address }).catch(() => undefined)
      const hasCode = Boolean(code && code !== '0x')
      push('code', 'Contract code at this address', hasCode, hasCode ? 'Contract code was found onchain.' : 'No contract code exists at this address.')
      if (!hasCode) return checks
      const usdc = await client.readContract({ address, abi: escrowAbi, functionName: 'usdc' }).catch(() => undefined)
      const usdcOk = typeof usdc === 'string' && usdc.toLowerCase() === USDC_ADDRESS.toLowerCase()
      push('usdc', 'Uses Circle USDC', usdcOk, usdcOk ? 'The contract pays out in the Arc Mainnet USDC token.' : 'The contract does not use the Arc Mainnet USDC address.')
      const [symbol, decimals] = await Promise.all([
        client.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'symbol' }).catch(() => undefined),
        client.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'decimals' }).catch(() => undefined),
      ])
      const tokenOk = symbol === 'USDC' && decimals === 6
      push('token', 'USDC token (6 decimals)', tokenOk, tokenOk ? 'The token answers as USDC with 6 decimals.' : 'The token did not answer as USDC with 6 decimals.')
      return checks
    },
  })
  if (ESCROW_ADDRESS_INVALID) return { state: 'invalid', checks: [] }
  if (!ESCROW_ADDRESS) return { state: 'unset', checks: [] }
  if (query.isPending) return { state: 'checking', checks: [] }
  const checks = query.data ?? []
  return { state: checks.length > 0 && checks.every((c) => c.ok === true) ? 'ready' : 'failed', checks }
}

async function readDeals(client: NonNullable<ReturnType<typeof usePublicClient>>, contract: Address, user: Address): Promise<DealView[]> {
  const ids = await client.readContract({ address: contract, abi: escrowAbi, functionName: 'dealIdsOf', args: [user] })
  const picked = [...ids].reverse().slice(0, MAX_DEALS)
  if (picked.length === 0) return []
  let deals: readonly Awaited<ReturnType<typeof getDeal>>[]
  let milestones: readonly Awaited<ReturnType<typeof getMilestones>>[]
  const getDeal = (id: bigint) => client.readContract({ address: contract, abi: escrowAbi, functionName: 'getDeal', args: [id] })
  const getMilestones = (id: bigint) => client.readContract({ address: contract, abi: escrowAbi, functionName: 'getMilestones', args: [id] })
  try {
    ;[deals, milestones] = await Promise.all([
      client.multicall({ contracts: picked.map((id) => ({ address: contract, abi: escrowAbi, functionName: 'getDeal', args: [id] }) as const), allowFailure: false, multicallAddress: MULTICALL3 }),
      client.multicall({ contracts: picked.map((id) => ({ address: contract, abi: escrowAbi, functionName: 'getMilestones', args: [id] }) as const), allowFailure: false, multicallAddress: MULTICALL3 }),
    ])
  } catch {
    ;[deals, milestones] = await Promise.all([Promise.all(picked.map(getDeal)), Promise.all(picked.map(getMilestones))])
  }
  return picked.map((id, i): DealView => {
    const d = deals[i]
    return {
      id,
      buyer: d.buyer,
      seller: d.seller,
      accepted: d.accepted,
      cancelled: d.cancelled,
      createdAt: Number(d.createdAt),
      createdBlock: BigInt(d.createdBlock),
      milestoneCount: Number(d.milestoneCount),
      total: d.total,
      title: d.title,
      milestones: milestones[i].map((m) => ({
        amount: m.amount,
        dueAt: Number(m.dueAt),
        deliveredAt: Number(m.deliveredAt),
        stateAt: Number(m.stateAt),
        status: Number(m.status),
        description: m.description,
        deliverableUri: m.deliverableUri,
        refundReason: m.refundReason,
      })),
    }
  })
}

/** Every deal a wallet takes part in, read straight from the escrow contract. */
export function useDeals(user?: Address) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  return useQuery({
    queryKey: ['trustora', 'deals', user],
    enabled: Boolean(client && user && ESCROW_ADDRESS),
    refetchInterval: 20_000,
    queryFn: async () => (client && user && ESCROW_ADDRESS ? readDeals(client, ESCROW_ADDRESS, user) : []),
  })
}

/** USDC credited to a wallet by a payout that could not be sent directly. */
export function useClaimable(user?: Address) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  return useQuery({
    queryKey: ['trustora', 'claimable', user],
    enabled: Boolean(client && user && ESCROW_ADDRESS),
    refetchInterval: 30_000,
    queryFn: async () => (client && user && ESCROW_ADDRESS ? client.readContract({ address: ESCROW_ADDRESS, abi: escrowAbi, functionName: 'claimable', args: [user] }) : 0n),
  })
}

/** The transaction that created a deal, found from the creation block's logs. */
export function useDealCreationTx(id: bigint, block: bigint, enabled: boolean) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  return useQuery({
    queryKey: ['trustora', 'deal-created', id.toString()],
    enabled: Boolean(client && ESCROW_ADDRESS && enabled),
    staleTime: Infinity,
    queryFn: async (): Promise<Hex | null> => {
      if (!client || !ESCROW_ADDRESS) return null
      const logs = await client.getContractEvents({ address: ESCROW_ADDRESS, abi: escrowAbi, eventName: 'DealCreated', args: { id }, fromBlock: block, toBlock: block })
      return logs[0]?.transactionHash ?? null
    },
  })
}
