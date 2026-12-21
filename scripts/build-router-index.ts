/**
 * Builds public/router-index.json: every PaymentSent event the payment router has emitted so far.
 * The app loads this file first, so a new visitor only scans the few blocks since it was built instead of
 * the router's whole lifetime. Run it before each deploy (and any time you like): `bun run index:router`.
 * Read-only: nothing is signed or sent.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, http, isAddress } from 'viem'
import { requireChain } from '../src/onchain-facts'
import { scanAllPaymentLogs } from '../src/lib/historyScan'

const router = process.env.VITE_TRUSTORA_PAY_ADDRESS_MAINNET
const fromBlock = process.env.VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET
if (!router || !isAddress(router) || !fromBlock) {
  console.error('Set VITE_TRUSTORA_PAY_ADDRESS_MAINNET and VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET in .env first.')
  process.exit(1)
}
const chain = requireChain(5042)
const client = createPublicClient({ transport: http(chain.rpcUrls[0] ?? '', { retryCount: 1, retryDelay: 900, timeout: 15_000 }) })
if ((await client.getChainId()) !== 5042) {
  console.error('The RPC is not Arc Mainnet (chain id 5042). Nothing was written.')
  process.exit(1)
}

const head = await client.getBlockNumber()
const started = Date.now()

// Continue from the previous index when it is for the same router, so a refresh only scans the new blocks.
interface IndexedEvent { txHash: string; blockNumber: string; logIndex: number; sender: string; recipient: string; token: string; amount: string; note: string; timestamp: string }
let previous: IndexedEvent[] = []
let start = BigInt(fromBlock)
if (existsSync('public/router-index.json')) {
  try {
    const old = JSON.parse(readFileSync('public/router-index.json', 'utf8')) as { chainId?: number; router?: string; fromBlock?: string; scannedTo?: string; events?: IndexedEvent[] }
    if (old.chainId === 5042 && old.router?.toLowerCase() === router.toLowerCase() && old.fromBlock === fromBlock && old.scannedTo && Array.isArray(old.events)) {
      previous = old.events
      start = BigInt(old.scannedTo) + 1n
      console.log(`Continuing from block ${start} (${previous.length} events already indexed).`)
    }
  } catch {
    // An unreadable file means a full rebuild.
  }
}
const WINDOW = 300_000n
const toEvents = (logs: Awaited<ReturnType<typeof scanAllPaymentLogs>>): IndexedEvent[] =>
  logs.flatMap((l) => {
    const a = l.args
    if (!l.transactionHash || l.blockNumber === null || l.logIndex === null || !a.sender || !a.recipient || !a.token || a.amount === undefined || a.timestamp === undefined) return []
    return [{ txHash: l.transactionHash, blockNumber: l.blockNumber.toString(), logIndex: l.logIndex, sender: a.sender, recipient: a.recipient, token: a.token, amount: a.amount.toString(), note: a.note ?? '', timestamp: a.timestamp.toString() }]
  })

mkdirSync('public', { recursive: true })
const events: IndexedEvent[] = [...previous]
const seen = new Set(events.map((e) => `${e.txHash}-${e.logIndex}`))
let cursor = start
// Save after every window, so a rate-limit failure keeps the progress and the next run continues from there.
while (cursor <= head) {
  const end = cursor + WINDOW - 1n > head ? head : cursor + WINDOW - 1n
  const logs = await scanAllPaymentLogs(client, router, cursor, end, () => process.stdout.write('.'))
  for (const e of toEvents(logs)) {
    const k = `${e.txHash}-${e.logIndex}`
    if (!seen.has(k)) {
      seen.add(k)
      events.push(e)
    }
  }
  writeFileSync('public/router-index.json', JSON.stringify({ chainId: 5042, router, fromBlock, scannedTo: end.toString(), generatedAt: new Date().toISOString(), events }))
  console.log(` saved up to block ${end}`)
  cursor = end + 1n
}
console.log(`Done: public/router-index.json holds ${events.length} events up to block ${head} (${Math.round((Date.now() - started) / 1000)}s)`)
