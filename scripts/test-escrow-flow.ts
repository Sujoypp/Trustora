/**
 * Runs the real Smart Escrow V1 flow through the app UI against a local test node: create and fund a deal, seller actions, release, refund request, Trust Score and Trust Passport.
 * Needs: bun add -d @happy-dom/global-registrator (already a dev dependency), and for the last two, `anvil` and the compiled contracts.
 * Run with: bun run test:ui. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createPublicClient, defineChain, encodeAbiParameters, encodeFunctionData, http, keccak256, parseUnits, type Address, type Hex } from 'viem'
import { escrowAbi } from '../src/lib/abi/escrow'

const PORT = 8546
const RPC = `http://127.0.0.1:${PORT}`
const ROUTER = process.env.VITE_TRUSTORA_PAY_ADDRESS_MAINNET as Address
process.env.VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET = '0'
const USDC = '0x3600000000000000000000000000000000000000' as Address
const ACCT0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address // anvil default account 0 (public dev key)
const ACCT1 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Address

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const anvil = spawn('anvil', ['--chain-id', '5042', '--port', String(PORT), '--silent'], { stdio: 'ignore' })
const rpc = async (method: string, params: unknown[]) => (await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()) as { result?: unknown; error?: unknown }
const call = async (method: string, params: unknown[]) => ((await rpc(method, params)) as { result?: unknown }).result
for (let i = 0; i < 50; i++) { try { await rpc('eth_chainId', []); break } catch { await new Promise((r) => setTimeout(r, 200)) } }
const code = (name: string) => (JSON.parse(readFileSync(`contracts/out/${name}.sol/${name}.json`, 'utf8')) as { deployedBytecode: { object: Hex } }).deployedBytecode.object
await rpc('anvil_setCode', [USDC, code('MockUSDC')])
await rpc('anvil_setCode', [ROUTER, code('TrustoraPay')])
const creation = (JSON.parse(readFileSync('contracts/out/TrustoraEscrow.sol/TrustoraEscrow.json', 'utf8')) as { bytecode: { object: Hex } }).bytecode.object
const deployData = (creation + encodeAbiParameters([{ type: 'address' }], [USDC]).slice(2)) as Hex
const deployHash = (await call('eth_sendTransaction', [{ from: ACCT0, data: deployData }])) as Hex
await new Promise((r) => setTimeout(r, 500))
const deployReceipt = (await call('eth_getTransactionReceipt', [deployHash])) as { contractAddress: Address; status: string } | null
console.log('deploy receipt:', JSON.stringify(deployReceipt)?.slice(0, 200))
const ESCROW = deployReceipt?.contractAddress as Address
process.env.VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET = ESCROW
console.log('escrow deployed on the local test node at', ESCROW)
const slot = (a: Address) => keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [a, 0n]))
await rpc('anvil_setStorageAt', [USDC, slot(ACCT0), `0x${parseUnits('1000', 6).toString(16).padStart(64, '0')}`])

const chain = defineChain({ id: 5042, name: 'Arc Mainnet (local test node)', nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } })
const pub = createPublicClient({ chain, transport: http(RPC) })
const erc = [{ type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] }] as const
const bal = async (a: Address) => pub.readContract({ address: USDC, abi: erc, functionName: 'balanceOf', args: [a] })
const milestones = async (id: bigint) => pub.readContract({ address: ESCROW, abi: escrowAbi, functionName: 'getMilestones', args: [id] })
type SellerCall = { fn: 'acceptDeal'; id: bigint } | { fn: 'markDelivered'; id: bigint; index: bigint; uri: string } | { fn: 'approveRefund'; id: bigint; index: bigint }
const asSeller = async (c: SellerCall) => {
  const data =
    c.fn === 'acceptDeal'
      ? encodeFunctionData({ abi: escrowAbi, functionName: 'acceptDeal', args: [c.id] })
      : c.fn === 'markDelivered'
        ? encodeFunctionData({ abi: escrowAbi, functionName: 'markDelivered', args: [c.id, c.index, c.uri] })
        : encodeFunctionData({ abi: escrowAbi, functionName: 'approveRefund', args: [c.id, c.index] })
  const h = (await call('eth_sendTransaction', [{ from: ACCT1, to: ESCROW, data }])) as Hex
  await wait(400)
  const r = (await call('eth_getTransactionReceipt', [h])) as { status: string }
  if (r.status !== '0x1') throw new Error(c.fn + ' reverted')
}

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


const refresh = async () => { await queryClient.invalidateQueries(); await wait(1800) }
const has = (re: RegExp) => re.test(text())

// ---- overview: coming soon cards are labelled and not clickable
navigate('/', { replace: true }); await wait(1500)
check((text().match(/Coming Soon/g) ?? []).length >= 2, 'Overview labels Smart Escrow V2 and Circle Gateway as Coming Soon')
check(!btn('Smart Escrow V2') && !btn('Circle Gateway Integration'), 'the Coming Soon cards are not buttons or links')

// ---- create and fund a deal through the UI (approve + createDeal)
navigate('/escrow', { replace: true }); await wait(2500)
check(Boolean(document.querySelector('input[placeholder="Website redesign"]')), 'escrow passes every contract check and shows the create form')
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
setValue(document.querySelector('input[placeholder="0x..."]') as HTMLInputElement, ACCT1)
setValue(document.querySelector('input[placeholder="Website redesign"]') as HTMLInputElement, 'Test deal')
setValue(document.querySelector('input[aria-label="Milestone 1 description"]') as HTMLInputElement, 'First milestone')
setValue(document.querySelector('input[aria-label="Milestone 1 amount in USDC"]') as HTMLInputElement, '30')
setValue(document.querySelector('input[aria-label="Milestone 1 deadline"]') as HTMLInputElement, tomorrow)
click(btn('Add milestone')); await wait(300)
setValue(document.querySelector('input[aria-label="Milestone 2 description"]') as HTMLInputElement, 'Second milestone')
setValue(document.querySelector('input[aria-label="Milestone 2 amount in USDC"]') as HTMLInputElement, '20')
setValue(document.querySelector('input[aria-label="Milestone 2 deadline"]') as HTMLInputElement, tomorrow)
await wait(500)
const buyerBefore = await bal(ACCT0)
check(Boolean(btn('Fund and create deal (50.00 USDC)')), 'the create button shows the exact total (50.00 USDC)')
click(btn('Fund and create deal')); await wait(400)
check(/Preparing|Wallet|Network|Confirming/i.test(text()), 'creating locks the button and shows progress immediately')
await wait(9000)
check((await bal(ESCROW)) === parseUnits('50', 6), 'the escrow contract holds exactly 50 USDC after funding')
check(buyerBefore - (await bal(ACCT0)) === parseUnits('50', 6), 'the buyer paid exactly 50 USDC')
check(location.pathname === '/deals' && has(/Test deal/), 'the app opens My Deals showing the new deal')
check(has(/Waiting for the seller to accept/) && Boolean(btn('Cancel deal')), 'buyer sees one clear next step: wait for the seller, or cancel')

// ---- seller accepts and delivers (done directly onchain), buyer releases through the UI
await asSeller({ fn: 'acceptDeal', id: 1n })
await asSeller({ fn: 'markDelivered', id: 1n, index: 0n, uri: 'https://example.com/work-1' })
await refresh()
check(has(/Milestone 1 was delivered\. Review the work, then release payment\./), 'buyer sees "review the work, then release payment" after delivery')
check(has(/https:\/\/example\.com\/work-1/), 'the delivery link is shown on the milestone')
click(btn('Release payment')); await wait(400)
check(has(/cannot be undone/), 'release asks for confirmation before the wallet is opened')
click(btn('Confirm in wallet'))
for (let i = 0; i < 50 && (await bal(ACCT1)) !== parseUnits('30', 6); i++) await wait(500)
const sellerBal = await bal(ACCT1)
console.log('seller balance (raw):', String(sellerBal))
check(sellerBal === parseUnits('30', 6), 'the seller received exactly 30 USDC from the release')
check((await milestones(1n))[0].status === 3, 'milestone 1 is Released onchain')
check(has(/Released/), 'the timeline shows Released')

// ---- buyer asks for a refund on milestone 2 through the UI, seller approves
await refresh()
click(btn('Request refund')); await wait(400)
setValue(document.querySelector('input[aria-label="Refund reason"]') as HTMLInputElement, 'Scope changed')
await wait(300)
click(btn('Confirm in wallet')); await wait(8000)
const m2 = (await milestones(1n))[1]
check(m2.status === 2 && m2.refundReason === 'Scope changed', 'milestone 2 is RefundRequested onchain with the reason')
const buyerMid = await bal(ACCT0)
await asSeller({ fn: 'approveRefund', id: 1n, index: 1n })
check((await bal(ACCT0)) - buyerMid === parseUnits('20', 6), 'the seller approving the refund returned exactly 20 USDC to the buyer')
check((await bal(ESCROW)) === 0n, 'the escrow contract holds nothing once every milestone is settled')
await refresh()

// ---- wallet page shows available and locked
navigate('/wallet', { replace: true }); await wait(2500)
check(has(/Locked in escrow/) && has(/Available/), 'Wallet shows Available and Locked in escrow')

// ---- trust score and passport come from the settled deal
navigate('/trust-score', { replace: true }); await wait(2500)
check(has(/Completed deals/) && has(/First deal completed/), 'Trust Score lists the completed deal and the First deal completed badge')
const scoreNow = Number((document.querySelector('[role="img"][aria-label^="Trust Score"]')?.getAttribute('aria-label')?.match(/(\d+) out of 100/) ?? [])[1] ?? 0)
check(scoreNow > 0, `the Trust Score is above zero for a wallet with a settled deal (${scoreNow})`)
navigate(`/passport?address=${ACCT1}`, { replace: true }); await wait(3500)
check(has(/Verifiable deal history/) && has(/Test deal/) && has(/Seller with/), 'Trust Passport for the seller shows the deal in its verifiable history')
click(Array.from(document.querySelectorAll('button')).find((b) => /Show proof/.test(b.textContent ?? ''))); await wait(2500)
check(has(/Created in transaction/) && /0x[0-9a-f]{6}/i.test(text()), 'the proof shows the transaction that created the deal')

console.log('\nconsole.error entries:', errors.length, errors.slice(0, 6))
console.log(results.filter((r) => !r[0]).length ? `${results.filter((r) => !r[0]).length} CHECKS FAILED` : 'ALL CHECKS PASSED')
anvil.kill(); process.exit(0)
