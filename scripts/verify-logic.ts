/**
 * Checks the PDF receipt writer: structure, offsets, content, links, QR and hostile text.
 * Run with: bun run test:logic
 * The inputs below are fixtures built to exercise the writer. They never reach the app.
 */
import assert from 'node:assert/strict'
import type { Address } from 'viem'
import { buildReceiptPdfBytes, qrMatrix } from '../src/lib/receiptPdf'
import { gatewayEntryToPayment, parseGatewayLog } from '../src/lib/gatewayLog'
import { paymentToReceipt } from '../src/lib/receipt'
import type { ReceiptData } from '../src/lib/trustora'
import { dealState, lockedAmount, milestoneActions, nextStep, STATUS, type DealView, type MilestoneView } from '../src/lib/dealLogic'
import { computeReputation } from '../src/lib/reputation'

const ME = '0x1111111111111111111111111111111111111111' as Address
const A = '0x2222222222222222222222222222222222222222' as Address
const NOW = 1_800_000_000
const U = (n: number) => BigInt(Math.round(n * 1_000_000))

let passed = 0
const test = (name: string, fn: () => void | Promise<void>) =>
  Promise.resolve().then(fn).then(
    () => {
      passed++
      console.log(`PASS  ${name}`)
    },
    (e: unknown) => {
      console.error(`FAIL  ${name}\n      ${e instanceof Error ? e.message : String(e)}`)
      process.exitCode = 1
    },
  )

await test('receipt PDF: valid structure, content, links and QR', async () => {
  const receipt: ReceiptData = { txHash: `0x${'ab'.repeat(32)}`, blockNumber: 32_237_136n, sender: ME, recipient: A, rail: 'erc20', amountRaw: U(125.5), note: 'Invoice 42 (rent)', timestamp: NOW }
  const verifyUrl = `https://explorer.example/tx/${receipt.txHash}`
  const qr = await qrMatrix(verifyUrl)
  assert.ok(qr.length >= 21 && qr.every((r) => r.length === qr.length), 'square QR matrix')
  const bytes = buildReceiptPdfBytes(receipt, { network: 'Arc Mainnet', chainId: 5042, verifyUrl, explorerUrl: `https://explorer.example/tx/${receipt.txHash}`, qr })
  const pdf = new TextDecoder().decode(bytes)
  assert.ok(pdf.startsWith('%PDF-1.4'), 'header')
  assert.ok(pdf.trimEnd().endsWith('%%EOF'), 'trailer')
  // every xref entry must point at its object
  const table = pdf.slice(pdf.indexOf('xref\n'))
  const entries = [...table.matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]))
  assert.ok(entries.length >= 8)
  entries.forEach((offset, i) => assert.ok(pdf.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`))
  assert.equal(Number(/startxref\n(\d+)/.exec(pdf)?.[1]), pdf.indexOf('xref\n'), 'startxref')
  // the stream length must match the real stream
  const length = Number(/\/Length (\d+)/.exec(pdf)?.[1])
  const stream = pdf.slice(pdf.indexOf('stream\n') + 7, pdf.indexOf('\nendstream'))
  assert.equal(stream.length, length, 'stream length')
  assert.ok(stream.includes('125.50 USDC'), 'amount')
  assert.ok(stream.includes('CONFIRMED ON ARC MAINNET'), 'status')
  assert.ok(stream.includes(receipt.txHash.slice(0, 62)), 'transaction hash text')
  assert.ok(stream.includes('Invoice 42 \\(rent\\)'), 'note with escaped parentheses')
  assert.ok((stream.match(/ re f/g) ?? []).length > 100, 'QR modules are drawn')
  assert.equal((pdf.match(/\/Subtype \/Link/g) ?? []).length, 3, 'verification, explorer and QR links')
  assert.ok(pdf.includes(`/URI (${verifyUrl})`), 'verification link')
})

await test('receipt PDF: non-ASCII text cannot break the file', () => {
  const receipt: ReceiptData = { txHash: `0x${'cd'.repeat(32)}`, blockNumber: 1n, sender: ME, recipient: A, rail: 'native', amountRaw: 1n, note: 'caf\u00e9 \u2728 \\ ) ( end', timestamp: NOW }
  const pdf = new TextDecoder().decode(buildReceiptPdfBytes(receipt, { network: 'Arc Mainnet', chainId: 5042, verifyUrl: 'https://x.test/p', explorerUrl: 'https://x.test/t', qr: null }))
  assert.ok(pdf.includes('Paid with native USDC'))
  assert.equal(/[^\x00-\x7f]/.test(pdf), false)
  const length = Number(/\/Length (\d+)/.exec(pdf)?.[1])
  assert.equal(pdf.slice(pdf.indexOf('stream\n') + 7, pdf.indexOf('\nendstream')).length, length)
})

await test('gateway log: only well-formed entries load, and they become history rows with receipts', () => {
  const good = { hash: `0x${'ab'.repeat(32)}`, kind: 'settle', amount: '12.5', chain: 'Base', to: ME, at: 1_700_000_000, url: 'https://example.invalid/tx' }
  const bad = [{ hash: '0x123', kind: 'settle', amount: '1', chain: 'Base', at: 1 }, { hash: good.hash, kind: 'other', amount: '1', chain: 'Base', at: 1 }, null, 'text']
  assert.deepEqual(parseGatewayLog(JSON.stringify([good, ...bad])), [good])
  assert.deepEqual(parseGatewayLog('not json'), [])
  const p = gatewayEntryToPayment(good as never, ME)
  assert.equal(p.amountRaw, 12_500_000n)
  assert.equal(p.direction, 'received')
  assert.equal(p.label, 'Gateway settlement from Base to Arc')
  assert.equal(p.status, 'confirmed')
  const dep = gatewayEntryToPayment({ ...good, kind: 'deposit' } as never, ME)
  assert.equal(dep.direction, 'sent')
  assert.equal(dep.label, 'Gateway deposit from Base')
  const r = paymentToReceipt(p)
  assert.equal(r.label, p.label)
  assert.equal(r.explorerUrl, 'https://example.invalid/tx')
  assert.equal(r.txHash, good.hash)
})


// ---- escrow deal logic and reputation (fixtures are test inputs, not app data)
const BUYER = '0x1111111111111111111111111111111111111111' as Address
const SELLER = '0x2222222222222222222222222222222222222222' as Address
const ms = (over: Partial<MilestoneView> = {}): MilestoneView => ({ amount: 100_000_000n, dueAt: NOW + 86_400, deliveredAt: 0, stateAt: 0, status: STATUS.Funded, description: 'm', deliverableUri: '', refundReason: '', ...over })
const deal = (milestones: MilestoneView[], over: Partial<DealView> = {}): DealView => ({ id: 1n, buyer: BUYER, seller: SELLER, accepted: true, cancelled: false, createdAt: NOW - 1000, createdBlock: 1n, milestoneCount: milestones.length, total: milestones.reduce((s, m) => s + m.amount, 0n), title: 'Test deal', milestones, ...over })

await test('deal logic: locked amounts and deal state follow milestone status', () => {
  const d = deal([ms(), ms({ status: STATUS.Released }), ms({ status: STATUS.RefundRequested }), ms({ status: STATUS.Refunded })])
  assert.equal(lockedAmount(d), 200_000_000n)
  assert.equal(dealState(d), 'active')
  assert.equal(dealState(deal([ms({ status: STATUS.Released })])), 'completed')
  assert.equal(dealState(deal([ms()], { accepted: false })), 'awaiting-acceptance')
  assert.equal(lockedAmount(deal([ms()], { cancelled: true })), 0n)
  assert.equal(dealState(deal([ms()], { cancelled: true })), 'cancelled')
})

await test('deal logic: the seller must accept before anything else, and the buyer may cancel', () => {
  const d = deal([ms()], { accepted: false })
  assert.equal(nextStep(d, SELLER, NOW).primary?.kind, 'accept')
  assert.equal(nextStep(d, BUYER, NOW).primary?.kind, 'decline')
  assert.equal(nextStep(d, '0x3333333333333333333333333333333333333333', NOW).primary, null)
})

await test('deal logic: one clear next step per role through delivery, release and refund requests', () => {
  const funded = deal([ms()])
  assert.equal(nextStep(funded, SELLER, NOW).primary?.kind, 'deliver')
  assert.equal(nextStep(funded, BUYER, NOW).primary, null)
  const delivered = deal([ms({ status: STATUS.Delivered, deliveredAt: NOW - 10 })])
  assert.equal(nextStep(delivered, BUYER, NOW).primary?.kind, 'release')
  assert.equal(nextStep(delivered, SELLER, NOW).primary, null)
  const asked = deal([ms({ status: STATUS.RefundRequested, deliveredAt: NOW - 10, refundReason: 'late' })])
  assert.equal(nextStep(asked, SELLER, NOW).primary?.kind, 'approveRefund')
  assert.equal(nextStep(asked, BUYER, NOW).primary, null, 'the buyer waits for the seller to answer')
  assert.ok(milestoneActions(asked, 0, BUYER, NOW).some((a) => a.kind === 'cancelRefund'))
  assert.ok(milestoneActions(asked, 0, BUYER, NOW).some((a) => a.kind === 'release'), 'the buyer can still release instead')
  assert.ok(milestoneActions(asked, 0, SELLER, NOW).some((a) => a.kind === 'rejectRefund'))
})

await test('deal logic: the buyer may reclaim only never-delivered work after deadline plus 7 days', () => {
  const week = 7 * 86_400
  const open = deal([ms({ dueAt: NOW - week + 100 })])
  assert.ok(!milestoneActions(open, 0, BUYER, NOW).some((a) => a.kind === 'reclaim'), 'inside the grace period')
  const late = deal([ms({ dueAt: NOW - week - 100 })])
  assert.equal(nextStep(late, BUYER, NOW).primary?.kind, 'reclaim')
  assert.ok(!milestoneActions(late, 0, SELLER, NOW).some((a) => a.kind === 'deliver'), 'seller cannot first-deliver after the window')
  const deliveredLate = deal([ms({ status: STATUS.Delivered, deliveredAt: NOW - 5000, dueAt: NOW - week - 100 })])
  assert.ok(!milestoneActions(deliveredLate, 0, BUYER, NOW).some((a) => a.kind === 'reclaim'), 'delivered work is never reclaimable')
})

await test('reputation: no records means a zero score, and records build it up transparently', () => {
  const empty = computeReputation({ address: BUYER, deals: [], payments: [], nonce: 0 })
  assert.equal(empty.score, 0)
  assert.equal(empty.tier, 'New')
  assert.equal(empty.hasHistory, false)
  assert.ok(empty.badges.every((b) => !b.earned))
  const done = (id: bigint) => deal([ms({ status: STATUS.Released }), ms({ status: STATUS.Released })], { id })
  const rep = computeReputation({ address: BUYER, deals: [done(1n), done(2n), done(3n), done(4n), done(5n)], payments: [], nonce: 50 })
  assert.equal(rep.stats.completedDeals, 5)
  assert.equal(rep.stats.releasedMilestones, 10)
  assert.equal(rep.stats.settledVolume, 1_000_000_000n)
  assert.equal(rep.factors.find((f) => f.id === 'deals')?.points, 30)
  assert.equal(rep.factors.find((f) => f.id === 'milestones')?.points, 20)
  assert.equal(rep.factors.find((f) => f.id === 'volume')?.points, 15)
  assert.equal(rep.factors.find((f) => f.id === 'reliability')?.points, 10)
  assert.equal(rep.score, rep.factors.reduce((s, f) => s + f.points, 0))
  assert.equal(rep.score, 85)
  assert.equal(rep.tier, 'Trusted')
  for (const id of ['first-deal', 'five-deals', 'volume', 'reliable']) assert.ok(rep.badges.find((b) => b.id === id)?.earned, id)
  assert.ok(!rep.badges.find((b) => b.id === 'payer')?.earned)
})

await test('reputation: cancelled deals and refunds do not count as success', () => {
  const refunded = deal([ms({ status: STATUS.Refunded }), ms({ status: STATUS.Refunded }), ms({ status: STATUS.Refunded })])
  const rep = computeReputation({ address: BUYER, deals: [refunded, deal([ms()], { cancelled: true, id: 2n })], payments: [], nonce: 0 })
  assert.equal(rep.stats.completedDeals, 0)
  assert.equal(rep.stats.cancelledDeals, 1)
  assert.equal(rep.stats.refundedMilestones, 3)
  assert.equal(rep.factors.find((f) => f.id === 'reliability')?.points, 0)
  assert.ok(!rep.badges.find((b) => b.id === 'first-deal')?.earned)
})

console.log(process.exitCode ? `\n${passed} passed, some failed` : `\nALL ${passed} CHECKS PASSED`)
