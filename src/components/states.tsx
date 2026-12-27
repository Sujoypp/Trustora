import type { ReactNode } from 'react'
import { Inbox, TriangleAlert, type LucideIcon } from 'lucide-react'

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-5 py-9 text-center" style={{ borderColor: 'var(--border)', background: 'var(--w-03)' }}>
      <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: 'rgba(61,220,151,0.12)', color: 'var(--accent)' }}>
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="display text-base font-semibold">{title}</p>
        {description && <p className="mx-auto max-w-sm text-sm" style={{ color: 'var(--muted)' }}>{description}</p>}
      </div>
      {action}
    </div>
  )
}

/** Animated success mark: the ring pops in and the tick draws itself. */
export function SuccessMark({ className = 'size-16' }: { className?: string }) {
  return (
    <span className={`success-ring flex items-center justify-center rounded-full ${className}`} style={{ background: 'rgba(61,220,151,0.14)', boxShadow: '0 0 0 1px rgba(61,220,151,0.35)' }} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="check-draw size-1/2" fill="none" stroke="var(--teal)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  )
}

/** A grey placeholder block that shimmers while real content loads. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`shimmer block rounded-lg ${className}`} aria-hidden="true" />
}

/** Placeholder for a tool screen while its code loads: a title row and two cards. */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-xl space-y-4" role="status" aria-live="polite" aria-busy="true">
      <Skeleton className="h-10 w-44" />
      <Skeleton className="h-8 w-2/3" />
      <div className="glass space-y-4 p-6">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
      <span className="sr-only">Loading</span>
    </div>
  )
}

/** A clear, recoverable error: says what failed and offers a retry. */
export function ErrorState({ title, description, onRetry }: { title: string; description?: ReactNode; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border px-5 py-8 text-center" style={{ borderColor: 'rgba(245,181,68,0.35)', background: 'rgba(245,181,68,0.06)' }} role="alert">
      <TriangleAlert className="size-6" style={{ color: 'var(--amber)' }} aria-hidden="true" />
      <div className="space-y-1">
        <p className="display text-base font-semibold">{title}</p>
        {description && <p className="mx-auto max-w-sm text-sm" style={{ color: 'var(--muted)' }}>{description}</p>}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ghost-btn min-h-10 border px-4 text-sm font-semibold" style={{ borderColor: 'var(--border)' }}>
          Try again
        </button>
      )}
    </div>
  )
}
