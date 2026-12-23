import type { ComponentType } from 'react'

type Loader = () => Promise<{ default: ComponentType }>

// One loader per screen. The app lazy-loads with these same functions, so a prefetch fills the
// module cache and opening the screen later is instant.
export const loadReceipt = () => import('@/components/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
export const loadExchange: Loader = () => import('@/pages/ExchangePage').then((m) => ({ default: m.ExchangePage }))
export const loadGateway: Loader = () => import('@/pages/GatewayPage').then((m) => ({ default: m.GatewayPage }))
export const loadSwap: Loader = () => import('@/pages/SwapPage').then((m) => ({ default: m.SwapPage }))
export const loadBridge: Loader = () => import('@/pages/BridgePage').then((m) => ({ default: m.BridgePage }))
export const loadContract: Loader = () => import('@/pages/ContractPage').then((m) => ({ default: m.ContractPage }))
export const loadHistory: Loader = () => import('@/pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
export const loadSettings: Loader = () => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))

const ROUTE_LOADERS: Record<string, Loader> = {
  '/gateway': loadGateway,
  '/send': loadExchange,
  '/receive': loadExchange,
  '/swap': loadSwap,
  '/bridge': loadBridge,
  '/contract': loadContract,
  '/history': loadHistory,
  '/settings': loadSettings,
}

/** Starts loading one screen's code (safe to call repeatedly). */
export function prefetchRoute(path: string): void {
  void ROUTE_LOADERS[path]?.().catch(() => undefined)
}

/** Loads every screen while the browser is idle, so no navigation ever waits on the network. */
export function prefetchAllRoutes(): void {
  const run = () => {
    for (const path of Object.keys(ROUTE_LOADERS)) prefetchRoute(path)
    void loadReceipt().catch(() => undefined)
  }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2500 })
  else setTimeout(run, 800)
}
