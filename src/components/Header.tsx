import { Logo } from '@/components/Logo'
import { NetworkPill } from '@/components/NetworkPill'
import { ThemeToggle } from '@/components/ThemeToggle'
import { WalletMenu } from '@/components/WalletMenu'

/** Top bar: brand on the left; the theme switch, live network status and the wallet menu on the right, on every screen size. */
export function Header() {
  return (
    <header
      className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between gap-2 border-b px-3 sm:gap-3 sm:px-6"
      style={{ background: 'color-mix(in srgb, var(--bg) 88%, transparent)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderColor: 'var(--line)' }}
    >
      <Logo />
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <ThemeToggle />
        <NetworkPill />
        <WalletMenu />
      </div>
    </header>
  )
}
