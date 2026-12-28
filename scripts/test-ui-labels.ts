/**
 * Checks the cleaned-up interface: no Multisig Guard or gas-toggle rows, the theme switch in the top bar on every screen,
 * no Beta or Preview badges on tiles, tabs and panels, and honest status labels. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register({ url: 'http://localhost:5173/' })
const errors: string[] = []
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 200)) }
const React = await import('react'); const { createRoot } = await import('react-dom/client')
const { WagmiProvider } = await import('wagmi'); const { QueryClientProvider } = await import('@tanstack/react-query')
const { config } = await import('../src/config'); const { default: App } = await import('../src/App'); const { queryClient } = await import('../src/lib/queryClient')
const { navigate } = await import('../src/lib/router')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = () => document.body.textContent ?? ''
const byText = (sel: string, t: string) => Array.from(document.querySelectorAll(sel)).find((e) => (e.textContent ?? '').replace(/\s+/g, ' ').includes(t)) as HTMLElement | undefined
const results: [boolean, string][] = []
const check = (ok: boolean, name: string) => { results.push([ok, name]); console.log(ok ? 'PASS' : 'FAIL', name) }

localStorage.clear()
document.body.innerHTML = '<div id="root"></div>'
createRoot(document.getElementById('root')!).render(React.createElement(WagmiProvider, { config }, React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(App))))
await wait(1800)

const toggleIn = (selector: string) => document.querySelector(`${selector} button[aria-label^="Switch to"]`)
check(!!toggleIn('header'), 'landing: the theme switch is in the top bar')
check(!/\bBeta\b/.test(document.querySelector('main')?.textContent?.split('What is live')[0] ?? ''), 'landing: no Beta badge on the feature tiles')
check(text().includes('Coming Soon') && text().includes('Setup needed'), 'landing: Coming Soon and Setup needed labels are still shown')
check(/\bBeta\b/.test(text()), 'landing: the status board still states which features are Beta')

localStorage.setItem('trustora:entered', '1')
const routes = ['/', '/wallet', '/send', '/receive', '/swap', '/bridge', '/lending', '/escrow', '/deals', '/trust-score', '/passport', '/activity', '/contract', '/settings']
await wait(300)
let missing = 0
let badges = 0
let removed = 0
for (const r of routes) {
  navigate(r, { replace: true })
  await wait(600)
  if (!toggleIn('header')) missing++
  if (/Multisig|2-of-2|Pay network gas|Preview/.test(text())) removed++
  if (r !== '/' && /\bBeta\b/i.test(text())) badges++
}
check(missing === 0, `the theme switch is in the top bar on all ${routes.length} screens`)
check(removed === 0, 'no Multisig Guard, gas toggle or Preview text on any screen')
check(badges === 0, 'no Beta badge on any app screen')

navigate('/swap', { replace: true }); await wait(600)
byText('button', 'Uniswap')?.click(); await wait(500)
check(text().includes('Swap with Uniswap') && !/\bBeta\b/.test(text()), 'the Uniswap panel opens with no Beta badge')
navigate('/bridge', { replace: true }); await wait(600)
byText('button', 'Across')?.click(); await wait(500)
check(text().includes('Setup needed') && !document.querySelector('a[href*="across"] ~ button'), 'Across stays labelled Setup needed and sends no transaction')
check(!!byText('a', 'Open Across in a new tab'), 'Across offers only a plain external link')

navigate('/swap', { replace: true }); await wait(600)
check(!!document.querySelector('header button[aria-label^="Switch to"]'), 'the theme switch stays in the top bar on the swap hub')
const before = document.documentElement.getAttribute('data-theme')
;(document.querySelector('header button[aria-label^="Switch to"]') as HTMLElement).click(); await wait(300)
check(document.documentElement.getAttribute('data-theme') !== before, 'the top-bar switch changes the theme')

const fails = results.filter(([ok]) => !ok).length
console.log(`\nconsole.error entries: ${errors.length}`, errors.slice(0, 3))
console.log(fails === 0 ? 'ALL CHECKS PASSED' : `${fails} CHECKS FAILED`)
process.exit(fails === 0 ? 0 : 1)
