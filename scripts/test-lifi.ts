// Checks the LI.FI integration against the live API. Quotes only: no transaction is ever sent.
import { parseUnits, type Address } from 'viem'
import { getLifiQuote, getLifiStatus, LifiError, LIFI_CHAINS, validateQuote } from '../src/lib/lifi'

const OWNER: Address = '0x000000000000000000000000000000000000dEaD'
const amount = parseUnits('25', 6)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failed++
}

const others = LIFI_CHAINS.filter((c) => c.id !== 5042)
for (const chain of others) {
  try {
    const q = await getLifiQuote({ fromChainId: chain.id, toChainId: 5042, fromAmount: amount, owner: OWNER })
    check(`${chain.label} to Arc quote passes every safety rule`, q.toAmount > 0n && q.toAmountMin <= q.toAmount, `${q.toolName}, out ${q.toAmount}, ~${q.durationSeconds}s, fees $${q.feeUsd.toFixed(3)}`)
  } catch (e) {
    check(`${chain.label} to Arc quote passes every safety rule`, false, e instanceof Error ? e.message.slice(0, 140) : String(e))
  }
  await sleep(600)
}

try {
  const q = await getLifiQuote({ fromChainId: 5042, toChainId: 8453, fromAmount: amount, owner: OWNER })
  check('Arc to Base quote passes every safety rule', q.toAmount > 0n, `${q.toolName}, out ${q.toAmount}`)
} catch (e) {
  check('Arc to Base quote passes every safety rule', false, e instanceof Error ? e.message.slice(0, 140) : String(e))
}

// Tampered responses must be refused.
const good = {
  tool: 'x', action: { fromChainId: 8453, toChainId: 5042 },
  estimate: { toAmount: '24000000', toAmountMin: '23900000', approvalAddress: '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE' },
  transactionRequest: { to: '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE', data: '0x12', value: '0x0', chainId: 8453, from: OWNER },
}
const ctx = { fromChainId: 8453, toChainId: 5042, fromAmount: amount, owner: OWNER }
const refuses = (name: string, raw: Parameters<typeof validateQuote>[0]) => {
  try {
    validateQuote(raw, ctx)
    check(name, false, 'it was accepted')
  } catch (e) {
    check(name, e instanceof LifiError)
  }
}
check('a well-formed quote is accepted', (() => { try { validateQuote(good, ctx); return true } catch { return false } })())
refuses('a quote that calls another contract is refused', { ...good, transactionRequest: { ...good.transactionRequest, to: '0x0000000000000000000000000000000000000001' } })
refuses('a quote approving another contract is refused', { ...good, estimate: { ...good.estimate, approvalAddress: '0x0000000000000000000000000000000000000001' } })
refuses('a quote for the wrong chain is refused', { ...good, transactionRequest: { ...good.transactionRequest, chainId: 1 } })
refuses('a quote that sends native currency is refused', { ...good, transactionRequest: { ...good.transactionRequest, value: '0x1' } })
refuses('a quote built for another wallet is refused', { ...good, transactionRequest: { ...good.transactionRequest, from: '0x0000000000000000000000000000000000000002' } })
refuses('a quote promising more than you send is refused', { ...good, estimate: { ...good.estimate, toAmount: '99000000', toAmountMin: '98000000' } })

try {
  const status = await getLifiStatus({ txHash: `0x${'11'.repeat(32)}`, fromChainId: 8453, toChainId: 5042 })
  check('status lookup answers for an unknown transaction', status.state === 'NOT_FOUND' || status.state === 'INVALID', status.state)
} catch (e) {
  check('status lookup answers for an unknown transaction', e instanceof LifiError, e instanceof Error ? e.message.slice(0, 80) : '')
}

console.log(failed === 0 ? 'ALL LI.FI CHECKS PASSED' : `${failed} LI.FI CHECKS FAILED`)
process.exit(failed === 0 ? 0 : 1)
