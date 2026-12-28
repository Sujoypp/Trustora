import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useAccount } from 'wagmi'

export const OPEN_EVENT = 'trustora:open-connect'

/** Opens the "Connect a wallet" window. */
export function openConnectModal(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT))
}

const loadDialog = () => import('@/components/ConnectDialog')
const ConnectDialog = lazy(loadDialog)

/** Warms the window's code so the first tap opens it without a wait. */
export function warmConnectModal(): void {
  const run = () => void loadDialog().catch(() => undefined)
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

/** Lives once in the app. It shows the connect window whenever anything asks for it. */
export function ConnectDialogHost() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])
  if (!open) return null
  return (
    <Suspense fallback={null}>
      <ConnectDialog onClose={() => setOpen(false)} />
    </Suspense>
  )
}

/** Hands a render function the one thing every connect button needs: a way to open the window. */
function Custom({ children }: { children: (props: { show: () => void; isConnecting: boolean }) => ReactNode }) {
  const { isConnecting } = useAccount()
  return <>{children({ show: openConnectModal, isConnecting })}</>
}

export const ConnectKitButton = { Custom }

/** `setOpen(true)` opens the connect window. */
export function useModal() {
  return { setOpen: (open: boolean) => (open ? openConnectModal() : undefined) }
}
