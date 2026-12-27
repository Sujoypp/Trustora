// Reads the live Circle Earn vault list for Arc. Read-only: no wallet, no transaction.
import { AppKit } from '@circle-fin/app-kit'

const kit = new AppKit()
let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failed++
}
try {
  const res = (await kit.earn.exploreVaults({ chain: 'Arc', sortBy: 'apy' })) as unknown as { vaults: { vaultAddress: string; asset: string; assetAddress: string; currentApy: number; status: string; name: string }[] }
  const active = res.vaults.filter((v) => v.status === 'active')
  check('Circle Earn lists active Arc vaults', active.length > 0, `${active.length} active`)
  check('every vault has an address, a name and a number APY', active.every((v) => /^0x[0-9a-fA-F]{40}$/.test(v.vaultAddress) && v.name.length > 0 && Number.isFinite(v.currentApy)))
  const usdc = active.filter((v) => v.asset === 'USDC')
  check('USDC vaults use the Circle USDC address on Arc', usdc.length > 0 && usdc.every((v) => v.assetAddress.toLowerCase() === '0x3600000000000000000000000000000000000000'))
} catch (e) {
  check('Circle Earn answers', false, e instanceof Error ? e.message.slice(0, 120) : String(e))
}
console.log(failed === 0 ? 'ALL EARN CHECKS PASSED' : `${failed} EARN CHECKS FAILED`)
process.exit(failed === 0 ? 0 : 1)
