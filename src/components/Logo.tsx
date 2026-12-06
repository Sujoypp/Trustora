import { navigate } from '@/lib/router'

interface MarkProps {
  className?: string
  /** A slow, thin ring turns around the monogram. */
  ring?: boolean
}

/** The TRUSTORA monogram: a hairline square holding an architectural T, with an optional slow ring. */
export function BrandMark({ className = 'size-10', ring = false }: MarkProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true" focusable="false">
      {ring && (
        <g className="logo-ring" style={{ transformOrigin: '24px 24px' }}>
          <circle cx="24" cy="24" r="22.5" stroke="#22d3ee" strokeOpacity="0.18" strokeWidth="1" />
          <circle cx="24" cy="24" r="22.5" stroke="#2775ca" strokeWidth="1.8" strokeLinecap="round" pathLength="1" strokeDasharray="0.22 0.78" />
          <circle cx="24" cy="24" r="22.5" stroke="#22d3ee" strokeWidth="1.8" strokeLinecap="round" pathLength="1" strokeDasharray="0.06 0.94" strokeDashoffset="-0.5" />
        </g>
      )}
      <rect x="10.5" y="10.5" width="27" height="27" rx="5" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
      <rect x="15.5" y="16" width="17" height="4" rx="0.8" fill="#f8fafc" />
      <rect x="22" y="20" width="4" height="13" rx="0.8" fill="#f8fafc" />
      <rect x="15.5" y="30.5" width="6" height="2.5" rx="0.8" fill="#22d3ee" />
    </svg>
  )
}

interface Props {
  size?: 'sm' | 'lg'
  /** Clicking the mark returns to the dashboard. Turn off where the logo is decorative. */
  interactive?: boolean
}

export function Logo({ size = 'sm', interactive = true }: Props) {
  const lg = size === 'lg'
  const content = (
    <>
      <BrandMark className={lg ? 'size-14' : 'size-11'} ring />
      <span className="flex min-w-0 items-center">
        <span className={`brand-title shrink-0 whitespace-nowrap font-semibold tracking-[0.2em] ${lg ? 'text-2xl' : 'text-base'}`} style={{ fontFamily: "'Space Grotesk', 'DM Sans', sans-serif" }}>
          TRUSTORA
        </span>
        <span className="mx-3 hidden h-4 w-px sm:block" style={{ background: 'var(--line)' }} aria-hidden="true" />
        <span className={`hidden font-medium uppercase tracking-[0.22em] sm:block ${lg ? 'text-sm' : 'text-[10px]'}`} style={{ color: 'var(--subtle)' }}>
          Unified Trust
        </span>
      </span>
    </>
  )
  if (!interactive) return <div className="flex min-w-0 items-center gap-3">{content}</div>
  return (
    <button type="button" onClick={() => navigate('/')} aria-label="TRUSTORA home" className="group flex min-w-0 items-center gap-2.5 rounded-lg active:scale-95">
      {content}
    </button>
  )
}
