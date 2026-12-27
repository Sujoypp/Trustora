import { ExternalLink, KeyRound } from 'lucide-react'
import { StatusChip } from '@/components/StatusChip'

/** Across is not integrated: its API now requires a secret key. This card says so and offers only a plain link. */
export function AcrossNotice() {
  return (
    <section className="glass p-5 sm:p-6" aria-label="Across">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="display text-lg font-semibold">Across</h2>
        <StatusChip feature="across" />
      </div>
      <div className="flex gap-3 text-sm" style={{ color: 'var(--muted)' }}>
        <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>Across has supported Arc since launch, but its current API only answers requests that carry a secret API key. A key cannot be kept private inside a browser app, so Trustora has not built an Across swap or bridge, and nothing here sends a transaction.</p>
      </div>
      <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>Good news: LI.FI already searches Across routes for you. Open the LI.FI tab and, when Across is the cheapest path, it is the route that gets used.</p>
      <a href="https://across.to/arc-bridge" target="_blank" rel="noopener noreferrer" className="ghost-btn mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold">
        Open Across in a new tab
        <ExternalLink className="size-4" aria-hidden="true" />
        <span className="sr-only">(external site, not part of Trustora)</span>
      </a>
    </section>
  )
}
