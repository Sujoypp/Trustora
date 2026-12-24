import { getAddress, isAddress, type Address } from 'viem'

const raw = import.meta.env.VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET as string | undefined

/** The deployed Smart Escrow V1 contract on Arc Mainnet. Unset until you deploy and configure it. */
export const ESCROW_ADDRESS: Address | undefined = raw && isAddress(raw) ? getAddress(raw) : undefined

/** True when the variable is set but is not a valid address. */
export const ESCROW_ADDRESS_INVALID = Boolean(raw) && !ESCROW_ADDRESS

/** Seven days, in seconds: the grace period after a deadline before undelivered work can be reclaimed. */
export const GRACE_SECONDS = 7 * 24 * 60 * 60

export const MAX_MILESTONES = 10
export const MAX_TITLE_BYTES = 80
export const MAX_DESCRIPTION_BYTES = 140
export const MAX_URI_BYTES = 200
export const MAX_REASON_BYTES = 140
