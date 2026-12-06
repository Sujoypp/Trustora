export type NavId = 'dashboard' | 'gateway' | 'send' | 'receive' | 'swap' | 'bridge' | 'contract' | 'history' | 'settings'

export interface Crumb {
  label: string
  to?: string
}

export interface RouteDef {
  path: string
  nav: NavId
  title: string
  subtitle: string
  crumbs: Crumb[]
}

const DASH: Crumb = { label: 'Dashboard', to: '/' }

export const ROUTES: RouteDef[] = [
  { path: '/', nav: 'dashboard', title: 'Dashboard', subtitle: 'Your USDC balance and the five core modules.', crumbs: [{ label: 'Dashboard' }] },
  {
    path: '/gateway',
    nav: 'gateway',
    title: 'Circle Gateway',
    subtitle: 'One USDC balance across chains, settled onto Arc Mainnet when you need it.',
    crumbs: [DASH, { label: 'Circle Gateway' }],
  },
  {
    path: '/send',
    nav: 'send',
    title: 'Send & Receive',
    subtitle: 'Instant USDC transfers, QR codes and payment requests.',
    crumbs: [DASH, { label: 'Send & Receive' }],
  },
  {
    path: '/receive',
    nav: 'receive',
    title: 'Send & Receive',
    subtitle: 'Instant USDC transfers, QR codes and payment requests.',
    crumbs: [DASH, { label: 'Send & Receive' }],
  },
  {
    path: '/swap',
    nav: 'swap',
    title: 'Circle Swap',
    subtitle: 'Swap USDC, EURC and cirBTC on Arc Mainnet with a live rate preview.',
    crumbs: [DASH, { label: 'Circle Swap' }],
  },
  {
    path: '/bridge',
    nav: 'bridge',
    title: 'CCTP Bridge',
    subtitle: 'Move native USDC between Arc Mainnet and other chains with Circle CCTP.',
    crumbs: [DASH, { label: 'CCTP Bridge' }],
  },
  {
    path: '/contract',
    nav: 'contract',
    title: 'Smart Contract',
    subtitle: 'Status, holdings and execution details of the Trustora payment contract.',
    crumbs: [DASH, { label: 'Smart Contract' }],
  },
  {
    path: '/history',
    nav: 'history',
    title: 'Transaction History',
    subtitle: 'A searchable live log of your transfers, with digital receipts and exports.',
    crumbs: [DASH, { label: 'Transaction History' }],
  },
  {
    path: '/settings',
    nav: 'settings',
    title: 'Settings',
    subtitle: 'RPC status, wallet and local data.',
    crumbs: [DASH, { label: 'Settings' }],
  },
]

export function matchRoute(path: string): RouteDef | undefined {
  return ROUTES.find((r) => r.path === path)
}

/** Where "Back" goes when there is no earlier screen in this session. */
export function parentPath(route: RouteDef): string {
  const parents = route.crumbs.filter((c) => c.to)
  return parents.length > 0 ? parents[parents.length - 1].to! : '/'
}
