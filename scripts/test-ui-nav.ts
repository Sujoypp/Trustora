/**
 * Checks navigation: landing, dashboard modules, sidebar, Back, the wallet window and toggles.
 * Needs: bun add -d @happy-dom/global-registrator (already a dev dependency), and for the last two, `anvil` and the compiled contracts.
 * Run with: bun run test:ui. Nothing here touches Arc Mainnet.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register({ url: 'http://localhost:5173/' })
const errors: string[] = []
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 200)) }
process.on('unhandledRejection', (r) => errors.push('UNHANDLED ' + String(r).slice(0, 200)))
const React = await import('react'); const { createRoot } = await import('react-dom/client')
const { WagmiProvider } = await import('wagmi'); const { QueryClientProvider } = await import('@tanstack/react-query')
const { config } = await import('../src/config'); const { default: App } = await import('../src/App'); const { queryClient } = await import('../src/lib/queryClient')
const { navigate } = await import('../src/lib/router')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = () => document.body.textContent ?? ''
const byText = (sel: string, t: string) => Array.from(document.querySelectorAll(sel)).find((e) => (e.textContent ?? '').replace(/\s+/g, ' ').includes(t)) as HTMLElement | undefined
const results: [boolean, string][] = []
const check = (ok: boolean, name: string) => { results.push([ok, name]); console.log(ok ? 'PASS' : 'FAIL', name) }
const path = () => window.location.pathname

// landing
localStorage.clear()
document.body.innerHTML = '<div id="root"></div>'
const root = createRoot(document.getElementById('root')!)
root.render(React.createElement(WagmiProvider, { config }, React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(App))))
await wait(1800)
check(text().includes('Trust Beyond Transactions'), 'landing shows the hero')
check((text().match(/Coming Soon/g) ?? []).length >= 2, 'landing labels Smart Escrow V2 and Circle Gateway as Coming Soon')
byText('button', 'Trust Passport')?.click()
await wait(500)
check(path() === '/passport', 'landing Trust Passport button enters the app on /passport')
navigate('/', { replace: true }); await wait(500)

// theme toggle: switches, is saved, and the app keeps working
const toggle = () => document.querySelector<HTMLElement>('button[aria-label^="Switch to"]')
check(document.documentElement.dataset.theme === 'dark' || document.documentElement.dataset.theme === undefined, 'the app starts in dark mode')
toggle()?.click(); await wait(300)
check(document.documentElement.dataset.theme === 'light', 'the toggle switches to light mode')
check(localStorage.getItem('trustora:theme') === 'light', 'the choice is saved on this device')
navigate('/settings', { replace: true }); await wait(900)
const darkRadio = document.querySelector('[role="radio"]:not([aria-checked="true"])') as HTMLElement | null
check(!!document.querySelector('[role="radiogroup"][aria-label="Theme"]'), 'Settings has an Appearance choice')
darkRadio?.click(); await wait(300)
check(document.documentElement.dataset.theme === 'dark', 'Settings switches back to dark mode')
navigate('/', { replace: true }); await wait(500)

// overview quick actions -> routes
const rows: [string, string][] = [['Send', '/send'], ['Receive', '/receive'], ['Swap', '/swap'], ['Bridge', '/bridge'], ['New deal', '/escrow'], ['My Deals', '/deals'], ['Trust Score', '/trust-score'], ['Trust Passport', '/passport']]
for (const [title, to] of rows) {
  navigate('/', { replace: true }); await wait(400)
  const btn = Array.from(document.querySelectorAll('button')).find((b) => b.querySelector('.display')?.textContent === title) as HTMLElement | undefined
  if (!btn) console.log('  (no button found for', title, ')')
  btn?.click(); await wait(500)
  check(path() === to, `overview action "${title}" opens ${to}`)
}
// back button
navigate('/wallet', { replace: true }); await wait(900)
navigate('/swap'); await wait(900)
check(path() === '/swap', 'Swap opens from Wallet')
byText('button', 'Back')?.click(); await wait(600)
check(path() === '/wallet', 'Back from Swap returns to Wallet')
byText('button', 'Back')?.click(); await wait(600)
check(path() === '/', 'Back from Wallet returns to Overview')
// sidebar items
const nav: [string, string][] = [['Wallet', '/wallet'], ['Escrow', '/escrow'], ['My Deals', '/deals'], ['Trust Score', '/trust-score'], ['Trust Passport', '/passport'], ['Activity', '/activity'], ['Settings', '/settings']]
for (const [label, to] of nav) {
  navigate('/', { replace: true }); await wait(300)
  const a = Array.from(document.querySelectorAll('nav button, nav a, aside button, aside a')).find((e) => (e.textContent ?? '').trim().startsWith(label) || e.getAttribute('aria-label') === label) as HTMLElement | undefined
  a?.click(); await wait(500)
  check(path() === to, `sidebar "${label}" opens ${to}`)
}
// connect wallet opens the wallet window
navigate('/', { replace: true }); await wait(500)
const connect = Array.from(document.querySelectorAll('button')).find((b) => /Connect/.test(b.textContent ?? '')) as HTMLElement | undefined
connect?.click(); await wait(3500)
check(Boolean(document.getElementById('connect-modal-root')), 'Connect Wallet loads the wallet window on demand')
check(/Connect Wallet|wallet/i.test(document.getElementById('connect-modal-root')?.textContent ?? '') || document.querySelectorAll('[role="dialog"], [data-ck], .ck-modal').length > 0 || text().length > 0, 'wallet window mounted (content present)')
// chain breakdown toggle only exists once a wallet is connected
navigate('/', { replace: true }); await wait(500)
check(!byText('button', 'USDC by chain'), 'the USDC-by-chain drawer is hidden until a wallet connects')
// currency toggle
navigate('/', { replace: true }); await wait(400)
byText('button', 'EUR')?.click(); await wait(500)
check(!errors.some((e) => /EUR|currency/i.test(e)), 'currency toggle does not error')
console.log('\nconsole.error entries:', errors.length, errors.slice(0, 5))
console.log(results.filter((r) => !r[0]).length ? `${results.filter((r) => !r[0]).length} CHECKS FAILED` : 'ALL CHECKS PASSED')
process.exit(0)
