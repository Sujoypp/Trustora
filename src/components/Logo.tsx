import { useId } from 'react'
import { navigate } from '@/lib/router'

interface MarkProps {
  className?: string
}

/** The Trustora mark: a rounded tile with a mint-to-violet gradient holding an ink "T" and a small verification dot. Flat, no glow. */
export function BrandMark({ className = 'h-10 w-10' }: MarkProps) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-g`} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3DDC97" />
          <stop offset="1" stopColor="#8D92FF" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${id}-g)`} />
      <path d="M13 14h22a2.5 2.5 0 0 1 0 5H26.5v14.5a2.5 2.5 0 0 1-5 0V19H13a2.5 2.5 0 0 1 0-5Z" fill="#0A0B0E" />
      <circle cx="35.5" cy="34.5" r="3.4" fill="#0A0B0E" />
    </svg>
  )
}

interface Props {
  size?: 'xs' | 'sm' | 'lg'
  /** Clicking the logo returns to the overview. Turn off where the logo is decorative. */
  interactive?: boolean
}

/** Mark with the Trustora wordmark to its right. */
export function Logo({ size = 'sm', interactive = true }: Props) {
  const lg = size === 'lg'
  const xs = size === 'xs'
  const content = (
    <>
      <BrandMark className={lg ? 'h-14 w-14' : xs ? 'h-7 w-7' : 'h-9 w-9'} />
      <span
        className={`shrink-0 whitespace-nowrap font-semibold ${lg ? 'text-3xl' : xs ? 'text-base' : 'text-xl'}`}
        style={{ color: 'var(--ink)', letterSpacing: '-0.02em', lineHeight: 1, fontFamily: "'Sora', 'Inter', sans-serif" }}
      >
        Trustora
      </span>
    </>
  )
  if (!interactive) return <div className="flex min-w-0 items-center gap-2.5">{content}</div>
  return (
    <button type="button" onClick={() => navigate('/')} aria-label="Trustora home" className="group flex min-w-0 items-center gap-2.5 rounded-lg active:scale-95">
      {content}
    </button>
  )
}
