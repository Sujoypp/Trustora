import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useConnect, type Connector } from 'wagmi'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, Check, Copy, ExternalLink, Loader2, Wallet, X } from 'lucide-react'
import { walletConnectEnabled } from '@/config'
import { NETWORK_NAME } from '@/lib/trustora'

type View = 'list' | 'connecting' | 'walletconnect' | 'error'

/** Turns a wallet error into one plain sentence. */
function friendly(error: unknown): string {
  const e = error as { code?: number; name?: string; message?: string }
  const text = `${e?.name ?? ''} ${e?.message ?? ''}`.toLowerCase()
  if (e?.code === 4001 || text.includes('reject') || text.includes('denied') || text.includes('closed modal')) return 'You closed the request in your wallet. Try again when you are ready.'
  if (e?.code === -32002 || text.includes('already pending')) return 'Your wallet already has a request open. Open it and approve or close it, then try again.'
  if (text.includes('providernotfound') || text.includes('provider not found')) return 'That wallet is not available in this browser.'
  return 'Could not connect. Unlock your wallet, then try again.'
}

const isCoarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

/** The wallets this browser can actually use: every detected browser wallet, plus WalletConnect when it is configured. */
function usable(connectors: readonly Connector[]): { wallets: Connector[]; walletConnect: Connector | undefined } {
  const injected = connectors.filter((c) => c.type === 'injected')
  const named = injected.filter((c) => c.id !== 'injected')
  const generic = injected.find((c) => c.id === 'injected')
  const hasEthereum = typeof window !== 'undefined' && Boolean((window as { ethereum?: unknown }).ethereum)
  return {
    wallets: named.length > 0 ? named : generic && hasEthereum ? [generic] : [],
    walletConnect: connectors.find((c) => c.id === 'walletConnect'),
  }
}

function WalletIcon({ connector }: { connector: Connector }) {
  return connector.icon ? (
    <img src={connector.icon} alt="" className="size-8 shrink-0 rounded-lg" />
  ) : (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: 'var(--w-06)' }}>
      <Wallet className="size-4" aria-hidden="true" />
    </span>
  )
}

/**
 * The "Connect a wallet" window. It lists the wallets found in this browser, offers WalletConnect (QR code and phone
 * deep link) when a project id is configured, and explains clearly when nothing is available.
 */
export default function ConnectDialog({ onClose }: { onClose: () => void }) {
  const { connectors, connectAsync, reset } = useConnect()
  const [view, setView] = useState<View>('list')
  const [active, setActive] = useState<Connector | null>(null)
  const [message, setMessage] = useState('')
  const [uri, setUri] = useState('')
  const [copied, setCopied] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const { wallets, walletConnect } = usable(connectors)

  // Escape closes, the page behind does not scroll, and focus moves into the window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.querySelector<HTMLElement>('button, a')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  const back = () => {
    reset()
    setView('list')
    setActive(null)
    setUri('')
    setMessage('')
  }

  const connect = async (connector: Connector) => {
    setActive(connector)
    setMessage('')
    setUri('')
    setView(connector.id === 'walletConnect' ? 'walletconnect' : 'connecting')
    try {
      if (connector.id === 'walletConnect') {
        const provider = (await connector.getProvider()) as { on: (event: string, fn: (value: string) => void) => void }
        provider.on('display_uri', setUri)
      }
      await connectAsync({ connector })
      onClose()
    } catch (e) {
      setMessage(friendly(e))
      setView('error')
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(uri)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setMessage('Could not copy. Select the link and copy it by hand.')
    }
  }

  const title = view === 'list' ? 'Connect a wallet' : active?.name ?? 'Connect a wallet'
  const nothing = wallets.length === 0 && !walletConnect

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <button type="button" className="absolute inset-0 cursor-default" style={{ background: 'var(--scrim)' }} onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div ref={panel} className="sheet-in glass relative w-full max-w-md p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5" style={{ borderRadius: 'var(--radius) var(--radius) 0 0' }}>
        <div className="mb-4 flex items-center gap-2">
          {view !== 'list' && (
            <button type="button" onClick={back} aria-label="Back to the wallet list" className="ghost-btn flex size-10 shrink-0 items-center justify-center border">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
          )}
          <h2 className="display min-w-0 flex-1 truncate text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="ghost-btn flex size-10 shrink-0 items-center justify-center border">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {view === 'list' && (
          <div>
            <ul className="space-y-2">
              {wallets.map((c) => (
                <li key={c.uid}>
                  <button type="button" onClick={() => void connect(c)} className="glass-inner glass-hover flex min-h-14 w-full items-center gap-3 px-3 text-left">
                    <WalletIcon connector={c} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.id === 'injected' ? 'Browser wallet' : c.name}</span>
                    <span className="text-xs" style={{ color: 'var(--subtle)' }}>Detected</span>
                  </button>
                </li>
              ))}
              {walletConnect && (
                <li>
                  <button type="button" onClick={() => void connect(walletConnect)} className="glass-inner glass-hover flex min-h-14 w-full items-center gap-3 px-3 text-left">
                    <WalletIcon connector={walletConnect} />
                    <span className="min-w-0 flex-1 text-sm font-semibold">WalletConnect</span>
                    <span className="text-xs" style={{ color: 'var(--subtle)' }}>QR code or phone app</span>
                  </button>
                </li>
              )}
            </ul>
            {nothing && (
              <div className="rounded-xl border p-4 text-sm" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold">No wallet found in this browser</p>
                <p className="mt-1.5" style={{ color: 'var(--muted)' }}>
                  On a phone, open this page inside your wallet app's built-in browser (MetaMask, Coinbase Wallet, Rabby, Trust). On a computer, install a wallet extension and reload the page.
                </p>
                {!walletConnectEnabled && <p className="mt-1.5 text-xs" style={{ color: 'var(--subtle)' }}>WalletConnect is not switched on for this site yet.</p>}
                <a href="https://ethereum.org/en/wallets/find-wallet/" target="_blank" rel="noopener noreferrer" className="ghost-btn mt-3 inline-flex min-h-10 items-center gap-2 border px-4 text-sm font-semibold">
                  Find a wallet <ExternalLink className="size-4" aria-hidden="true" />
                  <span className="sr-only">(external site)</span>
                </a>
              </div>
            )}
            <p className="mt-4 text-xs" style={{ color: 'var(--subtle)' }}>Trustora runs on {NETWORK_NAME}. Your wallet signs every action. Trustora never sees your keys.</p>
          </div>
        )}

        {view === 'connecting' && (
          <div className="flex flex-col items-center py-6 text-center" role="status">
            {active && <WalletIcon connector={active} />}
            <Loader2 className="mt-4 size-6 animate-spin" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold">Confirm in your wallet</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Approve the connection request in {active?.name ?? 'your wallet'}.</p>
          </div>
        )}

        {view === 'walletconnect' && (
          <div className="flex flex-col items-center text-center" role="status">
            {uri ? (
              <>
                <div className="rounded-2xl bg-white p-3" aria-label="WalletConnect QR code" role="img">
                  <QRCodeSVG value={uri} size={208} level="M" fgColor="#000000" bgColor="#ffffff" />
                </div>
                <p className="mt-3 text-sm font-semibold">Scan with your wallet app</p>
                <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Open your wallet, choose WalletConnect or Scan, and point it at this code.</p>
                <div className="mt-3 flex w-full flex-col gap-2 sm:flex-row">
                  {isCoarse() && (
                    <a href={uri} className="cta flex min-h-11 flex-1 items-center justify-center text-sm font-semibold">Open wallet app</a>
                  )}
                  <button type="button" onClick={() => void copy()} className="ghost-btn flex min-h-11 flex-1 items-center justify-center gap-2 border text-sm font-semibold">
                    {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy link'}
                  </button>
                </div>
              </>
            ) : (
              <div className="py-6">
                <Loader2 className="mx-auto size-6 animate-spin" aria-hidden="true" />
                <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>Preparing your connection code...</p>
              </div>
            )}
          </div>
        )}

        {view === 'error' && (
          <div className="py-2" role="alert">
            <p className="text-sm" style={{ color: 'var(--danger)' }}>{message}</p>
            <div className="mt-4 flex gap-2">
              {active && <button type="button" onClick={() => void connect(active)} className="cta min-h-11 flex-1 text-sm font-semibold">Try again</button>}
              <button type="button" onClick={back} className="ghost-btn min-h-11 flex-1 border text-sm font-semibold">Choose another wallet</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
