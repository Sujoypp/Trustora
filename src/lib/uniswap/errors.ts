import { decodeErrorResult, parseAbi } from 'viem'

const ABI = parseAbi([
  'error ExecutionFailed(uint256 commandIndex, bytes message)',
  'error TransactionDeadlinePassed()',
  'error SliceOutOfBounds()',
  'error V3TooLittleReceived()',
  'error V3TooMuchRequested()',
  'error V4TooLittleReceived(uint256 minAmountOutReceived, uint256 amountReceived)',
  'error V4TooMuchRequested(uint256 maxAmountInRequested, uint256 amountRequested)',
  'error AllowanceExpired(uint256 deadline)',
  'error InsufficientAllowance(uint256 amount)',
])

const MESSAGES: Record<string, string> = {
  TransactionDeadlinePassed: 'The quote expired before the swap could run. Get a new quote and try again.',
  V3TooLittleReceived: 'The price moved past your slippage limit. Get a new quote and try again.',
  V4TooLittleReceived: 'The price moved past your slippage limit. Get a new quote and try again.',
  V3TooMuchRequested: 'The price moved and the swap would cost more than your limit. Get a new quote.',
  V4TooMuchRequested: 'The price moved and the swap would cost more than your limit. Get a new quote.',
  AllowanceExpired: 'Your Permit2 approval expired. Try again and sign a new one.',
  InsufficientAllowance: 'Your Permit2 approval is too small. Try again and sign a new one.',
  SliceOutOfBounds: 'The swap data was rejected by the router.',
  ExecutionFailed: 'A step of the swap failed, for example the permit signature. Try again.',
}

/** Turns a Universal Router revert into a plain message, or null when it is some other error. */
export function uniswapErrorMessage(error: unknown): string | null {
  let e: unknown = error
  for (let i = 0; i < 8 && e && typeof e === 'object'; i++) {
    const data = (e as { data?: unknown }).data
    if (typeof data === 'string' && data.startsWith('0x') && data.length >= 10) {
      try {
        const decoded = decodeErrorResult({ abi: ABI, data: data as `0x${string}` })
        return MESSAGES[decoded.errorName] ?? null
      } catch {
        /* not a router error: keep walking */
      }
    }
    e = (e as { cause?: unknown }).cause
  }
  return null
}
