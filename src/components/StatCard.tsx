import type { ReactNode } from 'react'

/** One headline figure with a label and an optional note. */
export function StatCard({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'teal' | 'blue' | 'gold' }) {
  const color = tone === 'teal' ? 'var(--emerald)' : tone === 'blue' ? 'var(--accent-hover)' : tone === 'gold' ? 'var(--gold)' : 'var(--ink)'
  return (
    <div className="glass p-5">
      <p className="eyebrow">{label}</p>
      <p className="display mt-2 text-3xl font-semibold tabular-nums" style={{ color }}>
        {value}
      </p>
      {note && (
        <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
          {note}
        </p>
      )}
    </div>
  )
}
