import { useMemo } from 'react'
import type { Address } from 'viem'
import { useTransactionCount } from 'wagmi'
import { useDeals } from '@/hooks/useEscrow'
import { usePaymentHistory } from '@/hooks/usePaymentHistory'
import { computeReputation } from '@/lib/reputation'
import { CHAIN_ID } from '@/lib/trustora'

/** A wallet's reputation, calculated from its deals, its payments and its own transaction count. */
export function useReputation(address?: Address) {
  const deals = useDeals(address)
  const history = usePaymentHistory(address)
  const { data: nonce } = useTransactionCount({ address, chainId: CHAIN_ID, query: { enabled: Boolean(address), staleTime: 60_000 } })
  const dealList = deals.data
  const reputation = useMemo(
    () => (address ? computeReputation({ address, deals: dealList ?? [], payments: history.payments, nonce }) : null),
    [address, dealList, history.payments, nonce],
  )
  return { reputation, deals: dealList ?? [], dealsLoading: deals.isPending && deals.fetchStatus !== 'idle', history }
}
