import type { LucideIcon } from 'lucide-react'
import { Clock } from 'lucide-react'

/** An upcoming feature. It is not a link and has no button, so it can never look available. */
export function ComingSoon({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="glass flex h-full flex-col gap-4 p-6" aria-disabled="true" style={{ borderStyle: 'dashed' }}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'rgba(100,116,139,0.14)', color: 'var(--subtle)' }}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ borderColor: 'var(--border)', color: 'var(--amber)', background: 'rgba(245,181,68,0.08)' }}>
          <Clock className="size-3.5" aria-hidden="true" />
          Coming Soon
        </span>
      </div>
      <div>
        <h3 className="display text-lg font-semibold" style={{ color: 'var(--ink-2)' }}>
          {title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          {description}
        </p>
      </div>
      <p className="mt-auto text-xs" style={{ color: 'var(--subtle)' }}>
        Not available yet. Nothing here is live.
      </p>
    </div>
  )
}
