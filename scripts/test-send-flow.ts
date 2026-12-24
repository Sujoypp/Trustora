/**
 * Runs the real Send flow (native and ERC-20) through the app UI against a local test node that holds a test token and the real payment contract code.
 * Needs: bun add -d @happy-dom/global-registrator (already a dev dependency), and for the last two, `anvil` and the compiled contracts.
 * Run with: bun run test:ui. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createPublicClient, defineChain, encodeAbiParameters, http, keccak256, parseAbi, parseUnits, type Address, type Hex } from 'viem'

const PORT = 8546
const RPC = `http://127.0.0.1:${PORT}`
const ROUTER = process.env.VITE_TRUSTORA_PAY_ADDRESS_MAINNET as Address
process.env.VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET = '0'
const USDC = '0x3600000000000000000000000000000000000000' as Address
const ACCT0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address // anvil default account 0 (public dev key)
const ACCT1 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Address

const anvil = spawn('anvil', ['--chain-id', '5042', '--port', String(PORT), '--silent'], { stdio: 'ignore' })
const rpc = async (method: string, params: unknown[]) => (await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()) as { result?: unknown; error?: unknown }
for (let i = 0; i < 50; i++) { try { await rpc('eth_chainId', []); break } catch { await new Promise((r) => setTimeout(r, 200)) } }
const code = (name: string) => (JSON.parse(readFileSync(`contracts/out/${name}.sol/${name}.json`, 'utf8')) as { deployedBytecode: { object: Hex } }).deployedBytecode.object
await rpc('anvil_setCode', [USDC, code('MockUSDC')])
await rpc('anvil_setCode', [ROUTER, code('TrustoraPay')])
const slot = (a: Address) => keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [a, 0n]))
await rpc('anvil_setStorageAt', [USDC, slot(ACCT0), `0x${parseUnits('1000', 6).toString(16).padStart(64, '0')}`])

const chain = defineChain({ id: 5042, name: 'Arc Mainnet (local test node)', nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } })
const pub = createPublicClient({ chain, transport: http(RPC) })
const erc = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)'])
const bal = async (a: Address) => pub.readContract({ address: USDC, abi: erc, functionName: 'balanceOf', args: [a] })
const nat = async (a: Address) => pub.getBalance({ address: a })

GlobalRegistrator.register({ url: 'http://localhost:5173/' })
const errors: string[] = []
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 220)) }
localStorage.setItem('trustora:entered', '1')
const React = await import('react'); const { createRoot } = await import('react-dom/client')
const { WagmiProvider, createConfig } = await import('wagmi'); const { mock } = await import('wagmi/connectors'); const { connect } = await import('wagmi/actions')
const { QueryClientProvider } = await import('@tanstack/react-query')
const config = createConfig({ chains: [chain], connectors: [mock({ accounts: [ACCT0] })], transports: { [chain.id]: http(RPC) } })
const { getAccount } = await import('wagmi/actions')
const { default: App } = await import('../src/App'); const { queryClient } = await import('../src/lib/queryClient'); const { navigate } = await import('../src/lib/router')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = () => document.body.textContent ?? ''
const results: [boolean, string][] = []
const check = (ok: boolean, name: string) => { results.push([ok, name]); console.log(ok ? 'PASS' : 'FAIL', name) }
const setValue = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
}
const click = (el?: Element | null) => (el as HTMLElement | undefined)?.click()
const btn = (t: string) => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').includes(t) && !(b).disabled)

document.body.innerHTML = '<div id="root"></div>'
createRoot(document.getElementById('root')!).render(React.createElement(WagmiProvider, { config, reconnectOnMount: false }, React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(App))))
await wait(1200)
await connect(config, { connector: config.connectors[0] })
await wait(2500)
console.log('wallet status after connect:', getAccount(config).status, getAccount(config).chainId)
check(!/Connect Wallet/.test(document.querySelector('header')?.textContent ?? ''), 'app shows the wallet as connected (no Connect Wallet button in the header)')
check(text().includes('1,000.00') || text().includes('1000'), 'balance reads the real token balance from the node (1,000 USDC)')

// ---- native rail send
navigate('/send', { replace: true }); await wait(1200)
const before1 = await nat(ACCT1)
setValue(document.querySelector('input[placeholder="0x..."]') as HTMLInputElement, ACCT1)
setValue(document.querySelector('input[aria-label="Amount in USDC"]') as HTMLInputElement, '2.5')
setValue(document.querySelector('input[placeholder="What is this payment for?"]') as HTMLInputElement, 'flow test native')
await wait(2500)
check(/Cost preview|Network fee|fee/i.test(text()), 'cost preview with network fee appears for a valid payment')
console.log('BUTTONS:', Array.from(document.querySelectorAll('button')).map((b) => ((b.textContent ?? '').replace(/\s+/g,' ').trim().slice(0,40) + ((b).disabled ? ' [disabled]' : ''))).filter((t) => /send|confirm|approve|connect/i.test(t)))
console.log('BALANCE-ish:', (text().match(/\d[\d,]*\.\d{2} ?USDC/g) ?? []).slice(0, 4), '| header:', (document.querySelector('header')?.textContent ?? '').slice(0, 120))
click(btn('Send 2.5') ?? btn('Send')); await wait(300)
check(Boolean(document.querySelector('[role="dialog"], [aria-busy]')) || /Preparing|Wallet|Network|Confirming/i.test(text()), 'submit locks and shows progress immediately')
await wait(6000)
const after1 = await nat(ACCT1)
check(after1 - before1 === parseUnits('2.5', 18), 'native payment: recipient received exactly 2.5 USDC (native view) onchain')
check(/Confirmed|confirmed/i.test(text()) && /0x[0-9a-f]{8}/i.test(text()), 'receipt opens with Confirmed and a transaction hash')
click(btn('Back')); await wait(500)
navigate('/activity', { replace: true }); await wait(1500)
check(text().includes('2.50') || text().includes('2.5'), 'history lists the new payment right away')

// ---- ERC-20 rail send (approve + send)
navigate('/send', { replace: true }); await wait(1200)
click(Array.from(document.querySelectorAll('button')).find((b) => /ERC-20/i.test(b.textContent ?? '')))
await wait(400)
const b2 = await bal(ACCT1)
setValue(document.querySelector('input[placeholder="0x..."]') as HTMLInputElement, ACCT1)
setValue(document.querySelector('input[aria-label="Amount in USDC"]') as HTMLInputElement, '10')
await wait(2500)
click(btn('Send 10') ?? btn('Send')); await wait(9000)
const a2 = await bal(ACCT1)
check(a2 - b2 === parseUnits('10', 6), 'ERC-20 payment (approve then send): recipient received exactly 10 USDC onchain')
const sender = await bal(ACCT0)
check(sender === parseUnits('990', 6), 'sender token balance dropped by exactly 10 USDC (990 left)')
const left = await pub.readContract({ address: USDC, abi: erc, functionName: 'allowance', args: [ACCT0, ROUTER] })
check(left === 0n, 'allowance given to the router was used up (no leftover approval)')
console.log('\nconsole.error entries:', errors.length, errors.slice(0, 6))
console.log(results.filter((r) => !r[0]).length ? `${results.filter((r) => !r[0]).length} CHECKS FAILED` : 'ALL CHECKS PASSED')
anvil.kill(); process.exit(0)
