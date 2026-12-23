import type { ReactNode } from 'react'
import { useAccount } from 'wagmi'

/** Starts the wallet window. Its code is fetched on first use (or warmed up when the browser is idle). */
export function openConnectModal(): void {
  void import('@/connectModalRoot').then((m) => m.mountConnectModal())
}

/** Warms the wallet window's code so the first click opens it without a wait. */
export function warmConnectModal(): void {
  const run = () => void import('@/connectModalRoot').catch(() => undefined)
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

/** Same shape as ConnectKit's custom button, so call sites stay the same: it hands you a function that opens the wallet window. */
function Custom({ children }: { children: (props: { show: () => void; isConnecting: boolean }) => ReactNode }) {
  const { isConnecting } = useAccount()
  return <>{children({ show: openConnectModal, isConnecting })}</>
}

export const ConnectKitButton = { Custom }

/** Same shape as ConnectKit's useModal for the one thing the app uses it for: opening the wallet window. */
export function useModal() {
  return { setOpen: (open: boolean) => (open ? openConnectModal() : undefined) }
}
