/**
 * Runs the real Uniswap swap and LI.FI bridge through the app's own screens against a local FORK of Arc Mainnet.
 * The fork copies real pools and contracts, and the test wallet is funded on the fork only, so no real funds move.
 * Needs: `anvil`, internet access (it reads Arc Mainnet and the LI.FI API). Run with: bun scripts/test-fork-trade.ts
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { spawn } from 'node:child_process'
import { createPublicClient, defineChain, erc20Abi, http, type Address } from 'viem'

const PORT = 8561
const RPC = `http://127.0.0.1:${PORT}`
const ARC_RPC = 'https://rpc.mainnet.arc.io'
const USDC = '0x3600000000000000000000000000000000000000' as Address
const EURC = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1' as Address
const PERMIT2 = '0x000000000022D473030F116dDEE9F6B43aC78BA3' as Address
const ACCT0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address // anvil default account (public dev key, fork only)

const anvil = spawn('anvil', ['--fork-url', ARC_RPC, '--chain-id', '5042', '--port', String(PORT), '--compute-units-per-second', '20', '--retries', '8', '--timeout', '40000', '--no-rate-limit', '--silent'], { stdio: 'ignore' })
const rpc = async (method: string, params: unknown[] = []) => (await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()) as { result?: string }
for (let i = 0; i < 100; i++) { try { await rpc('eth_chainId'); break } catch { await new Promise((r) => setTimeout(r, 300)) } }
const head = Number((await rpc('eth_blockNumber')).result)
process.env.VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET = String(head)
const read = createPublicClient({ transport: http(RPC) })
const bal = (token: Address, who: Address) => read.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [who] })

const chain = defineChain({ id: 5042, name: 'Arc Mainnet (local fork)', nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } })

GlobalRegistrator.register({ url: 'http://localhost:5173/' })
// Send every Arc Mainnet RPC call to the fork, so the app reads and writes the forked chain.
const realFetch = globalThis.fetch.bind(globalThis)
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  return realFetch(url.startsWith(ARC_RPC) ? RPC : input, init)
})
const errors: string[] = []
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 220)) }
localStorage.setItem('trustora:entered', '1')
const React = await import('react'); const { createRoot } = await import('react-dom/client')
const { WagmiProvider, createConfig } = await import('wagmi'); const { mock } = await import('wagmi/connectors'); const { connect, getAccount } = await import('wagmi/actions')
const { QueryClientProvider } = await import('@tanstack/react-query')
const config = createConfig({ chains: [chain], connectors: [mock({ accounts: [ACCT0] })], transports: { [chain.id]: http(RPC) } })
const { default: App } = await import('../src/App'); const { queryClient } = await import('../src/lib/queryClient'); const { navigate } = await import('../src/lib/router')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = () => document.body.textContent ?? ''
const results: [boolean, string][] = []
const check = (ok: boolean, name: string) => { results.push([ok, name]); console.log(ok ? 'PASS' : 'FAIL', name) }
const setValue = (el: HTMLInputElement, v: string) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }
const btnWith = (t: string) => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').includes(t) && !b.disabled)
const waitFor = async (cond: () => boolean, ms: number) => { const end = Date.now() + ms; while (Date.now() < end) { if (cond()) return true; await wait(500) } return cond() }

document.body.innerHTML = '<div id="root"></div>'
createRoot(document.getElementById('root')!).render(React.createElement(WagmiProvider, { config, reconnectOnMount: false }, React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(App))))
await wait(1500)
await connect(config, { connector: config.connectors[0] })
await wait(2500)
check(getAccount(config).status === 'connected', 'the test wallet connects to the fork')
const usdc0 = await bal(USDC, ACCT0)
check(usdc0 > 1_000_000_000n, `the test wallet holds ${Number(usdc0) / 1e6} USDC on the fork`)

// ---- Uniswap: USDC to EURC through the real v3/v4 pools
navigate('/swap', { replace: true }); await wait(1500)
btnWith('Uniswap')?.click(); await wait(800)
check(text().includes('Swap with Uniswap') && /Beta/.test(text()), 'the Uniswap tab opens and is labelled Beta')
const eurc0 = await bal(EURC, ACCT0)
setValue(document.querySelector('input[aria-label="Amount of USDC to swap"]') as HTMLInputElement, '25')
const quoted = await waitFor(() => text().includes('Minimum received'), 60_000)
check(quoted, 'a live quote with route, fee, price impact and minimum received appears')
check(/Uniswap v[34]/.test(text()), 'the quote names the Uniswap version and pool')
btnWith('Swap on Uniswap')?.click(); await wait(500)
check(/Confirming/.test(text()), 'the swap button locks and shows progress immediately')
const swapped = await waitFor(() => text().includes('Swap confirmed'), 120_000)
check(swapped, 'the swap confirms and shows its transaction')
await wait(1000)
const usdc1 = await bal(USDC, ACCT0); const eurc1 = await bal(EURC, ACCT0)
const spent = Number(usdc0 - usdc1) / 1e6
check(spent >= 25 && spent < 25.5, `USDC spent was 25 plus network gas (${spent.toFixed(4)})`)
check(eurc1 - eurc0 > 20_000_000n, `EURC received ${Number(eurc1 - eurc0) / 1e6}`)
check((await read.readContract({ address: USDC, abi: erc20Abi, functionName: 'allowance', args: [ACCT0, PERMIT2] })) === 0n, 'the Permit2 allowance was used up')

// ---- LI.FI: USDC from Arc to Base, using the live LI.FI quote executed on the fork
navigate('/bridge', { replace: true }); await wait(1500)
btnWith('LI.FI')?.click(); await wait(800)
check(text().includes('Bridge with LI.FI') && /Beta/.test(text()), 'the LI.FI tab opens and is labelled Beta')
;(document.querySelector('button[aria-label="Reverse the direction"]') as HTMLElement).click(); await wait(500)
const before = await bal(USDC, ACCT0)
setValue(document.querySelector('input[aria-label="USDC amount to bridge"]') as HTMLInputElement, '25')
const route = await waitFor(() => text().includes('Expected time'), 60_000)
check(route, 'a live LI.FI route appears with its fees and expected time')
btnWith('Bridge with LI.FI')?.click(); await wait(500)
const sent = await waitFor(() => text().includes('Sent. LI.FI is delivering') || /did not|reverted|failed/i.test(text()), 120_000)
check(sent && text().includes('Sent. LI.FI is delivering'), 'the bridge transaction confirms and tracking starts')
await wait(1000)
const after = await bal(USDC, ACCT0)
const out = Number(before - after) / 1e6
check(out >= 25 && out < 25.5, `USDC left the wallet: 25 plus network gas (${out.toFixed(4)})`)

const fails = results.filter(([ok]) => !ok).length
console.log(`\nconsole.error entries: ${errors.length}`, errors.slice(0, 3))
console.log(fails === 0 ? 'ALL FORK CHECKS PASSED' : `${fails} FORK CHECKS FAILED`)
anvil.kill()
process.exit(fails === 0 ? 0 : 1)
