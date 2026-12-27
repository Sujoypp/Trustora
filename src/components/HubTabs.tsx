import type { FeatureId } from '@/lib/featureStatus'
import { StatusChip } from '@/components/StatusChip'

export interface HubTab<T extends string> {
  id: T
  label: string
  feature: FeatureId
}

/** Tabs that switch between the providers of one job (for example Circle Swap and Uniswap). Each shows its honest status. */
export function HubTabs<T extends string>({ tabs, value, onChange, label }: { tabs: HubTab<T>[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex flex-wrap gap-2">
      {tabs.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className="ghost-btn flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold"
            style={{ borderColor: active ? 'var(--border-hot)' : undefined, color: active ? 'var(--ink)' : undefined, background: active ? 'var(--w-05)' : undefined }}
          >
            {t.label}
            <StatusChip feature={t.feature} />
          </button>
        )
      })}
    </div>
  )
}
