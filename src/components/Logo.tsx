import { navigate } from '@/lib/router'

interface MarkProps {
  className?: string
}

/** The TRUSTORA mark: a hexagon holding a two-tone T, with a small gold diamond beneath it. Flat, with no glow. */
export function BrandMark({ className = 'h-10 w-auto' }: MarkProps) {
  return (
    <svg viewBox="88 40 204 232" className={className} aria-hidden="true" focusable="false">
      <polygon points="190,48 284,102 284,210 190,264 96,210 96,102" fill="none" stroke="#2A3A55" strokeWidth="3" />
      <polygon points="128,108 187,108 187,230 165,217 165,132 128,132" fill="#3B82F6" />
      <polygon points="193,108 252,108 252,132 215,132 215,217 193,230" fill="#2DD4BF" />
      <polygon points="190,237 200,247 190,257 180,247" fill="#E8C47A" />
    </svg>
  )
}

interface Props {
  size?: 'xs' | 'sm' | 'lg'
  /** Clicking the logo returns to the dashboard. Turn off where the logo is decorative. */
  interactive?: boolean
}

/** Icon with the TRUSTORA wordmark to its right. */
export function Logo({ size = 'sm', interactive = true }: Props) {
  const lg = size === 'lg'
  const xs = size === 'xs'
  const content = (
    <>
      <BrandMark className={lg ? 'h-14 w-auto' : xs ? 'h-7 w-auto' : 'h-10 w-auto'} />
      <span className={`shrink-0 whitespace-nowrap font-semibold ${lg ? 'text-2xl' : xs ? 'text-sm' : 'text-lg'}`} style={{ color: 'var(--ink)', letterSpacing: '0.2em', lineHeight: 1, fontFamily: "'Space Grotesk', 'Inter', sans-serif" }}>
        TRUSTORA
      </span>
    </>
  )
  if (!interactive) return <div className="flex min-w-0 items-center gap-3">{content}</div>
  return (
    <button type="button" onClick={() => navigate('/')} aria-label="TRUSTORA home" className="group flex min-w-0 items-center gap-3 rounded-lg active:scale-95">
      {content}
    </button>
  )
}
