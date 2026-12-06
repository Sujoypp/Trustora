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

console.log(process.exitCode ? `\n${passed} passed, some failed` : `\nALL ${passed} CHECKS PASSED`)
