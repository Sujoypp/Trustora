/**
 * Clicks every enabled button on every screen (no wallet) and reports any that throw or log an error.
 * Needs: bun add -d @happy-dom/global-registrator (already a dev dependency), and for the last two, `anvil` and the compiled contracts.
 * Run with: bun run test:ui. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register({ url: 'http://localhost:5173/' })
const errors: string[] = []
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 260)); }
window.addEventListener('error', (e) => errors.push('UNCAUGHT ' + String((e).message).slice(0, 200)))
process.on('unhandledRejection', (r) => errors.push('UNHANDLED ' + String(r).slice(0, 200)))
localStorage.setItem('trustora:entered', '1')
const React = await import('react'); const { createRoot } = await import('react-dom/client')
const { WagmiProvider } = await import('wagmi'); const { QueryClientProvider } = await import('@tanstack/react-query')
const { config } = await import('../src/config'); const { default: App } = await import('../src/App'); const { queryClient } = await import('../src/lib/queryClient')
const { navigate } = await import('../src/lib/router')
document.body.innerHTML = '<div id="root"></div>'
const root = createRoot(document.getElementById('root')!)
root.render(React.createElement(WagmiProvider, { config }, React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(App))))
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
await wait(1500)
const routes = ['/', '/wallet', '/send', '/receive', '/swap', '/bridge', '/lending', '/escrow', '/deals', '/trust-score', '/passport', '/activity', '/contract', '/settings']
const label = (b: Element) => (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48) || '(icon button)'
let clicked = 0
const problems: string[] = []
for (const path of routes) {
  navigate(path, { replace: true }); await wait(1200)
  const labels = Array.from(document.querySelectorAll('button')).filter((b) => !(b).disabled).map(label)
  console.log(`\n${path}: ${labels.length} enabled buttons`)
  for (let i = 0; i < labels.length; i++) {
    navigate(path, { replace: true }); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(250)
    const btns = Array.from(document.querySelectorAll('button')).filter((b) => !(b).disabled)
    const b = btns[i]; if (!b) continue
    const before = errors.length
    try { (b).click() } catch (e) { errors.push('CLICK THREW ' + String(e)) }
    await wait(250); clicked++
    if (errors.length > before) problems.push(`${path} · "${label(b)}": ${errors.slice(before).join(' | ')}`)
  }
}
console.log(`\nclicked ${clicked} buttons across ${routes.length} screens`)
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'No button threw or logged an error.')
console.log('total console.error entries:', errors.length)
process.exit(0)
