// Read-only checks of the Uniswap integration against live Arc Mainnet pools. No transaction is ever sent.
import { createPublicClient, encodeAbiParameters, encodePacked, erc20Abi, http, keccak256, maxUint256, pad, parseAbiParameters, parseUnits, toHex, type Address, type PublicClient } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { getChain, getUsdc } from '../src/onchain-facts'
import { bestQuote, buildSwap, PERMIT2, PERMIT2_DOMAIN, PERMIT2_TYPES, permitNeeded, PRICE_IMPACT_BLOCK } from '../src/lib/uniswap/arc'

const rpc = getChain(5042)?.rpcUrls[0]
const usdcInfo = getUsdc(5042)
if (!rpc || !usdcInfo) throw new Error('Arc Mainnet is missing from the registry')
const USDC = usdcInfo.address as Address
const EURC: Address = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'
const client = createPublicClient({ transport: http(rpc, { retryCount: 2, retryDelay: 900 }) }) as PublicClient
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failed++
}

const symbol = await client.readContract({ address: EURC, abi: erc20Abi, functionName: 'symbol' }).catch(() => '')
const decimals = await client.readContract({ address: EURC, abi: erc20Abi, functionName: 'decimals' }).catch(() => 0)
check('EURC contract answers as EURC with 6 decimals', symbol === 'EURC' && decimals === 6, `${symbol}/${decimals}`)

await sleep(500)
const amount = parseUnits('10', 6)
let quote: Awaited<ReturnType<typeof bestQuote>> | undefined
try {
  quote = await bestQuote(client, USDC, EURC, 'exactIn', amount)
  const route = quote.route.version === 'v3' ? `v3 ${quote.route.fee}` : `v4 ${quote.route.key.fee}`
  check('USDC to EURC quote finds a live pool', quote.amountOut > 0n, `${route}, out ${quote.amountOut}, impact ${(quote.priceImpact * 100).toFixed(3)}%`)
  check('10 USDC is far below the price-impact block', quote.priceImpact < PRICE_IMPACT_BLOCK)
} catch (e) {
  check('USDC to EURC quote finds a live pool', false, e instanceof Error ? e.message.slice(0, 120) : String(e))
}

await sleep(500)
try {
  const reverse = await bestQuote(client, EURC, USDC, 'exactIn', amount)
  check('EURC to USDC quote finds a live pool', reverse.amountOut > 0n, `out ${reverse.amountOut}`)
} catch (e) {
  check('EURC to USDC quote finds a live pool', false, e instanceof Error ? e.message.slice(0, 120) : String(e))
}

if (quote) {
  // Prove the calldata executes: a fresh signer, funded and approved only through eth_call state overrides.
  const signer = privateKeyToAccount(generatePrivateKey())
  const now = BigInt(Math.floor(Date.now() / 1000))
  const permit = await permitNeeded(client, signer.address, USDC, amount, now)
  check('a new wallet needs a Permit2 permit', permit !== null)
  if (permit) {
    const signature = await signer.signTypedData({ domain: PERMIT2_DOMAIN, types: PERMIT2_TYPES, primaryType: 'PermitSingle', message: permit })
    const tx = buildSwap(quote, USDC, EURC, signer.address, 50, now + 1200n, { permit, signature })
    const allowanceSlot = keccak256(encodePacked(['bytes32', 'bytes32'], [pad(PERMIT2), keccak256(encodeAbiParameters(parseAbiParameters('address,uint256'), [signer.address, 10n]))]))
    const stateOverride = [
      { address: signer.address, balance: 10n ** 24n },
      { address: USDC, stateDiff: [{ slot: allowanceSlot, value: toHex(maxUint256) }] },
    ]
    try {
      await sleep(500)
      await client.call({ account: signer.address, to: tx.to, data: tx.data, stateOverride })
      check('the swap calldata executes in a state-override simulation', true, `minimum received ${tx.limitOut}`)
    } catch (e) {
      check('the swap calldata executes in a state-override simulation', false, e instanceof Error ? e.message.slice(0, 200) : String(e))
    }
    const tight = buildSwap(quote, USDC, EURC, signer.address, 100, now - 5n, { permit, signature })
    try {
      await client.call({ account: signer.address, to: tight.to, data: tight.data, stateOverride })
      check('an expired deadline is rejected by the router', false, 'it did not revert')
    } catch {
      check('an expired deadline is rejected by the router', true)
    }
  }
}

console.log(failed === 0 ? 'ALL UNISWAP CHECKS PASSED' : `${failed} UNISWAP CHECKS FAILED`)
process.exit(failed === 0 ? 0 : 1)
