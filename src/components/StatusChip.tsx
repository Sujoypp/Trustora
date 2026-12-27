import { FEATURES, STATE_LABEL, type FeatureId, type FeatureState } from '@/lib/featureStatus'

const TONE: Record<FeatureState, { color: string; bg: string }> = {
  live: { color: 'var(--teal)', bg: 'rgba(61,220,151,0.12)' },
  beta: { color: 'var(--amber)', bg: 'rgba(245,181,68,0.14)' },
  setup: { color: 'var(--amber)', bg: 'rgba(245,181,68,0.14)' },
  soon: { color: 'var(--muted)', bg: 'var(--w-06)' },
}

/** A small status pill that always matches the feature table in `featureStatus.ts`. */
export function StatusChip({ feature, state }: { feature?: FeatureId; state?: FeatureState }) {
  const s = state ?? (feature ? FEATURES[feature].state : 'soon')
  const tone = TONE[s]
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none"
      style={{ color: tone.color, background: tone.bg }}
      title={feature ? FEATURES[feature].note : undefined}
    >
      {STATE_LABEL[s]}
    </span>
  )
}
