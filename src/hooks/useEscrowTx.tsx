import { useCallback, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { erc20Abi, type Hex, type TransactionReceipt } from 'viem'
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi'
import { TxProgress } from '@/components/TxProgress'
import type { SendPhase } from '@/hooks/useSendPayment'
import { escrowAbi } from '@/lib/abi/escrow'
import { notifyError } from '@/lib/errors'
import { ESCROW_ADDRESS } from '@/lib/escrow'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/trustora'
import { buildTxExplorerUrl } from '@/onchain-facts'

export interface EscrowCall {
  functionName: string
  args: readonly unknown[]
  /** USDC the contract must be allowed to pull first (only when creating a funded deal). */
  approveAmount?: bigint
  /** Shown in the progress window. */
  title: string
  /** Shown in the success message. */
  success: string
}

export interface EscrowTx {
  run: (call: EscrowCall) => Promise<TransactionReceipt | null>
  busy: boolean
  progress: ReactNode
}

/**
 * Runs one escrow transaction with the same steps as a payment: lock instantly, switch network if needed,
 * approve USDC when required, simulate (so a refusal shows a readable reason before any signature),
 * sign, wait for confirmation, then refresh every escrow read.
 */
export function useEscrowTx(): EscrowTx {
  const { address, chainId } = useAccount()
  const client = usePublicClient({ chainId: CHAIN_ID })
  const { writeContractAsync } = useWriteContract()
  const { switchChainAsync } = useSwitchChain()
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<SendPhase>('idle')
  const [txHash, setTxHash] = useState<Hex | null>(null)
  const [title, setTitle] = useState('Working')
  const lock = useRef(false)

  const run = useCallback(
    async (call: EscrowCall): Promise<TransactionReceipt | null> => {
      if (lock.current) return null
      if (!address || !client || !ESCROW_ADDRESS) {
        toast.error('Connect your wallet and set up the escrow contract first.')
        return null
      }
      lock.current = true
      setTitle(call.title)
      setTxHash(null)
      setPhase('preparing')
      try {
        if (chainId !== CHAIN_ID) {
          setPhase('switching')
          await switchChainAsync({ chainId: CHAIN_ID })
        }
        if (call.approveAmount && call.approveAmount > 0n) {
          const allowance = await client.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'allowance', args: [address, ESCROW_ADDRESS] })
          if (allowance < call.approveAmount) {
            setPhase('signing-approval')
            const approveHash = await writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [ESCROW_ADDRESS, call.approveAmount], chainId: CHAIN_ID })
            setPhase('confirming-approval')
            const approved = await client.waitForTransactionReceipt({ hash: approveHash })
            if (approved.status !== 'success') throw new Error('The USDC approval did not go through.')
          }
        }
        const { request } = await client.simulateContract({ account: address, address: ESCROW_ADDRESS, abi: escrowAbi, functionName: call.functionName, args: call.args } as never)
        setPhase('signing')
        const hash = await writeContractAsync(request as never)
        setTxHash(hash)
        setPhase('confirming')
        const receipt = await client.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('The transaction was rejected by the network.')
        toast.success(call.success, { action: { label: 'View', onClick: () => window.open(buildTxExplorerUrl(CHAIN_ID, hash), '_blank', 'noopener,noreferrer') } })
        void queryClient.invalidateQueries({ queryKey: ['trustora'] })
        void queryClient.invalidateQueries()
        return receipt
      } catch (error) {
        notifyError(error)
        return null
      } finally {
        lock.current = false
        setPhase('idle')
      }
    },
    [address, chainId, client, queryClient, switchChainAsync, writeContractAsync],
  )

  return { run, busy: phase !== 'idle', progress: <TxProgress phase={phase} txHash={txHash} title={title} /> }
}

