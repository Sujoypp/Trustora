/** One honest status per feature. The landing page and hubs read this table, so a label never drifts from reality. */
export type FeatureState = 'live' | 'beta' | 'soon' | 'setup'

export interface FeatureInfo {
  label: string
  state: FeatureState
  /** One plain sentence on what the state means for the user. */
  note: string
}

export const FEATURES = {
  wallet: { label: 'USDC Wallet', state: 'live', note: 'Balance, QR payments and history are read from Arc Mainnet.' },
  send: { label: 'Send & Receive', state: 'live', note: 'Sends and payment requests go through the Trustora payment contract.' },
  history: { label: 'Transaction History', state: 'live', note: 'Sent and received payments are read from onchain events.' },
  circleSwap: { label: 'Circle Swap', state: 'live', note: 'Swaps USDC, EURC and cirBTC through Circle App Kit.' },
  uniswap: { label: 'Uniswap', state: 'beta', note: 'Quotes and simulations are tested against live pools. A real swap is still waiting for a first confirmed transaction.' },
  cctp: { label: 'CCTP V2 Bridge', state: 'live', note: 'Moves native USDC with Circle CCTP.' },
  lifi: { label: 'LI.FI Bridge', state: 'beta', note: 'Routes are quoted and simulated against the live API. A real bridge is still waiting for a first confirmed transaction.' },
  across: { label: 'Across', state: 'setup', note: 'Across now requires a secret API key, which needs a server this app does not have.' },
  lending: { label: 'Lending', state: 'beta', note: 'Vaults are read live from Circle Earn. A real deposit is still waiting for a first confirmed transaction.' },
  escrow: { label: 'Smart Escrow V1', state: 'setup', note: 'Live once the escrow contract is deployed and configured.' },
  trust: { label: 'Trust Score & Passport', state: 'live', note: 'Calculated only from real onchain records.' },
  escrowV2: { label: 'Smart Escrow V2', state: 'soon', note: 'Advanced milestone automation and dispute resolution.' },
  gateway: { label: 'Circle Gateway', state: 'soon', note: 'A unified USDC balance across chains.' },
} as const satisfies Record<string, FeatureInfo>

export type FeatureId = keyof typeof FEATURES

export const STATE_LABEL: Record<FeatureState, string> = { live: 'Live', beta: 'Beta', soon: 'Coming Soon', setup: 'Setup needed' }
