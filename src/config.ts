/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { mainnet } from 'wagmi/chains'
import { defineChain } from 'viem'
import { injected, walletConnect } from 'wagmi/connectors'
import { registerChain } from './tracing'
import { requireChain } from './onchain-facts'

const mainnetFacts = requireChain(5042)

/** Arc Mainnet, built from the onchain facts registry (viem does not ship it yet). */
export const arcMainnet = defineChain({
  id: 5042,
  name: mainnetFacts.name,
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: { default: { http: [mainnetFacts.rpcUrls[0]] } },
  blockExplorers: { default: { name: 'Arc Explorer', url: mainnetFacts.explorerBase } },
})

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcMainnet.id, mainnetFacts.rpcUrls[0])

/**
 * WalletConnect lets phone wallets (and desktop users without a browser extension) connect by QR code or deep link.
 * It needs a free project id from https://dashboard.reown.com, set as VITE_WALLETCONNECT_PROJECT_ID. Without it only
 * browser wallets (MetaMask, Rabby, Coinbase Wallet and others, including wallet in-app browsers) can connect.
 */
const walletConnectProjectId = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)?.trim()
export const walletConnectEnabled = Boolean(walletConnectProjectId)
const origin = typeof window !== 'undefined' ? window.location.origin : 'https://trustora.top'

export const config = createConfig({
  chains: [arcMainnet, mainnet], // mainnet needed for ENS resolution
  connectors: [
    injected(),
    ...(walletConnectProjectId
      ? [walletConnect({ projectId: walletConnectProjectId, showQrModal: false, metadata: { name: 'Trustora', description: 'Trust beyond transactions on Arc Mainnet', url: origin, icons: [`${origin}/favicon.svg`] } })]
      : []),
  ],
  transports: {
    // Retries a few times with a short back-off before the app reports the node as down.
    [arcMainnet.id]: http(mainnetFacts.rpcUrls[0], { retryCount: 2, retryDelay: 900, timeout: 12_000, batch: { wait: 25, batchSize: 40 } }),
    [mainnet.id]: http(), // ENS resolution uses mainnet
  },
})
