import { useQuery } from '@tanstack/react-query'
import { getKit } from '@/lib/circleKit'

/** The parts of a Circle Earn vault that Trustora shows. Everything is read live from Circle's Earn service. */
export interface Vault {
  vaultAddress: string
  name: string
  protocol: string
  asset: string
  assetAddress: string
  currentApy: number
  vaultFee: number
  status: string
  circleGuarded: boolean
  manager?: { name?: string; type?: string }
  apyProfile?: { d7: number | null; d30: number | null }
  collateral?: { asset: string; allocationPct: number; lltv?: number }[]
  riskSignals?: { warnings?: string[]; earnKitWarnings?: string[] }
  totalDeposits: string
  liquidityProfile?: { available?: string; status?: string }
}

/** Active Arc vaults for USDC and EURC, best yield first. */
export function useVaults() {
  return useQuery({
    queryKey: ['trustora', 'earn', 'vaults'],
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<Vault[]> => {
      const kit = await getKit()
      const res = (await kit.earn.exploreVaults({ chain: 'Arc', sortBy: 'apy' })) as unknown as { vaults: Vault[] }
      return res.vaults.filter((v) => v.status === 'active' && (v.asset === 'USDC' || v.asset === 'EURC'))
    },
  })
}

export const percent = (n: number | null | undefined, digits = 2) => (n === null || n === undefined ? 'n/a' : `${(n * 100).toFixed(digits)}%`)
