export type NavId =
  | 'overview'
  | 'wallet'
  | 'escrow'
  | 'deals'
  | 'trustScore'
  | 'passport'
  | 'activity'
  | 'settings'
  | 'send'
  | 'receive'
  | 'swap'
  | 'bridge'
  | 'contract'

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

const OVERVIEW: Crumb = { label: 'Overview', to: '/' }
const WALLET: Crumb = { label: 'Wallet', to: '/wallet' }
const ACTIVITY: Crumb = { label: 'Activity', to: '/activity' }

export const ROUTES: RouteDef[] = [
  { path: '/', nav: 'overview', title: 'Overview', subtitle: 'Your USDC, your deals and your reputation in one place.', crumbs: [{ label: 'Overview' }] },
  { path: '/wallet', nav: 'wallet', title: 'Wallet', subtitle: 'Your USDC balance, what is locked in escrow, and everything you can do with it.', crumbs: [OVERVIEW, { label: 'Wallet' }] },
  { path: '/send', nav: 'send', title: 'Send & Receive', subtitle: 'Instant USDC transfers, QR codes and payment requests.', crumbs: [OVERVIEW, WALLET, { label: 'Send & Receive' }] },
  { path: '/receive', nav: 'receive', title: 'Send & Receive', subtitle: 'Instant USDC transfers, QR codes and payment requests.', crumbs: [OVERVIEW, WALLET, { label: 'Send & Receive' }] },
  { path: '/swap', nav: 'swap', title: 'Circle Swap', subtitle: 'Swap USDC, EURC and cirBTC on Arc Mainnet with a live rate preview.', crumbs: [OVERVIEW, WALLET, { label: 'Circle Swap' }] },
  { path: '/bridge', nav: 'bridge', title: 'CCTP V2 Bridge', subtitle: 'Move native USDC between Arc Mainnet and other chains with Circle CCTP.', crumbs: [OVERVIEW, WALLET, { label: 'CCTP V2 Bridge' }] },
  { path: '/escrow', nav: 'escrow', title: 'Escrow', subtitle: 'Create a milestone deal. The USDC is locked until you release it.', crumbs: [OVERVIEW, { label: 'Escrow' }] },
  { path: '/deals', nav: 'deals', title: 'My Deals', subtitle: 'Every deal you take part in, with its milestones and your next step.', crumbs: [OVERVIEW, { label: 'My Deals' }] },
  { path: '/trust-score', nav: 'trustScore', title: 'Trust Score', subtitle: 'A reputation score calculated only from real onchain records.', crumbs: [OVERVIEW, { label: 'Trust Score' }] },
  { path: '/passport', nav: 'passport', title: 'Trust Passport', subtitle: 'A public, verifiable profile for any wallet.', crumbs: [OVERVIEW, { label: 'Trust Passport' }] },
  { path: '/activity', nav: 'activity', title: 'Activity', subtitle: 'A searchable live log of your transfers, with digital receipts and exports.', crumbs: [OVERVIEW, { label: 'Activity' }] },
  { path: '/contract', nav: 'contract', title: 'Smart Contract', subtitle: 'Status, holdings and execution details of the Trustora payment contract.', crumbs: [OVERVIEW, ACTIVITY, { label: 'Smart Contract' }] },
  { path: '/settings', nav: 'settings', title: 'Settings', subtitle: 'RPC status, wallet and local data.', crumbs: [OVERVIEW, { label: 'Settings' }] },
]

export function matchRoute(path: string): RouteDef | undefined {
  return ROUTES.find((r) => r.path === path)
}

/** Which main menu item a screen belongs to. */
export function menuItemFor(nav: NavId | undefined): NavId | undefined {
  if (nav === 'send' || nav === 'receive' || nav === 'swap' || nav === 'bridge') return 'wallet'
  if (nav === 'contract') return 'activity'
  return nav
}

/** Where "Back" goes when there is no earlier screen in this session. */
export function parentPath(route: RouteDef): string {
  const parents = route.crumbs.filter((c) => c.to)
  return parents.length > 0 ? parents[parents.length - 1].to! : '/'
}
