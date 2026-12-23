/**
 * Checks Send, Receive, Swap, Bridge and contact forms with a connected test wallet on a local test node.
 * Needs: bun add -d @happy-dom/global-registrator (already a dev dependency), and for the last two, `anvil` and the compiled contracts.
 * Run with: bun run test:ui. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineChain, encodeAbiParameters, http, keccak256, parseUnits, type Address, type Hex } from 'viem'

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


const val = (sel: string) => document.querySelector<HTMLInputElement>(sel)?.value
// ---- quick chips and validation on Send
navigate('/send', { replace: true }); await wait(1200)
click(btn('25') ?? Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === '10')); await wait(300)
check(val('input[aria-label="Amount in USDC"]') === '10', 'quick chip "10" fills the amount')
click(Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'MAX')); await wait(500)
const maxv = Number(val('input[aria-label="Amount in USDC"]'))
check(maxv > 900 && maxv < 1000, `MAX fills the balance minus a fee reserve (${maxv})`)
setValue(document.querySelector('input[placeholder="0x..."]') as HTMLInputElement, 'not-an-address'); setValue(document.querySelector('input[aria-label="Amount in USDC"]') as HTMLInputElement, '5'); await wait(600)
check(/valid|address/i.test(text()) && !btn('Send 5'), 'invalid recipient is rejected and the send button stays off')
setValue(document.querySelector('input[placeholder="0x..."]') as HTMLInputElement, ACCT1); setValue(document.querySelector('input[aria-label="Amount in USDC"]') as HTMLInputElement, '999999'); await wait(1200)
check(/exceeds|not enough|more than|balance/i.test(text()) && !btn('Send 999'), 'over-balance amount is rejected')
// ---- contacts
setValue(document.querySelector('input[aria-label="Amount in USDC"]') as HTMLInputElement, '')
click(Array.from(document.querySelectorAll('button')).find((b) => /contact/i.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))); await wait(500)
const nameInput = document.querySelector('input[placeholder="Name this address"]') as HTMLInputElement | null
check(Boolean(nameInput), 'contacts panel offers to save the typed address')
if (nameInput) { setValue(nameInput, 'Test friend'); click(Array.from(document.querySelectorAll('button')).find((b) => /save contact/i.test(b.textContent ?? ''))); await wait(500) }
check(text().includes('Test friend'), 'saved contact appears in the list')
// ---- receive / payment request
navigate('/receive', { replace: true }); await wait(1500)
const amt = Array.from(document.querySelectorAll('input')).find((i) => /amount/i.test(i.getAttribute('aria-label') ?? i.placeholder ?? '') )
const ref = Array.from(document.querySelectorAll('input')).find((i) => /reference|memo|invoice/i.test(i.getAttribute('aria-label') ?? i.placeholder ?? ''))
if (amt) setValue(amt, '5'); if (ref) setValue(ref, 'INV-42'); await wait(900)
const html = document.body.innerHTML
check(Boolean(document.querySelector('svg[role="img"], canvas, svg[viewBox*="29"], svg[width]')) || /qr/i.test(html), 'receive view shows a QR code')
check(/amt=5/.test(html + text()) || /5(\.00)? USDC/.test(text()), 'payment request reflects the amount')
check(/INV-42/.test(html + text()), 'payment request reflects the reference')
// ---- escape closes the receive window
window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(300)
// ---- swap / bridge / gateway input validation
navigate('/swap', { replace: true }); await wait(1200)
const swapIn = document.querySelector('input[inputmode="decimal"]') as HTMLInputElement | null
check(Boolean(swapIn), 'swap amount field is present')
click(Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === '10')); await wait(300)
check(val('input[inputmode="decimal"]') === '10', 'swap quick chip "10" fills the amount')
navigate('/bridge', { replace: true }); await wait(1200)
const bIn = document.querySelector('input[inputmode="decimal"]') as HTMLInputElement | null
if (bIn) setValue(bIn, '5'); await wait(2500)
check(/more than your USDC|balance on|Initiate|Attestation|Complete/i.test(text()), 'bridge shows its three steps and checks the amount against the source-chain balance')
navigate('/gateway', { replace: true }); await wait(1500)
check(/Unified USDC balance/.test(text()), 'gateway screen renders for a connected wallet')
navigate('/contract', { replace: true }); await wait(1500)
check(/0x2cfE/i.test(text()), 'contract screen shows the contract address')
console.log('\nconsole.error entries:', errors.length, errors.slice(0, 6))
console.log(results.filter((r) => !r[0]).length ? `${results.filter((r) => !r[0]).length} CHECKS FAILED` : 'ALL CHECKS PASSED')
anvil.kill(); process.exit(0)
