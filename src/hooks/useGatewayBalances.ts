import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { getKit } from '@/lib/circleKit'

export interface GatewayRow {
  chain: string
  /** Decimal string in USDC, as reported by Circle Gateway. */
  amount: string
}

export interface GatewayBalances {
  total: string
  rows: GatewayRow[]
}

/** Your unified USDC balance across chains, read from Circle Gateway. Read-only: no signature and no gas. */
export function useGatewayBalances(owner: Address | undefined) {
  return useQuery({
    queryKey: ['trustora', 'gateway-balances', owner],
    enabled: Boolean(owner),
    staleTime: 20_000,
    refetchInterval: 45_000,
    queryFn: async (): Promise<GatewayBalances> => {
      const kit = await getKit()
      const result = await kit.unifiedBalance.getBalances({ sources: { address: owner as Address }, networkType: 'mainnet' })
      const byChain = new Map<string, number>()
      for (const account of result.breakdown) {
        for (const entry of account.breakdown) {
          const name = typeof entry.chain === 'string' ? entry.chain : String((entry.chain as { name?: string }).name ?? entry.chain)
          byChain.set(name, (byChain.get(name) ?? 0) + Number(entry.confirmedBalance))
        }
      }
      const rows = [...byChain.entries()].filter(([, v]) => v > 0).map(([chain, v]) => ({ chain, amount: v.toFixed(6).replace(/0+$/, '').replace(/\.$/, '') }))
      return { total: result.totalConfirmedBalance, rows }
    },
  })
}
