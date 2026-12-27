import { ArrowRight, type LucideIcon } from 'lucide-react'
import { StatusChip } from '@/components/StatusChip'
import { useFeatureState } from '@/hooks/useFeatureState'
import type { FeatureId } from '@/lib/featureStatus'
import { prefetchRoute } from '@/lib/prefetch'

interface Props {
  feature: FeatureId
  icon: LucideIcon
  title: string
  text: string
  to: string
  onOpen: (to: string) => void
}

/** One feature as a clean card: icon, name, one sentence, an honest status chip, and a single way in. */
export function FeatureTile({ feature, icon: Icon, title, text, to, onOpen }: Props) {
  const state = useFeatureState(feature)
  return (
    <button
      type="button"
      onClick={() => onOpen(to)}
      onPointerEnter={() => prefetchRoute(to)}
      onFocus={() => prefetchRoute(to)}
      className="glass glass-hover group flex h-full w-full flex-col p-5 text-left transition-transform duration-200 hover:-translate-y-0.5"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--w-05)', color: 'var(--teal)' }}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <StatusChip feature={feature} state={state} />
      </span>
      <span className="display mt-4 block text-base font-semibold">{title}</span>
      <span className="mt-1.5 block flex-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{text}</span>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--teal)' }}>
        Open <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </button>
  )
}
