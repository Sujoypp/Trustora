import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { WagmiProvider } from 'wagmi'
import { QueryClientProvider } from '@tanstack/react-query'
import { ConnectKitProvider, useModal } from 'connectkit'
import { config } from '@/config'
import { queryClient } from '@/lib/queryClient'

export const OPEN_EVENT = 'trustora:open-connect'

/** Opens the wallet window now, and again every time the app asks for it. */
function Opener() {
  const { setOpen } = useModal()
  useEffect(() => {
    setOpen(true)
    const open = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, open)
    return () => window.removeEventListener(OPEN_EVENT, open)
  }, [setOpen])
  return null
}

let mounted = false

/**
 * Loads the wallet window (ConnectKit) only when someone first asks for it. It shares the app's wagmi config and
 * cache, so connecting here updates the whole app.
 */
export function mountConnectModal(): void {
  if (mounted) {
    window.dispatchEvent(new Event(OPEN_EVENT))
    return
  }
  mounted = true
  const host = document.createElement('div')
  host.id = 'connect-modal-root'
  document.body.appendChild(host)
  createRoot(host).render(
    <StrictMode>
      <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
          <ConnectKitProvider
            mode="dark"
            customTheme={{
            '--ck-font-family': "'Inter', system-ui, sans-serif",
            '--ck-overlay-background': 'rgba(2, 4, 8, 0.78)',
            '--ck-body-background': '#0d1320',
            '--ck-body-background-secondary': '#05070C',
            '--ck-body-background-tertiary': '#0d1320',
            '--ck-body-color': '#F8FAFC',
            '--ck-body-color-muted': '#94A3B8',
            '--ck-body-color-muted-hover': '#F8FAFC',
            '--ck-body-color-danger': '#FB7185',
            '--ck-body-color-valid': '#2dd4bf',
            '--ck-body-divider': 'rgba(255, 255, 255, 0.1)',
            '--ck-primary-button-background': '#3b82f6',
            '--ck-primary-button-color': '#FFFFFF',
            '--ck-secondary-button-background': '#0d1320',
            '--ck-secondary-button-color': '#F8FAFC',
            '--ck-focus-color': '#2dd4bf',
          }}
          >
            <Opener />
          </ConnectKitProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </StrictMode>,
  )
}
