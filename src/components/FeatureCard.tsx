import { memo, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { prefetchRoute } from '@/lib/prefetch'
import { navigate } from '@/lib/router'

interface Props {
  /** Two-digit position shown in the margin, for example "01". */
  index: string
  title: string
  description: string
  to: string
  /** Live detail on the right. Links and buttons in it stay clickable above the row's own link. */
  children?: ReactNode
  /** Position in the entrance stagger (fractions allowed). */
  order: number
}

/** One module on the dashboard, set as an editorial row. The whole row opens its screen. */
export const FeatureCard = memo(function FeatureCard({ index, title, description, to, order, children }: Props) {
  return (
    <div className="module rise group" style={{ '--i': order } as CSSProperties}>
      <button
        type="button"
        onClick={() => navigate(to)}
        onPointerEnter={() => prefetchRoute(to)}
        onFocus={() => prefetchRoute(to)}
        aria-label={`Open ${title}`}
        className="absolute inset-0 z-[1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200"
      />
      <div className="pointer-events-none relative grid gap-x-8 gap-y-5 px-3 py-8 sm:px-5 md:grid-cols-12">
        <span className="display text-sm tabular-nums md:col-span-1" style={{ color: 'var(--sand)' }}>
          {index}
        </span>
        <div className="md:col-span-4">
          <h2 className="display text-2xl font-medium">
            <span className="module-title">{title}</span>
          </h2>
          <p className="mt-2 max-w-sm text-sm text-pretty" style={{ color: 'var(--muted)' }}>
            {description}
          </p>
        </div>
        <div className="min-w-0 text-sm md:col-span-6 [&_a]:pointer-events-auto [&_a]:relative [&_a]:z-[2] [&_button]:pointer-events-auto [&_button]:relative [&_button]:z-[2]">{children}</div>
        <ArrowRight className="module-arrow absolute right-3 top-8 size-5 sm:right-5 md:static md:col-span-1 md:justify-self-end" aria-hidden="true" />
      </div>
    </div>
  )
})
