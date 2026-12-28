import { FEATURES, STATE_LABEL, type FeatureId, type FeatureState } from '@/lib/featureStatus'

const TONE: Record<FeatureState, { color: string; bg: string }> = {
  live: { color: 'var(--teal)', bg: 'rgba(61,220,151,0.12)' },
  beta: { color: 'var(--amber)', bg: 'rgba(245,181,68,0.14)' },
  setup: { color: 'var(--amber)', bg: 'rgba(245,181,68,0.14)' },
  soon: { color: 'var(--muted)', bg: 'var(--w-06)' },
}

/** A small status pill that always matches the feature table in `featureStatus.ts`. Live, Setup needed and Coming Soon are shown; Beta only on request. */
export function StatusChip({ feature, state, showBeta = false }: { feature?: FeatureId; state?: FeatureState; showBeta?: boolean }) {
  const s = state ?? (feature ? FEATURES[feature].state : 'soon')
  // Beta is not shown as a badge on tiles, tabs or panels. It only appears in the status board, where the details are spelled out.
  if (s === 'beta' && !showBeta) return null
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
