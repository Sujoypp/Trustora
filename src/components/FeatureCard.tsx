import { memo, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { prefetchRoute } from '@/lib/prefetch'
import { navigate } from '@/lib/router'

interface Props {
  title: string
  description: string
  /** Short category label above the title, for example "Pay" or "Ledger". */
  eyebrow: string
  icon: ComponentType<{ className?: string }>
  to: string
  /** Live preview in a recessed panel. Links and buttons in it stay clickable above the tile's own link. */
  children?: ReactNode
  /** Accent color (hex) for the icon and the hover glow. */
  color: string
  /** Position in the entrance stagger (fractions allowed). */
  order: number
  /** Extra layout classes, for example column spans. */
  className?: string
}

/** One dashboard tile: icon, category, title, description, a recessed live preview and an arrow. The whole tile opens its screen. */
export const FeatureCard = memo(function FeatureCard({ title, description, eyebrow, icon: Icon, to, color, order, children, className = '' }: Props) {
  return (
    <div
      className={`tile rise group relative flex h-full min-h-[220px] w-full flex-col p-6 sm:p-7 ${className}`}
      style={{ '--i': order, '--c': color, '--duo': color === '#22d3ee' ? '#2775ca' : '#22d3ee' } as CSSProperties}
    >
      {/* The whole tile opens the screen. Inner links and buttons sit above this layer. */}
      <button
        type="button"
        onClick={() => navigate(to)}
        onPointerEnter={() => prefetchRoute(to)}
        onFocus={() => prefetchRoute(to)}
        aria-label={`Open ${title}`}
        className="absolute inset-0 z-[1] rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
      />
      <span className="pointer-events-none relative flex w-full items-start justify-between">
        <span className="tile-icon flex size-12 items-center justify-center rounded-2xl">
          <Icon className="size-7" />
        </span>
        <span className="tile-arrow flex size-9 items-center justify-center rounded-full">
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </span>
      </span>
      <div className="pointer-events-none relative mt-6 flex-1">
        <p className="eyebrow" style={{ color }}>
          {eyebrow}
        </p>
        <p className="display mt-1 text-xl font-semibold">{title}</p>
        <p className="mt-1.5 max-w-prose text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          {description}
        </p>
      </div>
      {children && (
        <div className="tile-preview relative mt-5 rounded-xl p-3.5 text-xs [&_a]:relative [&_a]:z-[2] [&_button]:relative [&_button]:z-[2]">{children}</div>
      )}
    </div>
  )
})
