import type { ReactNode } from 'react'
import { Inbox, type LucideIcon } from 'lucide-react'

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-5 py-9 text-center" style={{ borderColor: 'var(--border)', background: 'rgba(8,15,34,0.35)' }}>
      <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: 'rgba(34,211,238,0.12)', color: '#2775ca' }}>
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
    <span className={`success-ring flex items-center justify-center rounded-full ${className}`} style={{ background: 'rgba(52,211,153,0.14)', boxShadow: '0 0 0 1px rgba(52,211,153,0.35)' }} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="check-draw size-1/2" fill="none" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  )
}
